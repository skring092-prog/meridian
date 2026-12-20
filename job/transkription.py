"""Doppelgänger für den Morgenlauf. Nur --out im temporären Verzeichnis enthält Text."""
import argparse
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
import html
from http.client import HTTPException
import json
import os
from pathlib import Path
import re
import sys
import tempfile
import time
from urllib.parse import urljoin, urlsplit
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener
import xml.etree.ElementTree as ET


FEED = "https://feeds.megaphone.fm/LINDALA4208458418"
HOME = "https://www.doppelgaenger.io/"
MP3 = re.compile(r"https://traffic\.megaphone\.fm/(LINDALA[0-9]{5,18})\.mp3")
MAX_DURATION = 3 * 3600
MAX_AUDIO = 240 * 1024 * 1024
MAX_TEXT = 4 * 1024 * 1024
FORMATS = ("application/json", "application/json+podcast", "text/vtt",
           "application/x-subrip", "text/srt", "text/plain")


class NoRedirect(HTTPRedirectHandler):
    # Weiterleitungen selbst prüfen, ohne fremde Antwortkörper einzulesen.
    def http_error_302(self, req, fp, code, msg, headers):
        return fp

    http_error_301 = http_error_303 = http_error_307 = http_error_308 = http_error_302


HTTP = build_opener(ProxyHandler({}), NoRedirect())


def allowed(url):
    if not url or len(url) > 4096 or re.search(r'[\s\\<>\x00-\x1f]', url):
        return False
    parts = urlsplit(url)
    return parts.scheme == "https" and bool(re.fullmatch(
        r"(?:[a-z0-9-]+\.)*(?:megaphone\.fm|doppelgaenger\.io)", parts.netloc.lower()))


def download(url, limit, *, feed=False, audio=False):
    deadline = time.monotonic() + (210 if audio else 25)
    for _ in range(5):
        if not allowed(url):
            raise ValueError("Host")
        request = Request(url, headers={"User-Agent": "Meridian/1.0", "Accept-Encoding": "identity"})
        with HTTP.open(request, timeout=15) as response:
            if response.status in (301, 302, 303, 307, 308):
                url = urljoin(url, response.headers["Location"])
                continue
            length = int(response.headers.get("Content-Length", -1))
            if response.status != 200 or (length > limit and not feed):
                raise ValueError("Antwort")
            if audio and response.headers.get_content_type() not in ("audio/mpeg", "audio/mp3"):
                raise ValueError("Audioformat")
            size = 0
            while True:
                data = response.read(min(65536, limit + 1 - size))
                if time.monotonic() > deadline:
                    raise TimeoutError()
                if not data:
                    if not size or (length >= 0 and length != size):
                        raise ValueError("Unvollständiger Abruf")
                    return
                size += len(data)
                if size > limit:
                    raise ValueError("Größenlimit")
                yield data
    raise ValueError("Weiterleitungen")


def plain(text):
    if not isinstance(text, str):
        raise ValueError("Text")
    text = re.sub(r"<[^<>]{0,800}>", " ", html.unescape(text))
    return " ".join(re.sub(r"[<>\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]", " ", text).split())


def latest(now):
    # Megaphone liefert das gesamte Archiv. Wie feeds.mjs nur sechs Folgen lesen.
    data = bytearray()
    for chunk in download(FEED, 1024 * 1024, feed=True):
        data.extend(chunk)
        if data.count(b"</item>") >= 6:
            break
    end = data.rfind(b"</item>")
    if end < 0 or re.search(br"<!DOCTYPE|<!ENTITY|\x00", data, re.I):
        raise ValueError("RSS")
    root = ET.fromstring(data[:end+7].decode("utf-8") + "</channel></rss>")
    candidates = []
    for item in root.findall("./channel/item")[:6]:
        title = plain(item.findtext("title") or "")[:320]
        enclosure = item.find("enclosure")
        if enclosure is None:
            continue
        match = MP3.fullmatch(enclosure.get("url", ""))
        raw_date = (item.findtext("pubDate") or "").strip()
        try:
            date = parsedate_to_datetime(raw_date)
            # RFC 2822 -0000 steht im echten Feed für UTC ohne lokale Zeitzone.
            if date.tzinfo is None and not raw_date.endswith(" -0000"):
                continue
            date = date.replace(tzinfo=timezone.utc) if date.tzinfo is None else date.astimezone(timezone.utc)
        except (TypeError, ValueError, OverflowError):
            continue
        if match and title and now - timedelta(days=42) <= date <= now:
            episode = dict(id=match[1], title=title, url=HOME, date=date.strftime("%Y-%m-%dT%H:%M:%S.000Z"))
            candidates.append((episode, item))
    return max(candidates, key=lambda pair: pair[0]["date"])


def seconds(value):
    if isinstance(value, str) and ":" in value:
        if not re.fullmatch(r"(?:\d{1,2}:)?[0-5]\d:[0-5]\d(?:[.,]\d+)?", value):
            raise ValueError("Zeitformat")
        parts = value.replace(",", ".").split(":")
        return sum(float(n) * 60**i for i, n in enumerate(reversed(parts)))
    return float(value)


def segment(start, end, text):
    start, end = seconds(start), seconds(end)
    if not 0 <= start <= end <= MAX_DURATION:
        raise ValueError("Zeitmarke")
    return dict(start=round(start, 3), end=round(end, 3), text=plain(text))


