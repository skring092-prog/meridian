# ECLIPTIC · Öffentliche Marktausgabe

Nichtkommerzieller Nachrichtenüberblick. Die GitHub Action holt öffentliche Quellen und erstellt morgens, vor Xetra und vor US-Handelsbeginn sowie abends eine gemeinsame Ausgabe. Alle Zeiten gelten für Berlin. Geplante Läufe können sich verzögern. Bei Ausfall bleibt der letzte Stand mit Zeitstempel erhalten.

Die Daten enthalten Quellennamen, Überschriften, Kapitelverweise, Links und Tagesstände. Der Abgleich mit den eigenen Favoriten und Positionen erfolgt auf dem jeweiligen Gerät. Diese Ausgabe enthält keine Anlegerprofile.

Quellen und Zuordnung stehen bei den Einträgen in edition.json. Kryptodaten und berechnete Veränderungen basieren auf [Coin Metrics Community Data](https://coinmetrics.io/) unter [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). Weitere Referenzdaten von [EZB](https://www.ecb.europa.eu/) und [US Treasury](https://home.treasury.gov/). Keine Anlageberatung.

## Aktien

Für eine feste, von den Nutzern unabhängige Auswahl werden aus [StocksScores](https://stocksscores.com/posts/46/) je abgeschlossenem US-Handelstag Trend, Änderungen und technische Prüfzonen ermittelt. Es werden keine vollständigen OHLCV-Reihen gespeichert. Bei fehlenden Daten bleiben ältere Auswertungen als veraltet markiert. Themen aus der Börsenpresse beruhen auf einem automatischen Abgleich der Überschriften. Die verlinkten Texte wurden dadurch nicht redaktionell geprüft.

## Morgenbriefing

Automatische Abrufe laufen morgens mehrfach sowie vor und nach dem US-Handel. Der Zeitplan steht in der Workflow-Datei in UTC. GitHub kann Läufe verzögern. Das [Briefing](briefing.md) zeigt den Stand des letzten Cloud-Laufs. Die App prüft die gesondert veröffentlichte redaktionelle Ausgabe zusätzlich direkt. Persönliche Filter bleiben auf dem Gerät. Eine neue Doppelgänger-Folge wird aus dem öffentlichen RSS-Feed erkannt. Ein verlinktes deutsches Transkript hat Vorrang. Andernfalls läuft faster-whisper auf dem temporären Linux-Runner. Audio und Abschrift werden weder eingecheckt noch als Artefakt hinterlegt. Bei einem Fehler läuft die Nachrichtenauswahl weiter. Bei der nächsten Abfrage wird eine noch fehlende Folge erneut versucht.

Der automatische Quellenvergleich erfasst einzelne Aussagen aus der Folge und aus Synthszr. Er prüft klar bezeichnete Umsatz- und Nettogewinnbeträge in USD mit Periodenende gegen SEC-Berichte sowie ausgewählte Produktmeldungen und datierte Einzelbelege. Der Status gilt nur für die konkret beschriebene Aussage. Offene Fragen, Schätzungen und mögliche Kursfolgen sind keine bestätigten Fakten. Zeitmarken können wegen Werbung abweichen. Bei Synthszr werden Berichte nur im Arbeitsspeicher ausgewertet. Für die Wiederverwendung einer Ausgabe bleiben die Prüfergebnisse erhalten. Morning Bid ist nur als Link verfügbar.

## Fünf Stufen der gemeinsamen Recherche

Der geplante Cloud-Lauf verwendet öffentliche Daten und nachvollziehbare Regeln. Er benötigt keinen laufenden Rechner und ruft kein kostenpflichtiges Sprachmodell auf.

1. Global Markets sammelt internationale Meldungen und amtliche Veröffentlichungstermine. Die Hauptauswahl umfasst höchstens drei unterschiedliche Entwicklungen der letzten 24 Stunden. Entscheidend sind Belegart, Aktualität, mögliche Tragweite und sachliche Einordnung. Wiederholungen derselben Quelle, Branche oder Firma erhalten einen Abschlag. Die Klassifikation nach Titel und Metadaten kann irren.
2. Market Intelligence erfasst US-Marktbreite und Sektorbewegung zum letzten Schluss. Eine Rotation setzt eine Vergleichssitzung voraus. [ICI](https://www.ici.org/research/stats/combined_flows) liefert separate Wochenschätzungen der Fondsflüsse.
3. Opportunity Scout prüft einen US-gelisteten Querschnitt von bis zu elf Branchen und vertieft bis zu 33 Unternehmen je Handelstag. Die Anzeige nennt Ausfälle, Alter und Gegenargumente. Die Vorprüfung zu Revisionen, gemeldeten Käufen und Umsatztrends ersetzt keine Prüfung des Originalberichts. Ein technischer Hinweis ist kein bestätigter Anlass.
4. Risk Manager verbindet Marktbreite, [OFR](https://www.financialresearch.gov/financial-stress-index/), Treasury und [NY Fed](https://www.newyorkfed.org/markets/reference-rates/sofr). Die vier Schwellen sind eigene Orientierungswerte ohne prognostizierte Wahrscheinlichkeit. Die einzelnen Reihen haben verschiedene Stichtage.
5. Die Gegenprüfung trennt Gegenargumente, belegte Befunde und offene Medienbehauptungen. Der Rückblick zählt je Berliner Tag höchstens eine Morgenauswahl. Er vergleicht die Anteile im erfassten Angebot mit der tatsächlichen Auswahl. Er kann Lücken im Quellenangebot selbst nicht beseitigen. Die ersten sieben Tage füllen sich erst mit den tatsächlichen Ausgaben.

Die unabhängige redaktionelle Recherche kann zusätzliche Belege und Einordnungen beisteuern. Themen ohne tragfähige Grundlage bleiben offen. Erst die App gleicht die fertige Ausgabe mit lokal gespeicherten Interessen ab.

Die Modultests laufen mit `node --test tests/*.test.mjs`.
