# Rezepte

Unsere Rezepte fürs iPhone – gebaut nach dem Vorbild der Reisen-App [Unterwegs](https://github.com/joesa1958/Urlaubspackliste).

- Startseite mit Suche (Name oder Zutat), „Zuletzt gekocht“ und den Kategorien als Kacheln
- Rezept mit Foto, Personen umrechnen, Zutaten, Zubereitung, Notizen und Quelle
- **Jetzt kochen:** Zutaten und Zubereitungsschritte in der Walze abhaken wie die Packliste; der Bildschirm bleibt dabei an
- Rezepte anlegen und bearbeiten direkt in der App (Zutaten eine pro Zeile, Schritte durch Leerzeile getrennt)
- Kategorien umbenennen, umfärben, sortieren, anlegen und (leer) löschen

## Wo liegt was?

| Was | Wo |
|---|---|
| Programm | dieses Repo – öffentlich, **enthält keine persönlichen Daten** |
| Webseite | https://joesa1958.github.io/Rezepte/ (GitHub Pages, Branch `main`, Ordner `/`) |
| Rezepte | Dropbox: `Apps/Wohnmobil-Checkliste/rezepte.json` |
| Fotos | Dropbox: `Apps/Wohnmobil-Checkliste/rezepte/<Rezept-ID>/` |
| Dropbox-Zugang | App **Wohnmobil-Checkliste** (gemeinsam mit den Reise-Apps); Redirect URI `https://joesa1958.github.io/Rezepte/` |
| Fortschritt beim Kochen | nur lokal auf dem jeweiligen iPhone |

Ohne Dropbox-Verbindung zeigt die Seite nur „Verbindung zur Dropbox herstellen“.

## Einrichten auf dem iPhone

1. In Safari https://joesa1958.github.io/Rezepte/ öffnen, Teilen → **Zum Home-Bildschirm**.
2. Über das neue Symbol öffnen, **Verbindung zur Dropbox herstellen**, mit dem gemeinsamen Konto anmelden, Code einfügen.

## Datenformat (für Claude)

`rezepte.json`: `{ "v": 1, "cats": [{ "id", "name", "color", "icon" }], "recipes": { "<id>": { "id", "name", "cat", "serves", "photo", "pdf", "ingredients": ["300 g Rindfleisch", "Für die Soße:", …], "steps": ["…", "…"], "notes", "source", "created", "updated", "cooked" } } }`

- `color`: grau, gruen, petrol, blau, violett, rosa, rot, orange, gelb
- Zutaten: eine pro Eintrag, Menge vorne; ein Eintrag mit Doppelpunkt am Ende ist eine Zwischenüberschrift
- `photo`: Pfad im App-Ordner, z. B. `/rezepte/<id>/foto-xyz.jpg`
- `kind`: "notiz" = Notiz oder Liste ohne Rezeptstruktur (Text steht in `notes`)
- `pdf`: Original-PDF eines importierten Rezepts, z. B. `/rezepte/<id>/Name.pdf`
- `icon` (Kategorie): Name eines Symbols aus `KAT_SYMBOLE` in app.js; fehlt es, gilt das Standard-Symbol
- Import (Neues Rezept › PDF oder Text): `parseRecipeText` und `readPdf` in app.js; pdf.js liegt in `lib/`
- Ab V69, alles freiwillig und bei älteren Rezepten nicht vorhanden:
  - `originals`: Originalfotos aus dem KI-Import, z. B. `/rezepte/<id>/original-1.jpg`
  - `ki`: Protokoll der KI-Prüfung, `{am, liste:[{t,h,vor}], vorher}`. `vorher` enthält nur die geänderten Felder im Stand vor der Prüfung
  - `nwBasis`: Gewicht und Werte je 100 g zu jeder Zutatenzeile, `{zeilen:[{t,g,a,w}], verlust, original?, ohne?, salz?, salzOffen?}`. `salz`: übliche Salzmenge in Gramm für das ganze Rezept, wenn keine dasteht. Damit rechnet die App die Nährwerte bei späteren Änderungen ohne KI nach (`nachziehen` in `ki.js`). `ki.liste[].g`: von Hand geändert
  - `nutrition.g100` und `nutrition.port` zusätzlich mit `z` (Zucker), `s` (Salz), `w` (Wasser). `nutrition.src.g100/port`: Herkunft je Wert, `o` Original, `b` berechnet, `s` geschätzt, `h` von Hand
  - `nutrition.sg: 1`: Salz ist nur geschätzt, weil im Rezept keine genaue Menge steht. Anzeige „~ 1,5 g“. Gespeichert wird immer die reine Zahl, damit GutEssen `nutrition.port` weiter lesen kann
  - `times.ohneSumme`: Zeiten nicht zusammenzählen. `times.orig`: Wortlaut der Vorlage je Zeit
- Ab V80, Rezeptvarianten (`varianten.js`), freiwillig. Rezepte ohne Varianten bleiben unverändert:
  - `varianten`: `[{id:'a', name, ingredients, steps?, times?, nutrition?, nutritionBasis?, nwBasis?}]`. `ingredients` enthält nur die eigenen Zutaten, die gemeinsamen stehen einmal in `recipe.ingredients`. `steps`/`times` nur, wenn sie abweichen, dann vollständig. Jede Variante gilt zusammen mit den gemeinsamen Zutaten für die ganze Menge `serves`.
  - Mit Varianten sind `nutrition`, `nutritionBasis` und `nwBasis` am Rezept selbst `null`, die Werte stehen je Variante. `vorVarianten` hebt den Stand davor auf.
  - Abgeleitete Einträge `<id>~<vid>` mit `varVon` und `varF`: beim Hochladen erzeugt, damit GutEssen jede Variante als fertiges Rezept lesen kann („Name – Var. A – …“). GutKochen entfernt sie beim Laden. Nie von Hand ändern. Nährwerte stehen dort nur, wenn sie genau zu Zutaten und Menge passen.
  - Einkaufsliste: schreibt `/einkauf-eingang/gutkochen-<id>.txt`, GutEinkaufen holt die Zeilen dort ab.
- KI-Import: `ki.js`. Zugangscode und Schalter liegen nur auf dem Gerät (`rezepte.kiCode`, `rezepte.kiAn`), nie in `rezepte.json` und nie im Export.
- Nur zurückschreiben, wenn die Datei seit dem Lesen unverändert ist.

## Sicherung

Dropbox hebt frühere Versionen von `rezepte.json` auf. In der App: Einstellungen → Exportieren.

Neue Version: `APP_VERSION` in `app.js`, `version.json` und die `?v=`-Angaben in `index.html` erhöhen.

## Garschritte (seit Version 6)

Ab V68 hebt die App nur Backofenangaben (auch Holz- und Steinbackofen), Zeitangaben einschließlich Gehzeiten sowie Thermomix-Einstellungen hervor. Beim Kochen auf dem Herd bleibt die Dauer als Zeithinweis sichtbar. Der ursprüngliche Schritttext bleibt erhalten. Der Vorheizhinweis richtet sich nach dem ersten Ofenschritt mit Temperatur. Einen eigenen Timer gibt es bewusst nicht.


## Dokumente (seit Version 9)

`pdf` kann an jedem Rezept und jeder Notiz hängen (beliebig viele Seiten). „PDF nur ablegen, ohne Auslesen“ legt eine Notiz mit dem PDF an; im Bearbeiten lässt sich ein PDF anhängen, ersetzen oder entfernen.
