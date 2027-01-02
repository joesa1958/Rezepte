# Rezepte · 14. Dezember 2026

## Stand

V65 ist der Stand für die Veröffentlichung über GitHub Pages. Der unveränderte Git-Stand 3c20adfbb046bc400dcd5f2a49c556941e0d867d steht auf sicherung-v64-20261214. V65 wurde auf entwicklung-import-20261214 geprüft. Das Programm wird weiterhin über main bereitgestellt. Vor dem Übernehmen den Stand von main mit dem geprüften Ausgangsstand abgleichen.

Die inhaltliche Korrektur der beiden geprüften Kategorien wurde getrennt bereitgestellt und nach dem Schreiben zurückgelesen. Private Daten und Originaldateien bleiben außerhalb dieses Repositorys. Der private Prüfbericht enthält den Änderungsnachweis und die Rücksicherung.

## Änderungen

- Der Import trennt Überschriften, Rezeptteile, Zeiten, Nährwertblöcke, Quellen und Hinweise. Ein nummerierter Schritt kann mehrere Druckzeilen umfassen. Die ausführliche Fastenanleitung wird als Dokument erkannt.
- Der Neuimport und das Ergänzen nutzen den gleichen Parser. Vorhandene Nährwertfelder haben beim Ergänzen Vorrang. Die Zuordnung von Portionen und 100 g erfordert eine Bezugsgröße. Mengenbereiche bleiben als Text erhalten.
- times.gesamt speichert die ausgewiesene Dauer unabhängig von arbeit, garen und ruhe. nutrition.port und nutrition.g100 verwenden kcal, e, f, kh und optional b für Ballaststoffe. Die Bearbeitung und PDF-Ausgabe berücksichtigen b.
- nutritionBasis enthält den Zutaten- und Portionsstand zur Prüfung in GutEssen. nutritionMethod mit dem Wert filtrate kennzeichnet abgesiebte Gerichte. Fehlende Werte bleiben offen.
- Ein Versionskonflikt im selben Rezeptfeld stoppt den Abgleich. Der lokale Stand bleibt ausstehend und exportierbar. Fremde Änderungen an anderen Feldern werden übernommen. Kein automatisches Neuerstellen einer bekannten, vorübergehend fehlenden Datenbank.

## Testlauf

Im Repository mit Node und Python mit Playwright sowie installiertem Chromium ausführen. Für abweichende Browserpfade kann CHROMIUM gesetzt werden. Der Ordner enthält die privaten Original-PDFs in den Rezeptunterordnern.

```sh
node --check app.js
node tests/import.cjs
python tests/web.py /pfad/rezepte --db /pfad/rezepte.json
```

Bestanden in Chromium bei 390 × 844 Pixeln. 25 PDF-Dateien wurden mit dem eingebundenen PDF.js gelesen. Die Tests vergleichen SHA-256 der Originaldateien und der geprüften Parserausgaben. Abweichende Vorlagen, lokale Speicherung, Ergänzung, Formular und Konfliktfälle mit nachgebildeten Dropbox-Antworten wurden geprüft. Bereits bekannte oder neue abweichende PDF-Layouts weiterhin in der Vorschau prüfen. Kein OCR für Bild-PDFs.

## Freigabe

Der veröffentlichte GutEssen-Stand berechnet Zutaten selbst. Eine getrennte Anpassung auf pruefung-rezeptwerte-20261214 im Projekt Naehrwerte bietet die Portionsübernahme an. Vor der Freigabe der GutEssen-Änderung den vollständigen Live-Abgleich auf dem angemeldeten iPhone einschließlich Tagebuch und erneuter Synchronisation prüfen. V64 blendet neue Gesamtzeit- und Ballaststofffelder aus. Die vollständigen Schätzwerte sind im privaten Prüfbericht enthalten.

## V66 · Kategoriesymbole

V66 baut auf V65 auf. Die Auswahl enthält 60 eingebettete Liniensymbole in sechs Gruppen und die neun bestehenden Farben. Auf der Startseite den Stift und anschließend das Symbol neben dem Kategorienamen antippen. Die Gruppe wechseln, auf ein Symbol tippen und über „Fertig“ zurückkehren. Die Auswahl wird wie bisher automatisch gespeichert.

Für Camperküche und Schonkost gibt es eigene Standardsymbole. Das bisherige Brotsymbol der Kategorie „Schonkost & Aufbaukost“ wird in der Ansicht durch die Schale mit Herz ersetzt. Eine erneute manuelle Wahl, auch von Brot, hat Vorrang. Beim Öffnen ist keine Umschreibung der Rezeptdatei nötig.

