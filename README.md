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
| `spiel-siedlung.html` | «Siedlung»: Aufbauspiel mit three.js (Strassen, Träger, Warenketten, Archipel mit Werft, Hafen und Schiffen); Speicherstand nur lokal (`siedlung-save-v2`) |
| `common.js` | Gemeinsame Logik (Firebase, Rollen, Sippenjahr, Jahrtierzeichen) |
| `scripts/linkcheck.mjs` | Prüft lokale Links, Service-Worker-Dateien und dass keine externen Bibliotheken/Schriften geladen werden |
| `scripts/wiki-data-check.mjs` | Prüft, ob Suchindex und Netz-Graph des Wikis zu den Daten der Seiten passen |
| `tests/e2e.mjs` | Browser-Test des Wikis (Playwright): Seiten, Sprache/Theme, Popups, alle PDF-Exporte, ohne Internet |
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

Eingebettete Daten, die nach Inhaltsänderungen von Hand nachgeführt werden müssen: Suchindex in `wiki/index.html` (`SIDX`) und Graph in `wiki/netz.html` («Alles verbunden»). `scripts/wiki-data-check.mjs` meldet fehlende oder veraltete Einträge, sobald Fundorte, Schiffe, Hölzer, Stile, Fahrten, Zeitstrahl oder Werkzeuge ergänzt werden.
Das Wiki ist bewusst öffentlich zugänglich (kein Login, von Suchmaschinen indexierbar) und darf deshalb keine Mitgliederdaten enthalten.

## Betrieb

- Qualität: `node scripts/linkcheck.mjs`, `node scripts/wiki-data-check.mjs` und `tests/e2e.mjs` laufen bei jedem Push als GitHub Action (`.github/workflows/pruefung.yml`). Den Browser-Test lokal: `npm i --no-save playwright && npx playwright install chromium && node tests/e2e.mjs`.
- Offline: Das Wiki braucht kein Internet. Schriften (`wiki/fonts/`) und PDF-/3D-Bibliotheken (`wiki/vendor/`) liegen im Repo, der Service Worker cacht sie vorab. Seiten werden beim ersten Besuch gecacht.
- Deployment: GitHub Pages, Branch `main`, Wurzelverzeichnis.
- Nach Änderungen an gecachten Dateien in `sw.js` `CACHE_NAME` erhöhen (aktuell `v19`); Browser einmal hart neu laden.
- Wiki-Rückmeldungen (`wiki/rueckmeldung.html`) werden in der Sammlung `wiki_rueckmeldungen` gespeichert und erscheinen im Adminbereich im Tab «Wiki-Rückmeldungen». Dafür müssen die Firestore-Regeln für diese Sammlung `create` mit Feldprüfung erlauben. Die App nutzt kein Firebase Auth (Anmeldung nur im Browser über die Mitgliederliste), deshalb kann Firestore Admins nicht unterscheiden: `read/update/delete` laufen wie bei den übrigen Sammlungen. Ohne die Regel erscheint der E-Mail-Ausweg.
- Hilfe und Rundgang: `wiki/wiki-tour.js` (wird über den Knopf «Hilfe» nachgeladen).
- Firestore-Sicherheitsregeln regelmässig prüfen: Das Wiki ist öffentlich, der Mitgliederbereich nicht.
