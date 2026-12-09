# Jörmuntösk – Vereinsportal

Web-Tools der Sippe Jörmuntösk (Küttigen, Schweiz): Mitgliederbereich, Schichtplanung, Spiele und das öffentliche Handwerker-Wiki.
Reines HTML/JavaScript (ES-Module) mit Firebase Firestore, als PWA über GitHub Pages ausgeliefert. Es gibt keinen Build-Schritt.

## Struktur

| Pfad | Inhalt |
|---|---|
| `index.html` | Schichtplanung |
| `uebersicht.html` | Portal-Startseite (Kacheln, Reihenfolge im Admin einstellbar) |
| `mitglieder*.html`, `mitgliedskarte.html` | Mitgliederbereich, Mitgliederkarte |
| `admin.html` | Verwaltung (Vorstand): Mitglieder, Kacheln, Export |
| `checkin.html`, `markttagebuch.html`, `ideenboard.html` | Vereins-Tools |
| `spiele.html`, `spiel-*.html` | Minispiele |
| `common.js` | Gemeinsame Logik (Firebase, Rollen, Sippenjahr, Jahrtierzeichen) |
| `scripts/linkcheck.mjs` | Linkcheck (läuft bei jedem Push über `.github/workflows/linkcheck.yml`) |
| `manifest.json`, `sw.js`, `icons/` | PWA (Service Worker: Network-first, Cache-Fallback) |
| `wiki/` | Handwerker-Wiki (siehe unten) |

## Handwerker-Wiki (`wiki/`)

Eigenständige Seiten ohne Login. Jede Seite bindet die gemeinsamen Teile ein:

- `wiki.css`: Leiste, Glossar-Popup, Hell-Modus
- `wiki.js`: Sprach- und Theme-Weitergabe (URL-Hash `#<ziel>-(de|en)(-hell)`), Glossar-Hinweise, Portal-Link, PDF-Kopf
- `wiki-logo.jpg`: Logo der Leiste
- `wiki-pdf.js`: PDF-Baukasten (Kopf, Tabellen, SVG-Einbettung) für die PDF-Exporte von Lagerplaner, Holzarten, Schiffe und Fundorte
- `wiki.js` ersetzt ausserhalb von claude.ai die Download-Schnittstelle (`claude.use("downloads")`), über die alle PDF-/SVG-/PNG-Exporte der Werkzeuge speichern.
- Bei Änderungen an `wiki.js`/`wiki.css` die Versionsnummer (`?v=…`) in allen Seiten und `CACHE_NAME` in `sw.js` erhöhen.

Pro Seite wird nur die Leiste (`<nav id="wikibar" data-tool="…">`) im Block `<!--WIKI-START-->…<!--WIKI-END-->` gesetzt. `data-gl="off"` schaltet die Glossar-Hinweise ab (Glossar, Rückmeldung).

Eingebettete Daten, die nach Inhaltsänderungen von Hand nachgeführt werden müssen:
Suchindex in `wiki/index.html` und Graph in `wiki/netz.html` («Alles verbunden»).
Das Wiki ist bewusst öffentlich zugänglich (kein Login, von Suchmaschinen indexierbar) und darf deshalb keine Mitgliederdaten enthalten.

## Betrieb

- Qualität: `node scripts/linkcheck.mjs` prüft lokale Links und JS-Syntax; dasselbe läuft als GitHub Action.
- Deployment: GitHub Pages, Branch `main`, Wurzelverzeichnis.
- Nach Änderungen an gecachten Dateien in `sw.js` `CACHE_NAME` erhöhen (aktuell `v19`); Browser einmal hart neu laden.
- Firestore-Sicherheitsregeln regelmässig prüfen: Das Wiki ist öffentlich, der Mitgliederbereich nicht.