Zusätzlicher Test mit Python und Playwright über `python tests/symbole.py`. Prüft die sechs Gruppen, alle Motive, vier Bildschirmbreiten, Farbauswahl und Beibehaltung der manuellen Auswahl beim Neuladen.

## V67 · Original-PDF im Rezept lesen

Der Schalter „PDF einblenden“ lädt den Anhang auf Wunsch über den bestehenden Dropbox-Zugang. PDF.js zeigt jeweils eine Seite direkt in der Rezept- oder Dokumentansicht. Die Pfeile wechseln die Seite, Plus und Minus ändern den Zoom von 100 bis 300 Prozent. Die Prozentanzeige setzt auf Seitenbreite zurück. „PDF separat öffnen“ bleibt verfügbar, sobald der temporäre Link vorliegt.

Beim Aktualisieren der Ansicht bleiben Seite, Zoom und Bildausschnitt erhalten. Schließen und Navigieren beenden den Ladevorgang und geben den PDF-Viewer frei. Keine Änderung der Rezeptdatei oder der Originale.

Der Browsertest mit Chromium und simuliertem Dropbox-Download prüft die Vorschau, Seitenwechsel, Zoom, Scrollposition, Neuversuch, Schließen und Schreibfreiheit. Aufruf über `python tests/pdf-vorschau.py mehrseitig.pdf weitere.pdf` mit Playwright. Die erste Datei muss mindestens zwei Seiten haben. 25 Originale sowie die bestehenden Import-, Symbol- und Abgleichtests wurden geprüft. Ein Test auf einem echten iPhone steht aus.

## V68 · Hinweise in Rezept und Kochansicht

Nur Backofen, Zeit und Thermomix werden eigens angezeigt. Die bisherige automatische Herdkennzeichnung entfällt. Zeitspannen, Sekunden und Bruchteile von Stunden bleiben erkennbar. Keine Änderung gespeicherter Rezepttexte.

Mit Playwright und Chromium prüft `python tests/schritte.py` beide Ansichten. Eine lokale Rezeptdatei als optionales Argument ermöglicht zusätzlich die Prüfung aller gespeicherten Schritte ohne Dropbox-Zugriff.

## V80 · Rezeptvarianten (2. Januar 2027, auf Wunsch direkt live, Gerätetest folgt)

- Ein Rezept kann Varianten haben (Var. A, Var. B …, frei benannt) mit eigenen Zutaten und Mengen, auf Wunsch eigener Zubereitung und eigenen Zeiten. Datenformat im README.
- Alle acht Nährwerte je Variante. Geänderte Zutaten, Mengen und Portionen werden ohne KI nachgerechnet, wenn die Grundwerte bekannt sind. Sonst gelten die Werte als überholt und gehen nicht an GutEssen.
- KI-Import: Varianten aus den Wünschen, in der Prüfansicht vor dem Speichern änderbar. Braucht den KI-Dienst zu V80 (Feld `varianten`). Der Dienst zuerst, dann die App.
- GutEssen und GutEinkaufen brauchen keine Änderung.
- Änderungen an verschiedenen Varianten auf zwei Geräten bleiben beide erhalten (`op.vars`).
- Prüfung: `node tests/varianten.cjs`, mit `GUTESSEN`, `GUTEINKAUFEN`, `ALTE_APP` und `BESTAND` auch gegen den echten Code der anderen Apps.

## V79 · KI-Import mit zusätzlichen Wünschen (2. Januar 2027)

- Feld „Zusätzliche Wünsche (optional)“ bei Internetadresse, kopiertem Text, PDF, Foto und Handschrift, höchstens 1.000 Zeichen. Bei mehreren Rezepten im PDF auch in der Auswahl.
- Neu: Kopierter Text lässt sich mit KI auslesen. Steht Text im Feld, gilt er statt der Adresse, die Adresse wird Quelle. „Ohne KI anlegen“ bleibt wie bisher.
- Die Wünsche gehen im selben Auftrag mit (`wuensche`), kein weiterer KI-Aufruf. Ohne Wünsche ist die Anfrage an die KI zeichengleich mit V78.
- Die Prüfansicht zeigt je Wunsch „Umgesetzt“, „Nur teilweise“ oder „Nicht umgesetzt“, an jeder geänderten Zeile den Text der Vorlage und was weggelassen wurde.
- Ohne KI geprüft: Steht eine ersetzte Zutat noch in einem Schritt oder blieb eine Menge beim Umrechnen stehen, muss die Zeile vor dem Speichern geklärt werden.
- Nährwertangaben der Vorlage gelten nach einer Anpassung nicht mehr, alle acht Werte werden aus den neuen Zutaten gerechnet.
- Es entsteht immer genau ein Rezept. Weitere Alternativen nennt die KI nur als „nicht berechnet“ (Vorbereitung auf Rezeptvarianten).
- Gespeichert wird nur zusätzlich `ki.liste` mit `{t: 'Wunsch: …', h: 'wunsch'}`. Keine neuen Felder, vorhandene Rezepte bleiben unberührt.
- Braucht den KI-Dienst mit dem Feld `wuensche`.

