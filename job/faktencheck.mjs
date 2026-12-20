// Nur die folgenden belegbaren Teilfragen prüfen. Freitext, Segmente und
// Profilinformationen gehören weder in die Anfragen noch in die Ausgabe.
const tag=86400000;
const firmen=[
 ['NVIDIA',1045810],['Alphabet',1652044],['Microsoft',789019],['Apple',320193],
 ['Amazon',1018724],['Meta',1326801],['Tesla',1318605],['AMD',2488],['Broadcom',1730168],
 ['Micron',723125],['Intel',50863],['Palantir',1321655],['Lockheed Martin',936468],
 ['RTX',101829],['Cloudflare',1477333],['Anthropic',2130357],['OpenAI'],['TikTok'],['Google'],
 ['SAP'],['TSMC'],['Oracle'],['ASML'],['Siemens Energy'],['SpaceX'],['Perplexity'],['Mistral']
].map(([name,cik])=>({name,cik,re:new RegExp('\\b'+name+'s?\\b','i')}));
const liste=x=>Array.isArray(x)?x:[];
const datum=s=>typeof s==='string'&&Number.isFinite(Date.parse(s))?new Date(s).toISOString().slice(0,10):'';
const deutsch=s=>s.split('-').reverse().join('.');
const zahl=n=>n.toLocaleString('de-DE',{maximumFractionDigits:6});
const unklar=/\?|\b(?:nicht|nie|kein\w*|ohne|angeblich|könnt\w*|dürft\w*|soll\w*|möglich\w*|falls|wenn|vielleicht|Gerücht\w*|vermut\w*|erwart\w*|prognos\w*|wohl|wird|würde\w*|will|plant|dement\w*|bestreitet|falsch|statt|glaub\w*|schätz\w*|hätte\w*|unklar|bald|morgen)\b/i;
const ausschluss=/@|https?:|www\.|\b(?:werbepartner|sponsor|rabattcode|werbepause|depot|portfolio|passwort|IBAN)\b/i;
function link(s,host){
 if(typeof s!=='string'||s.length>700||!s.startsWith('https://'+host+'/')||/[\s\\<>@?#]/.test(s))return '';
 try{const u=new URL(s);return u.hostname===host?u.href:''}catch{return ''}
}
function befund(topic,summary,status,source,url){
 return {topic,summary,status,source,url}
}

// https://www.sec.gov/search-filings/edgar-application-programming-interfaces
// Feste Unternehmenskennungen. Pro Durchlauf höchstens fünf sequenzielle
// Abrufe, unabhängig von der Anzahl erkannter Sätze oder Geräte.
async function sec(cik){
 const url='https://data.sec.gov/api/xbrl/companyfacts/CIK'+String(cik).padStart(10,'0')+'.json';
 const res=await fetch(url,{headers:{Accept:'application/json','User-Agent':'Meridian/1.0 (noncommercial market research)'},credentials:'omit',redirect:'error',signal:AbortSignal.timeout(9000)});
 if(!res.ok||!res.body)return null;
 const chunks=[];
 let bytes=0;
 for await(const chunk of res.body){
  bytes+=chunk.byteLength;
  if(bytes>24*1024*1024)return null;
  chunks.push(chunk)
 }
 const data=JSON.parse(Buffer.concat(chunks).toString('utf8'));
 return Number(data.cik)===cik?data.facts?.['us-gaap']:null
}
const kennzahlen={
 Umsatz:['RevenueFromContractWithCustomerExcludingAssessedTax','Revenues','RevenueFromContractWithCustomerIncludingAssessedTax'],
 Nettogewinn:['NetIncomeLoss']
};
const monate='Januar Februar März April Mai Juni Juli August September Oktober November Dezember'.toLowerCase().split(' ');
// Nur ein einzelner berichteter Konzernbetrag in USD. Kein Ableiten von
// Geschäftsjahren aus Kalenderquartalen, keine Sparten oder Wachstumsraten.
function aussage(text,firma){
 if(!firma.cik||unklar.test(text))return;
 text=text.replace(/\b(\d\d?)\. ([a-zä]+) (20\d\d)\b/i,(match,d,m,j)=>{
  const nr=monate.indexOf(m.toLowerCase())+1;
  return nr?[d,nr,j].join('.'):match
 });
 const periode=/\b(Quartal|Geschäftsjahr|Jahr) (?:bis(?: zum)?|zum|mit Ende(?: am)?) (\d{1,2})\.(\d{1,2})\.(20\d\d)\b/i.exec(text);
 const betrag=/\b(\d{1,6}(?:,\d{1,3})?) (Mrd\.?|Milliarden?|Mio\.?|Millionen?) (?:USD|(?:US[ -]?)?Dollar)\b/i.exec(text);
 const wert=/\b(?:Gesamt)?Umsatz\b|\bNettogewinn\b/i.exec(text);
 if(!periode||!betrag||!wert)return;
 const rest=text.replace(firma.re,'F').replace(periode[0],'P').replace(betrag[0],'B').replace(wert[0],'K')
  .replace(/\b(?:meldet[e]?|erzielte?|verzeichnete?|erwirtschaftete?|hat|hatte|lag|betrug|beträgt|bei|von|rund|etwa|circa|für|im|das|der|ein(?:en)?|gemeldet|erzielt|erwirtschaftet|ausgewiesen)\b/gi,'')
  .replace(/[\s:]/g,'').replace(/[.!]$/,'');
 if(!/^(?:F(?:PKB|PBK|KPB|KBP|BKP)|PF(?:KB|BK)|KFPB|KFBP)$/.test(rest))return;
 const [,art,d,m,j]=periode,end=[j,m.padStart(2,'0'),d.padStart(2,'0')].join('-');
 if(datum(end)!==end||end<'2023')return;
 const metric=/umsatz/i.test(wert[0])?'Umsatz':'Nettogewinn',year=!/^Quartal$/i.test(art);
 const unit=/^Mrd|^Milliard/i.test(betrag[2])?1e9:1e6;
 const value=Number(betrag[1].replace(',','.')),precision=10**(betrag[1].split(',')[1]?.length||0);
 return {firma,metric,year,end,unit,value,precision}
}
function vergleichen({firma,metric,year,end,unit,value,precision},us,stand){
 const topic=firma.name+' · '+metric;
 const label=(year?'Geschäftsjahr':'Quartal')+' bis '+deutsch(end);
 const betrag=n=>zahl(n)+(unit===1e9?' Mrd.':' Mio.')+' USD';
 const rows=kennzahlen[metric].flatMap(k=>liste(us?.[k]?.units?.USD)).filter(x=>{
  if(!x||x.end!==end||!x.start||!x.filed||datum(x.start)!==x.start||datum(x.filed)!==x.filed||
     x.filed<end||x.filed>stand||!Number.isSafeInteger(x.val)||!/^\d{10}-\d{2}-\d{6}$/.test(x.accn))return false;
  const tage=(Date.parse(end)-Date.parse(x.start))/tag;
  return year?tage>=348&&tage<=375&&/^10-K(?:\/A)?$/.test(x.form):tage>=77&&tage<=101&&/^10-[KQ](?:\/A)?$/.test(x.form)
 }).sort((a,b)=>b.filed.localeCompare(a.filed));
 const x=rows[0];
 const angabe='Für das '+label+' wurden bei '+firma.name+' '+betrag(value)+' '+metric+' genannt.';
 if(!x||rows.some(y=>y.filed===x.filed&&(x.val!==y.val||x.start!==y.start)))
  return befund(topic,angabe+' Es liegt kein eindeutiger Vergleichswert aus einem SEC-Bericht vor.','offen','','');
 const url='https://www.sec.gov/Archives/edgar/data/'+firma.cik+'/'+x.accn.replaceAll('-','')+'/'+x.accn+'-index.htm';
 const gleich=Math.round(x.val/(unit/precision))===Math.round(value*precision);
 return befund(topic,angabe+' Im Bericht stehen '+betrag(x.val/unit)+'.',
  gleich?'belegt':'abweichend','SEC · '+x.form+' vom '+deutsch(x.filed),url)
}

// Produkt plus konkrete Einführung auf beiden Seiten. Ein Bericht über
// Benchmarks oder eine bloße Nennung im Feed genügt nicht.
function vorstellungen(sources){
 const out=[];
 for(const [key,name,host,produkt] of [
  ['google','Google','blog.google',/^Gemini [a-z0-9.]+(?: (?:Pro|Flash|Ultra|Nano|Duplex|\d+)){0,2}$/i],
  ['msft','Microsoft','blogs.microsoft.com',/^(?:Microsoft |Azure )?Copilot [a-z0-9.]+$/i],
  ['nvda','NVIDIA','nvidianews.nvidia.com',/^(?:NVIDIA )?(?:GeForce RTX|NVIDIA|Nemotron) [a-z0-9.]+$/i],
  ['firmen','Meta','about.fb.com',/^(?:Muse|Llama) [a-z0-9.]+(?: \d+)?$/i]
 ]){
  if(sources?.[key]?.error)continue;
  for(const row of liste(sources?.[key]?.rows)){
   const model=/^(?:Introducing|Unveiling|NVIDIA Introduces) (.{3,42})$/i.exec(row?.title)?.[1];
   const url=link(row?.url,host);
   if(!model||!produkt.test(model)||!url||!datum(row.publishedAt))continue;
   out.push({name,model,url,date:row.publishedAt})
  }
 }
 return out
}
function neuesProdukt(text,zeit,produkte){
 if(unklar.test(text))return;
 for(const {model,name,date,url} of produkte){
  const age=zeit-Date.parse(date);
  if(!(age>=0&&age<=14*tag))continue;
  const muster=model.replaceAll('.','\\.');
  if(!new RegExp('^'+name+' (?:(?:launcht|veröffentlicht|präsentiert|bringt) (?:mit )?'+muster+'(?:$|[.!]$| (?:als |neue))|(?:hat |stellt )?(?:jetzt |gerade |gestern )?'+muster+' (?:vorgestellt|veröffentlicht|gelauncht|vor|herausgebracht)\\b)','i').test(text))continue;
  return befund(name+' · '+model,name+' hat '+model+' am '+deutsch(datum(date))+' vorgestellt. Der Abgleich betrifft nur die Vorstellung.','belegt',name+' · Ankündigung',url)
 }
}

// Datiertes Belegmaterial, unter anderem aus 03-Research/redaktion.js.
// Enges Zeitfenster und konkrete Aussage je Vorgang. Auch ein passender
// Bericht kann nur einen Teilaspekt klären.
const nvidia='https://www.sec.gov/Archives/edgar/data/1045810/000104581026000101/nvda-20261025.htm';
const nvQuelle='NVIDIA · 10-Q zum 25.10.2026';
function einzelbeleg(s,date){
 if(date<'2026-12-16'||date>'2026-12-31')return;
 if(/\bnvidias?\b/i.test(s)){
  if(/\b(?:zahlungsziel\w*|zahlungsfrist\w*|bezahl\w*|zahl\w*|stundet)\b/i.test(s)&&/\b(?:364 Tage\w*|ein(?:em)? Jahr|1 Jahr|zwölf Monate\w*|12 Monate\w*)\b/i.test(s)){
   if(/\b(?:amazons?|aws)\b/i.test(s))return befund('NVIDIA · Amazon','Gilt die lange Zahlungsfrist für Amazon? NVIDIA nennt für einzelne Kunden 90 Tage bis zu einem Jahr. Wer diese Konditionen erhält, bleibt im Bericht offen.','offen',nvQuelle,nvidia);
   if(!unklar.test(s)&&/^NVIDIA (?:räumt|gibt|gewährt|bietet) (?:einige\w*|bestimmte\w*|ausgewählte\w*|einzelne\w*|manche\w*) Kunden (?:ein |eine )?Zahlungs(?:ziel|frist)(?:e|en)? (?:von )?bis zu (?:ein(?:em)?|1) Jahr\b/i.test(s))
    return befund('NVIDIA · Zahlungsfristen','Die genannte Obergrenze von einem Jahr gilt laut NVIDIA für einzelne Kunden mit guter Bonität bei großen Rechenzentrumsprojekten.','belegt',nvQuelle,nvidia)
  }
  if(/(?:Netto)?Forderungen\b|accounts receivable/i.test(s)&&/\b(?:verdoppelt|81(?:,0)? Milliarden)\b/i.test(s)){
   const genau=!unklar.test(s)&&/^(?:(?:Die )?(?:Netto)?Forderungen von NVIDIA|NVIDIAs (?:Netto)?Forderungen) haben sich (?:von|zwischen) Januar(?: 2026)? (?:bis|und) Oktober 2026 (?:mehr als )?verdoppelt[.!]?$/i.test(s);
   return befund('NVIDIA · Forderungen','NVIDIAs Nettoforderungen stiegen vom 25. Januar bis zum 25. Oktober 2026 von 38,5 auf 81,0 Mrd. USD. '+(genau?'Damit haben sie sich mehr als verdoppelt.':'Der genaue Vergleichszeitraum der Aussage bleibt offen.'),genau?'belegt':'offen',nvQuelle,nvidia)
  }
 }
 if(/\b(?:Google|Gemini)\b/i.test(s)&&/\b(?:FTC|Kinder\w*|Minderjährige\w*|Jugendschutz)\b/i.test(s)&&/\b(?:eine|1) Milliarde (?:US[ -]?)?(?:Dollar|USD)\b/i.test(s)&&/zahl|strafe|vergleich/i.test(s))
  return befund('Google · Kinderdatenschutz','Ist die Milliarde US-Dollar schon gezahlt? Der Vergleichsentwurf nennt eine Hinterlegung auf einem Treuhandkonto. Ein Eingang beim US-Fiskus ist damit offen.','offen','FTC · Entwurf vom 16.12.2026, VII.B','https://www.ftc.gov/system/files/ftc_gov/pdf/2423011-Alphabet-StipulatedOrder.pdf#page=21');
 if(date>='2026-12-17'&&/\bTik ?Tok\b/i.test(s)&&/\b(?:EU|Kommission|DSA)\b/i.test(s)&&/strafe|bußgeld/i.test(s)){
  const genau=!unklar.test(s)&&/(?:die (?:EU|EU-Kommission|Kommission) (?:hat |verhängt )?gegen Tik ?Tok|Tik ?Tok (?:bekommt|hat|erhält) von der (?:EU|EU-Kommission|Kommission)) (?:eine (?:Geld)?strafe|ein Bußgeld) (?:in Höhe )?von 1[,.]9(?:1)? Milliarden Euro(?: verhängt| bekommen)?[.!]?$/i.test(s);
  return befund('TikTok · EU-Bußgeld','Die EU-Kommission verhängte gegen TikTok wegen der Gestaltung der App ein Bußgeld von 1,91 Mrd. Euro. '+(genau?'Die genannte Größenordnung stimmt.':'Die Höhe lässt sich der Passage nicht eindeutig zuordnen.'),genau?'belegt':'offen','EU-Kommission · 17.12.2026','https://digital-strategy.ec.europa.eu/en/news/commission-fines-tiktok-eur191-billion-breaching-digital-services-act')
 }
 if(/\b(?:Copilot|Co-Pilot)\b/i.test(s)&&/\b80 (?:Millionen|Mio)\b/i.test(s)&&/wöchentlich|Woche|weekly/i.test(s))
  return befund('Microsoft · Copilot','Für die Angabe von 80 Millionen wöchentlichen Nutzern fehlt ein öffentlicher Primärbeleg. Wie viele davon zahlen tatsächlich für Copilot?','offen','','');
 if(/\bGemini Titanium\b/i.test(s)&&/Zugang|Zugriff|verfügbar|Partner|Sicherheit|Cyber/i.test(s)){
  const genau=!unklar.test(s)&&/^Gemini Titanium ist (?:nur )?für (?:ausgewählte|zugelassene|geprüfte) Partner verfügbar[.!]?$/i.test(s);
  return befund('Google · Gemini Titanium','Google beschreibt Titanium als Modell für die Cyberabwehr. Zum Start erhalten ausgewählte Partner nach einer Prüfung Zugang.'+(genau?'':' Weitere Aussagen bleiben offen.'),genau?'belegt':'offen','Google · 16.12.2026','https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-titanium-frontier-cyber-defense/')
 }
 if(date>='2026-12-17'&&/\bClaude Conjectures\b/i.test(s)&&/Forschung|Förderung|Millionen|finanzier/i.test(s)){
  const genau=!unklar.test(s)&&/^Anthropic (?:stellt|bietet) für Claude Conjectures bis zu 100 Millionen (?:US[ -]?)?Dollar(?: bereit| zur Verfügung)?[.!]?$/i.test(s);
  return befund('Anthropic · Forschungsförderung','Für Claude Conjectures kündigte Anthropic Fördermittel von bis zu 100 Mio. USD an. Wie viel davon bereits ausgezahlt wurde, bleibt offen.',genau?'belegt':'offen','Anthropic · 17.12.2026','https://www.anthropic.com/conjectures')
 }
 if(unklar.test(s))return;
 if(date>='2026-12-19'&&/^Anthropic (?:beweist|verifiziert|prüft) mit (?:der Sprache )?Rattle Programme bis zum Maschinencode[.!]?$/i.test(s))
  return befund('Anthropic · Rattle','Anthropic dokumentiert die formale Prüfung bis zur ausführbaren Datei. Die Forschungssoftware setzt dabei unter anderem voraus, dass die erste Übersetzungsstufe korrekt arbeitet.','belegt','Anthropic · Projektbeschreibung','https://github.com/anthropics/rattle');
}
const themen=[
 [/zahlungsziel|zahlungsfrist|stundung/i,'Zahlungsfristen','Welche Laufzeit gilt für welchen Vertrag?'],
 [/forderung\w*|receivables/i,'Forderungen','Welche Forderungen stehen an den beiden Bilanzstichtagen aus?'],
 [/umsatz|erlös/i,'Umsatz','Auf welchen Zeitraum und welchen Geschäftsbereich bezieht sich die Angabe?'],
 [/nettogewinn|gewinn|verlust/i,'Ergebnis','Wie hoch ist das ausgewiesene Ergebnis nach Steuern?'],
 [/export|schmuggel|lieferstopp|lieferung\w* nach china/i,'Chip-Exporte','Welche Produkte und Zielländer sind tatsächlich betroffen?'],
 [/investition|investiert|kapitalausgaben/i,'Investitionen','Welcher Betrag ist bereits vertraglich zugesagt?'],
 [/strafe|bußgeld|klage|vergleichsentwurf|ermittlung/i,'Verfahren','Welche Entscheidung ist bereits rechtskräftig?'],
 [/übernahme|übernimmt|kauft/i,'Übernahme','Sind Kaufpreis und Vertragsabschluss bestätigt?'],
 [/openrouter|benchmark|ranking|intelligence index/i,'Modellvergleich','Welche Modelle wurden wann und mit welcher Kennzahl verglichen?'],
 [/werbung|anzeigen|werbeerlös/i,'Werbung','Welche Werbeformate sind bereits verfügbar?'],
 [/copilot|gemini|claude|chatgpt|sprachmodell|ki-modell/i,'KI-Produkte','Welche Funktionen sind bereits für Kunden verfügbar?']
];
function thema(s,firmenTreffer){
 const firma=firmenTreffer[0]?.name||(/ChatGPT/i.test(s)?'OpenAI':/Gemini/i.test(s)?'Google':/Claude/i.test(s)?'Anthropic':'');
 const t=themen.find(([rx])=>rx.test(s));
 if(firma&&t)return befund(firma+' · '+t[1],t[2]+' Die Angabe zu '+firma+' ist noch ungeprüft.','offen','','')
}

// Whisper kann einen Satz auf mehrere Segmente verteilen. Nur unmittelbar
// benachbarte Teile verbinden. Unbekannte Zeiten bleiben null.
function saetze(segments){
 const rows=[];
 let last;
 for(const x of segments){
  const text=x.text.trim().replace(/\s+/g,' ');
  const start=Number.isFinite(x.start)&&x.start>=0?Math.floor(x.start):null;
  if(last&&start!==null&&last.start!==null&&start>=last.start&&start-last.end<=4&&start-last.start<25&&last.text.length+text.length<450&&
     (!/[.!?]$/.test(last.text)||/\b(?:Mio|Mrd)\.$/.test(last.text))){
   last.text+=' '+text;
   last.end=x.end
  }else{
   last={start,end:x.end,text};
   rows.push(last)
  }
 }
 const parts=rows.flatMap(x=>x.text.split(/(?<=[.!?])(?<!\bMio\.)(?<!\bMrd\.)(?<!\b\d\d?\.)\s+(?=[A-ZÄÖÜ])/).map(text=>({text,start:x.start})));
 // Benachbarte Sätze liefern bei gesprochenen Rückbezügen allenfalls
 // eine offene Prüffrage. Niemals aus einem Kontextfenster bestätigen.
 const kontext=[];
 for(const [i,x] of parts.entries()){
  if(x.start===null||!/(?:364 Tage|ein(?:em)? Jahr|1 Jahr|zwölf Monate|12 Monate|Milliarde (?:US[ -]?)?Dollar|verdoppelt)/i.test(x.text))continue;
  const text=parts.slice(Math.max(0,i-3),i+4).filter(y=>y.start!==null&&Math.abs(y.start-x.start)<=22&&!ausschluss.test(y.text)).map(y=>y.text).join(' ');
  if(text.length>x.text.length)kontext.push({text,start:x.start,kontext:true})
 }
 return parts.concat(kontext)
}
export async function pruefen({transcript,edition={}}){
 const produkte=vorstellungen(edition.sources),cache=new Map();
 async function auswahl(rows,date,limit){
  const treffer=new Map(),stand=datum(date);
  for(const {text,start,kontext} of rows){
   if(typeof text!=='string'||text.length>600||ausschluss.test(text))continue;
   let result=einzelbeleg(text,stand);
   if(kontext&&result?.status!=='offen')continue;
   const namen=firmen.filter(x=>x.re.test(text));
   const check=!result&&namen.length===1&&aussage(text,namen[0]);
   if(check&&stand>=check.end){
    const cik=check.firma.cik;
    if(!cache.has(cik)&&cache.size<5){
     if(cache.size)await new Promise(r=>setTimeout(r,150));
     cache.set(cik,await sec(cik).catch(()=>null))
    }
    result=vergleichen(check,cache.get(cik),stand)
   }
   result??=neuesProdukt(text,Date.parse(date),produkte)??thema(text,namen);
   if(!result)continue;
   const score=result.status!=='offen'?4:result.url?3:check||result.topic==='Microsoft · Copilot'?2:1;
   if((treffer.get(result.topic)?.score||0)<score)treffer.set(result.topic,{score,row:{...result,start}})
  }
  return [...treffer.values()].sort((a,b)=>b.score-a.score).slice(0,limit).map(x=>x.row)
 }
 let podcast=edition.podcast??null;
 const segments=liste(transcript?.segments).filter(x=>typeof x?.text==='string'&&x.text.trim());
 if(segments.length&&transcript.episode){
  const {id,title,url,date}=transcript.episode;
  const direct=id==='LINDALA6508638376'?'https://www.doppelgaenger.io/compute-now-pay-later-amazon-zahlt-nvidia-erst-in-1-624/':'';
  const episode={id,title,url:direct||link(url,'www.doppelgaenger.io')||'https://www.doppelgaenger.io/',date};
  const letzteMarke=segments.reduce((end,x)=>Number.isFinite(x.end)?Math.max(end,x.end):end,0);
  const laufzeit=liste(edition.sources?.pod?.rows).find(row=>row?.episode===id)?.duration;
  const duration=Math.ceil(letzteMarke||(Number.isFinite(laufzeit)?laufzeit:0));
  const checks=await auswahl(saetze(segments),date,7);
  podcast={episode,method:transcript.method,status:'ok',duration,checks}
 }
 const newsletterChecks=[],seen=new Set();
 for(const entry of liste(edition.synth?.entries).slice(0,3)){
  const articleUrl=link(entry?.url,'www.synthszr.com');
  if(!articleUrl.startsWith('https://www.synthszr.com/de/posts/')||!datum(entry.publishedAt)||seen.has(articleUrl))continue;
  seen.add(articleUrl);
  const rows=[...liste(entry.topics),entry.title].map(text=>({text,start:null}));
  const checks=await auswahl(rows,entry.publishedAt,2);
  for(const check of checks)newsletterChecks.push({...check,articleUrl,publishedAt:entry.publishedAt})
 }
 return {podcast,newsletterChecks}
}
