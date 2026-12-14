# MELZER F-Gase Navigator

Statische PWA zur technischen Vorprüfung von Dichtheitskontrollen, Service und Neuanlagen anhand der Verordnung (EU) 2024/573. Die Oberfläche bleibt ohne Build-Schritt betreibbar.

## Lokal starten

Node.js 18 oder neuer wird für den lokalen Server, Tests und den Rechtsmonitor benötigt:

```powershell
node serve.mjs
```

Dann `http://localhost:8080` öffnen. Das Serverskript nutzt Node.js-Bordmittel und bindet sich ausschließlich an localhost.

## Direkt als HTML-Datei öffnen

`index.html` funktioniert auch per Doppelklick, solange die Ordner `js`, `css` und `assets` daneben liegen. Für eine einzelne, frei verschiebbare Datei `MELZER f-gas-navigator-standalone.html` öffnen. Diese Fassung wird mit `npm run build:standalone` aus den aktuellen Projektdateien erzeugt. Installations- und Offline-Funktionen der PWA stehen bei GitHub Pages oder über einen lokalen HTTP-Server bereit.

## Tests

```powershell
npm test
```

Die Testmatrix deckt Schwellenwechsel in Artikel 5, Ausnahmen für hermetische Anlagen, Service-Stichtage aus Artikel 13, Chiller-Ausnahmen und die Erkennung neuer Rechtsfundstellen ab.

## Automatische Rechtsquellen-Prüfung

`.github/workflows/legal-monitor.yml` fragt CELLAR, das Metadaten-System des Amts für Veröffentlichungen der EU, wöchentlich montags um 06:17 UTC ab. Über **Actions → Monitor EUR-Lex F-Gas changes → Run workflow** kann die Abfrage manuell gestartet werden.

Die Quellenprüfung verfolgt die Verordnung (EU) 2024/573 und die dokumentierten Ausnahmeakte. Neue Änderungs-, Berichtigungs- oder Durchführungsakte werden als Prüfhinweis in `data/legal-monitor.json` festgehalten. Der Prüfstatus wird nicht mehr in der App angezeigt; Verordnung und Logikstand stehen in der Kopfzeile.

Die Quellenprüfung ändert Grenzwerte absichtlich nicht automatisch. Nach fachlicher Prüfung werden Regelcode und Rechtsquellen aktualisiert und die geprüfte CELEX-Nummer in `reviewedDocuments` in `data/legal-monitor.json` aufgenommen. `data/legal-sources.json` ist das zentrale Register für Rechtsgrundlagen, Ausnahmeakte und Wartungsstand.

## GitHub Pages

Der Workflow unter `.github/workflows/pages.yml` veröffentlicht den Repository-Inhalt nach Push auf `main`. Pages muss in den Repository-Einstellungen unter **Settings → Pages → Build and deployment** GitHub Actions als Quelle verwenden.

Alle App-Ressourcen verwenden relative URLs, damit der Projektpfad von GitHub Pages funktioniert.

## Projektdateien

- `index.html` – semantische Oberfläche und App-Shell
- `MELZER f-gas-navigator-standalone.html` – direkt öffnende Einzeldatei
- `css/` – Haupt- und PWA-Styles
- `js/app.js` – Oberfläche, Eingaben und Ergebnisdarstellung
- `js/rules.js` – testbare Berechnungs- und Ausnahmeregeln, auch beim direkten Öffnen der HTML-Datei ladbar
- `js/pwa.js` und `js/theme-init.js` – Installations-, Offline- und Theme-Verhalten
- `data/` – Rechtsquellen und veröffentlichter Prüfstatus
- `assets/logo.png.b64`, `icons/` – Marken- und Installationsgrafiken; GitHub Actions stellt die PNG-Datei vor der Pages-Veröffentlichung wieder her
- `tests/` – Node-Testmatrix ohne zusätzliche Pakete
- `scripts/check-legal-updates.mjs` – EUR-Lex CELLAR-Abfrage und Aktualisierung des Prüfstatus
- `.github/workflows/` – GitHub-Pages-Deployment und Rechtsmonitor

## Hinweis

Die App kennzeichnet ihre Ergebnisse als technische Vorprüfung. Sie ersetzt keine projektbezogene Prüfung der geltenden Vorschriften, Sicherheitsnormen oder Herstellerfreigaben.