## V78 · Hinweise „Mit KI ergänzt“ (2. Januar 2027)

- Hinweise stehen in normaler, kleinerer Schrift mit Datum und „Es gilt immer das Rezept oben“.
- „Hinweise ändern oder löschen“ steht direkt in der Karte. Geänderte Hinweise bekommen `g: 1`. Sind alle gelöscht, steht `ki.aus: 1` und die Karte fehlt; `ki.vorher` bleibt in den Daten.
- „Stand vor der Prüfung zurückholen“ nennt vor dem Bestätigen, was zurückgesetzt wird.

## V75 · Webseiten und PDF mit KI auslesen (1.1.2027)

- „Neues Rezept“, „Webseite“: Internetadresse einfügen, „Mit KI auslesen“. Der KI-Dienst ruft die Seite ab, Rezeptdaten der Seite haben Vorrang. Quelle ist immer die Internetadresse. Das Rezeptbild steht in der Prüfansicht und lässt sich weglassen, die Herkunft kommt in die Notizen.
- Gesperrte Seiten und Bezahlschranken werden gemeldet und nie umgangen. Dann bietet die App PDF, Text oder Foto an.
- „PDF“: Jede Seite geht als Bild an die KI, damit auch Scans und Handschrift mitkommen, dazu die Textebene. Höchstens 12 Seiten je Auftrag und 30 MB, bei längeren Dateien wählt man die Seiten. Das Original-PDF liegt wie bisher in `recipe.pdf`.
- Mehrere Rezepte im PDF: Der erste Auftrag liefert nur die Liste, danach wird jedes gewählte Rezept einzeln gelesen und geprüft.
- „Ohne KI anlegen“ ist der bisherige kostenlose Weg. Ohne eingeschaltete KI sieht „Neues Rezept“ aus wie bisher.
- Keine neuen Felder in `rezepte.json`, keine Änderung an vorhandenen Rezepten.
- Aus dem Gerätetest am 1.1.2027: Gerichtfoto aus dem PDF wird Rezeptbild (ohne KI), Gesamtzeit kürzer als Kochzeit wird gefragt, „1 gestr. TL Salz“ wird „1 TL Salz (gestrichen)“ und „1 stick (113 g) Butter“ wird „113 g Butter (1 stick)“ (beides wegen GutEssen, nur beim Import), „Ohne Kategorie“ lässt sich öffnen (Fehler bestand schon vorher), Kartoffeln zählen beim Sammelwort „Gemüse“.
- Regel von Jörg: 1000 ml sind 1 L. Ab 1.000 ml zeigt die App überall L, darunter ml. Nur Anzeige, gespeicherte Texte bleiben.

## V74 · Verbrauch zurücksetzen (1.1.2027)

- Einstellungen, „Kosten“: „Zurücksetzen“ bei „Bisher verbraucht“, mit Nachfrage, wie in GutEssen V73. Danach 0,00 $ und neues „Erfasst seit“. Das Budget bis zur Kostengrenze beginnt von vorn, für beide iPhones.
- Die Zahl liegt beim KI-Dienst (`POST /v1/zuruecksetzen`). Frühere Buchungen bleiben dort stehen, eine Sicherheitssperre bleibt bestehen. Während eines laufenden Auftrags geht es nicht.
- Ohne neuen KI-Dienst fehlt die Taste, sonst ändert sich nichts.

## V73 · Salz wird geschätzt statt „unbekannt“ (1.1.2027)

