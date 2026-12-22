# ECLIPTIC · Öffentliche Marktausgabe

Nichtkommerzieller Nachrichtenüberblick. Die GitHub Action holt öffentliche Quellen und erstellt morgens, vor Xetra und vor US-Handelsbeginn sowie abends eine gemeinsame Ausgabe. Alle Zeiten gelten für Berlin. Geplante Läufe können sich verzögern. Bei Ausfall bleibt der letzte Stand mit Zeitstempel erhalten.

Die Daten enthalten Quellennamen, Überschriften, Kapitelverweise, Links und Tagesstände. Der Abgleich mit den eigenen Favoriten und Positionen erfolgt auf dem jeweiligen Gerät. Diese Ausgabe enthält keine Anlegerprofile.

Quellen und Zuordnung stehen bei den Einträgen in edition.json. Kryptodaten und berechnete Veränderungen basieren auf [Coin Metrics Community Data](https://coinmetrics.io/) unter [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). Weitere Referenzdaten von [EZB](https://www.ecb.europa.eu/) und [US Treasury](https://home.treasury.gov/). Keine Anlageberatung.

## Aktien

Für eine feste, von den Nutzern unabhängige Auswahl werden aus [StocksScores](https://stocksscores.com/posts/46/) je abgeschlossenem US-Handelstag Trend, Änderungen und bis zu 52 abgeschlossene Wochenkerzen abgeleitet. Ab 26 Wochen markieren wir getrennte Tiefs, die eine Erholung zeigen und seitdem nicht per Wochenschluss unterschritten wurden. Beobachtungszonen dienen der vertieften Prüfung. Sie sind keine Kursziele. Es werden keine vollständigen OHLCV-Reihen gespeichert. Bei fehlenden Daten bleiben ältere Auswertungen als veraltet markiert. Themen aus der Börsenpresse beruhen auf einem automatischen Abgleich der Überschriften. Die verlinkten Texte wurden dadurch nicht redaktionell geprüft.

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

## Unternehmensberichte

Der eigenständige Lauf in [.github/workflows/financials.yml](.github/workflows/financials.yml) prüft 71 fest definierte Börsennotierungen. Der öffentliche Standard-Runner läuft an US-Börsentagen im Zeitfenster der SEC dreimal stündlich, am europäischen Morgen stündlich und am Wochenende ergänzend. Geplante Starts können sich verzögern. Eine manuelle Wiederholung ist über Actions möglich. Das Skript benötigt Node 24, keine zusätzlichen Pakete und keine Zugangsdaten zu Marktdatenanbietern.

- Die [SEC-Schnittstellen](https://www.sec.gov/search-filings/edgar-application-programming-interfaces) liefern Einreichungen und strukturierte Geschäftszahlen. Eine Ergebnismeldung in Formular 8-K, Abschnitt 2.02, wird als Vorabinformation vermerkt. Der Zahlenimport wartet auf den zugehörigen Quartals- oder Jahresabschluss. Änderungen werden über die Einreichungsnummer und die Periode erkannt.
- Für zwölf Monate wird das letzte volle Geschäftsjahr um den kumulierten neuen Zwischenbericht ergänzt und der entsprechende Vorjahreszeitraum abgezogen. Berichte mit unklarer Aktienbasis, fehlender Historie oder abweichender Währung bleiben eingeschränkt. Bei Banken und Sonderfällen sind die angezeigten Kennzahlen einzeln zu interpretieren.
- Für den historischen Vergleich dienen 20 US-Handelstage nach der damaligen Veröffentlichung. Gespeichert wird der Median der nicht dividendenbereinigten Schlusskurse von [StocksScores](https://stocksscores.com/posts/46/). Die aktuelle Kursbasis wird separat in der Anwendung ermittelt. Es gibt keine Speicherung ganzer Kursreihen.
- Internationale Emittenten werden je nach Verfügbarkeit über SEC-Jahresabschlüsse, Quartalszahlen oder die Berichtsverzeichnisse der Unternehmen geprüft. Der Hinweis auf ein 6-K belegt nur eine Einreichung. Eine erkannte Berichtsperiode ohne Veröffentlichungsdatum erhält ein Erkennungsdatum. Bei nicht erreichbaren Quellen bleibt ein alter Stand erkennbar.
- Der Lauf schreibt nur die öffentliche Datei financials.json. Bei unveränderten Daten wird der Prüfzeitpunkt etwa alle sechs Stunden fortgeschrieben. Ein großflächiger Ausfall bricht die Ausgabe ab. Einzelfehler bleiben gekennzeichnet und werden erneut geprüft. Es werden keine Profile, Watchlists oder Depotinformationen übertragen.

Tests mit `node --test tests/*.test.mjs` und Aktualisierung mit `node job/financials.mjs`.

### Langfristcharts

Der bestehende Tageslauf ergänzt mit job/langfrist.mjs die festen US-Titel um abgeschlossene Wochen und Monate aus der gleichen StocksScores-Quelle. chartbook.json enthält bis zu 290 Wochen und 120 Monate, Preise in Tausendsteln und relative Volumengewichte je Zeiteinheit. Erneute Abfragen nur bei Periodenwechsel oder fehlendem Stand. Nicht verfügbare Perioden werden nicht aufgefüllt. Der Browser blendet veraltete Reihen aus. Die Volumenverteilung im Chart ist über die Spanne jeder Kerze geschätzt. Die Markierungen der Nutzer bleiben je Browser lokal.
