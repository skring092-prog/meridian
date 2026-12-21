# ECLIPTIC · Öffentliche Marktausgabe

Nichtkommerzieller Nachrichtenüberblick. Die GitHub Action holt öffentliche Quellen und erstellt morgens, vor Xetra und vor US-Handelsbeginn sowie abends eine gemeinsame Ausgabe. Alle Zeiten gelten für Berlin. Geplante Läufe können sich verzögern. Bei Ausfall bleibt der letzte Stand mit Zeitstempel erhalten.

Die Daten enthalten Quellennamen, Überschriften, Kapitelverweise, Links und Tagesstände. Der Abgleich mit den eigenen Favoriten und Positionen erfolgt auf dem jeweiligen Gerät. Diese Ausgabe enthält keine Anlegerprofile.

Quellen und Zuordnung stehen bei den Einträgen in edition.json. Kryptodaten und berechnete Veränderungen basieren auf [Coin Metrics Community Data](https://coinmetrics.io/) unter [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). Weitere Referenzdaten von [EZB](https://www.ecb.europa.eu/) und [US Treasury](https://home.treasury.gov/). Keine Anlageberatung.

## Aktien

Für eine feste, von den Nutzern unabhängige Auswahl werden aus [StocksScores](https://stocksscores.com/posts/46/) je abgeschlossenem US-Handelstag Trend, Änderungen und technische Prüfzonen ermittelt. Es werden keine vollständigen OHLCV-Reihen gespeichert. Bei fehlenden Daten bleiben ältere Auswertungen als veraltet markiert. Themen aus der Börsenpresse beruhen auf einem automatischen Abgleich der Überschriften. Die verlinkten Texte wurden dadurch nicht redaktionell geprüft.

## Morgenbriefing

Automatische Abrufe laufen morgens mehrfach sowie vor und nach dem US-Handel. Der Zeitplan steht in der Workflow-Datei in UTC. GitHub kann Läufe verzögern. Das [Briefing](briefing.md) zeigt den Stand des letzten Cloud-Laufs. Die App prüft die gesondert veröffentlichte redaktionelle Ausgabe zusätzlich direkt. Persönliche Filter bleiben auf dem Gerät. Eine neue Doppelgänger-Folge wird aus dem öffentlichen RSS-Feed erkannt. Ein verlinktes deutsches Transkript hat Vorrang. Andernfalls läuft faster-whisper auf dem temporären Linux-Runner. Audio und Abschrift werden weder eingecheckt noch als Artefakt hinterlegt. Bei einem Fehler läuft die Nachrichtenauswahl weiter. Bei der nächsten Abfrage wird eine noch fehlende Folge erneut versucht.

Der automatische Quellenvergleich erfasst einzelne Aussagen aus der Folge und aus Synthszr. Er prüft klar bezeichnete Umsatz- und Nettogewinnbeträge in USD mit Periodenende gegen SEC-Berichte sowie ausgewählte Produktmeldungen und datierte Einzelbelege. Der Status gilt nur für die konkret beschriebene Aussage. Offene Fragen, Schätzungen und mögliche Kursfolgen sind keine bestätigten Fakten. Zeitmarken können wegen Werbung abweichen. Bei Synthszr werden Berichte nur im Arbeitsspeicher ausgewertet. Für die Wiederverwendung einer Ausgabe bleiben die Prüfergebnisse erhalten. Morning Bid ist nur als Link verfügbar.