def transcript(body, kind):
    if kind.startswith("application/json"):
        rows = json.loads(body)["segments"]
        return [segment(s["startTime"], s["endTime"], s["body"]) for s in rows]
    if kind == "text/plain":
        if re.search(r"<!DOCTYPE|<html\b", body, re.I):
            raise ValueError("Fehlerseite")
        return [dict(start=None, end=None, text=plain(line)) for line in body.splitlines() if line.strip()]
    rows = []
    for block in re.split(r"\n[ \t]*\n", body.replace("\r\n", "\n")):
        cue = re.search(r"(?m)^(\S+) +--> +(\S+)[^\n]*\n", block)
        if cue:
            rows.append(segment(cue[1], cue[2], block[cue.end():]))
    return rows


def published(item):
    by_type = {}
    for tag in item.findall("{*}transcript"):
        kind = tag.get("type", "").split(";")[0].lower()
        if tag.get("language", "de").lower().split("-")[0] == "de":
            by_type.setdefault(kind, tag.get("url"))
    for kind in FORMATS:
        if not by_type.get(kind):
            continue
        try:
            body = b"".join(download(by_type[kind], MAX_TEXT)).decode("utf-8-sig")
            rows = [s for s in transcript(body, kind) if s["text"]]
            if rows:
                return rows
        except (OSError, HTTPException, ValueError, TypeError, KeyError, RecursionError):
            continue
    return []


def whisper(episode, item, model):
    duration = item.findtext("{*}duration")
    if duration and not 0 < seconds(duration) <= MAX_DURATION:
        raise ValueError("Laufzeit")
    os.environ.update(HF_HUB_DISABLE_IMPLICIT_TOKEN="1", HF_HUB_DISABLE_TELEMETRY="1",
                      HF_HUB_DISABLE_PROGRESS_BARS="1")
    from faster_whisper import BatchedInferencePipeline, WhisperModel

    url = "https://traffic.megaphone.fm/" + episode["id"] + ".mp3"
    with tempfile.NamedTemporaryFile(suffix=".mp3") as audio:
        for chunk in download(url, MAX_AUDIO, audio=True):
            if not audio.tell() and not (chunk.startswith(b"ID3") or
                                         (len(chunk) >= 2 and chunk[0] == 255 and chunk[1] & 224 == 224)):
                raise ValueError("Keine MP3-Datei")
            audio.write(chunk)
        audio.flush()
        engine = WhisperModel(model, device="cpu", compute_type="int8",
                              cpu_threads=min(os.cpu_count() or 2, 4))
        parts, info = BatchedInferencePipeline(model=engine).transcribe(
            audio.name, language="de", batch_size=4, beam_size=1, temperature=0.0,
            vad_filter=True, without_timestamps=False, log_progress=False)
        if not 0 < info.duration <= MAX_DURATION or (duration and info.duration < seconds(duration) * .9):
            raise ValueError("Unvollständige Folge")
        rows = [segment(p.start, p.end, p.text) for p in parts if p.text.strip()]
    if not rows:
        raise ValueError("Keine Sprache erkannt")
    return rows


def run(args):
    episode, item = latest(datetime.now(timezone.utc))
    if args.edition.exists():
        old = json.loads(args.edition.read_text(encoding="utf-8")).get("podcast") or {}
        if old.get("status") == "ok" and (old.get("episode") or {}).get("id") == episode["id"]:
            return False
    rows, method = published(item), "rss"
    if not rows:
        if args.probe:
            return True
        rows, method = whisper(episode, item, args.model), "faster-whisper-" + args.model
    result = dict(episode=episode, segments=rows, method=method)
    # Erst die vollständige Ausgabe für das Briefing sichtbar machen.
    with tempfile.TemporaryDirectory(dir=args.out.parent) as tmp:
        file = Path(tmp) / "folge.json"
        file.write_text(json.dumps(result, ensure_ascii=False, allow_nan=False), encoding="utf-8")
        file.chmod(0o600)
        file.replace(args.out)
    return False


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--edition", type=Path, required=True)
    parser.add_argument("--probe", action="store_true")
    parser.add_argument("--model", default=os.environ.get("WHISPER_MODEL", "base"))
    args = parser.parse_args(argv)
    if args.model not in ("tiny", "base", "small"):
        parser.error("Modell muss tiny, base oder small sein.")
    if args.out.resolve() == args.edition.resolve() or Path(__file__).resolve().parents[1] in args.out.resolve().parents:
        parser.error("--out muss außerhalb des Projekts liegen.")
    if os.getenv("RUNNER_TEMP") and Path(os.environ["RUNNER_TEMP"]).resolve() not in args.out.resolve().parents:
        parser.error("--out muss in RUNNER_TEMP liegen.")
    try:
        needs_audio = run(args)
        if args.probe:
            message = "needs_audio=" + str(needs_audio).lower()
            if os.getenv("GITHUB_OUTPUT"):
                with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as output:
                    print(message, file=output)
            else:
                print(message)
    except Exception as error:
        # Fremde Daten, signierte Redirect-URLs und Transkript niemals ins Actions-Log.
        import traceback
        trace = " / ".join(f"{Path(f.filename).name}:{f.name}:{f.lineno}" for f in traceback.extract_tb(error.__traceback__)[-9:])
        print(f"Podcast nicht verfügbar ({type(error).__name__}) · {trace}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