- Steht bei Salz, Brühe oder Ähnlichem keine Menge, schätzt die KI beim Import und beim Prüfen eine übliche Menge. Die App zeigt „~ 1,5 g“. Die Zutatenliste bleibt unverändert.
- Steht eine Menge da oder wird sie nachgetragen (auch „1 TL Salz“), gilt diese. Originalwerte und von Hand eingetragene Werte bleiben.
- Schon mit V72 geprüfte Rezepte: „Mit KI prüfen und ergänzen“ schlägt nur das fehlende Salz vor, alle anderen Werte bleiben.
- Übergabe an GutEssen unverändert: In `nutrition` stehen weiter nur Zahlen, `nutritionBasis` ändert sich durch das Salz nicht. Der Test liest die Werte so wie GutEssen V71.
- Braucht den KI-Dienst mit dem Feld `salz`. Ältere Dienste oder Apps arbeiten weiter, dann bleibt Salz „unbekannt“.

## V72 · KI prüft Rezepte und schlägt Ergänzungen vor (abgenommen und veröffentlicht am 31.12.2026)

- Beim KI-Import prüft die KI im selben Auftrag auf Lücken, Widersprüche und unplausible Angaben. Jeder Vorschlag zeigt seine Herkunft (aus der Zubereitung, berechnet, KI-Schätzung) und wird einzeln übernommen, geändert oder verworfen. Offene Vorschläge werden nicht gespeichert.
- „Mit KI prüfen und ergänzen“ am gespeicherten Rezept. Geändert werden nur übernommene Stellen, der Stand vor der Prüfung lässt sich zurückholen. Notizen und Fotos gehen nicht an die KI.
- Nach jeder Übernahme rechnet die App alle acht Nährwerte ohne weitere KI-Anfrage neu.
- Vor dem Übernehmen neuer Nährwerte stehen bisherige und neue Werte nebeneinander.
- Auch nach dem Speichern ziehen Nährwerte und „Mit KI ergänzt“ bei Änderungen an Zutaten, Menge und Zeiten mit. Originalwerte und von Hand eingetragene Werte bleiben. Gilt für Rezepte, die ab V72 mit KI importiert oder geprüft wurden.
- Fremde Maße beim neuen Import: „etwa 240 ml Milch (1 cup)“, damit GutEssen die Menge richtig liest.
- Unter den Nährwerten steht, welche Zutaten ohne Menge nicht mitgerechnet sind.

## V71 · KI-Import übersetzt fremdsprachige Rezepte (veröffentlicht am 31.12.2026)

- Fremdsprachige Vorlagen kommen auf Deutsch in die Prüfansicht, der Originaltitel steht in Klammern dahinter.
- cup, oz, lb, stick und Ähnliches bleiben stehen, dahinter steht „(etwa 150 g)“. Beim Umrechnen der Menge wächst die Klammer mit.
- „425 °F (etwa 220 °C)“: °C rechnet der KI-Dienst aus. Temperaturanzeige und Vorheiz-Hinweis der App nutzen nur °C.

## V70 · Korrekturen aus dem Gerätetest (abgenommen und veröffentlicht am 31.12.2026)

- „knapp“, „gut“, „etwa“, „circa“, „rund“ und „ungefähr“ vor einer Zahl gehören zur Menge und werden mit umgerechnet.
- „die anderen Zutaten“ nimmt das Ei mit, wenn später nur mit Eigelb bestrichen wird. Das Wort „ein“ gilt nicht mehr als Ei.
- Ohne Kategorie entscheidet der Name (Zopf, Brot, Kuchen …), ob „Backzeit“ und „Jetzt backen“ steht.
- Salz ohne genaue Menge steht bei KI-Rezepten als „unbekannt“ in den Nährwerten.

## V69 · KI-Import für Fotos und Handschrift (mit V70 veröffentlicht)

- Rückfallstand ist V68, Zweig `sicherung-v68-20261231`. Der KI-Dienst nimmt nur Anfragen von der in `ERLAUBTE_HERKUNFT` eingetragenen Adresse an.
- `ki.js` und `ki.css` enthalten den KI-Import. In `app.js` stehen nur die Anschlüsse. Ohne den Schalter „Rezepte mit KI auslesen“ gibt es keine Verbindung zum KI-Dienst und „Neues Rezept“ sieht aus wie bisher.
- An der Adresse `rezepte-test.…` arbeitet die App mit einer Kopie (`/rezepte-test.json`, `/rezepte-test/`). Schreiben und Löschen außerhalb davon ist gesperrt.
- „Neues Rezept“ behält Getipptes, wenn der Abgleich im Hintergrund neu zeichnet.
- Prüfen: `node tests/import.cjs` und `node tests/ki.cjs` (Playwright für Node nötig, Dropbox und KI-Dienst sind nachgestellt).
