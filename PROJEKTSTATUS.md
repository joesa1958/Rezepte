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
