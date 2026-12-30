# MELZER F-Gase Navigator

Statische PWA zur technischen Vorprüfung von Dichtheitskontrollen, Service und Neuanlagen anhand der Verordnung (EU) 2024/573. Die Oberfläche bleibt ohne Build-Schritt betreibbar.

## Lokal starten

Node.js 18 oder neuer wird für den lokalen Server, Tests und den Rechtsmonitor benötigt:

```powershell
node serve.mjs
```

Dann `http://localhost:8080` öffnen. Das Serverskript nutzt Node.js-Bordmittel und bindet sich ausschließlich an localhost.

## Direkt als HTML-Datei öffnen

`index.html` funktioniert auch per Doppelklick, solange die Ordner `js`, `css` und `assets` daneben liegen (`assets/logo.png` ist direkt im Repository eingecheckt). Für eine einzelne, frei verschiebbare Datei `MELZER f-gas-navigator-standalone.html` öffnen. Diese Fassung wird mit `npm run build:standalone` aus den aktuellen Projektdateien erzeugt. Installations- und Offline-Funktionen der PWA stehen bei GitHub Pages oder über einen lokalen HTTP-Server bereit.

## Tests

```powershell
npm ci
npm test
```

Die Testmatrix deckt Schwellenwechsel in Artikel 5, Ausnahmen für hermetische Anlagen, Service-Stichtage aus Artikel 13, die komplette Anhang-IV-Regelermittlung für Neuanlagen, Chiller-Ausnahmen, die Erkennung neuer Rechtsfundstellen, das Cache-Verhalten des Service Workers sowie Struktur- und Synchronitätsprüfungen (Version, Rechtsregister, Standalone-Datei) ab. Die DOM-Regressionstests mit jsdom prüfen Druckvalidierung und Jahreswechsel sowohl in der PWA-Oberfläche als auch in der Standalone-Datei. jsdom ist nur eine Testabhängigkeit; die ausgelieferte App bleibt ohne Laufzeit-Abhängigkeiten.

## Version und Rechtsregister pflegen

Es gibt je eine Quelle der Wahrheit:

- **App-Version:** `version` in `package.json`.
- **Logikstand und Rechtsquellen:** `data/legal-sources.json` (`legalBasis.reviewedAt`, `references`, `exceptions`).

Nach Änderungen daran läuft

```powershell
npm run sync
npm run build:standalone
```

`npm run sync` schreibt Version und Logikstand in `index.html` (auch als `?v=…` an Skripte und Styles), die Version in `js/rules.js` und `service-worker.js` und erzeugt `js/legal-data.js` (die App liest die Rechtsquellen daraus, damit sie auch beim Öffnen per Doppelklick funktionieren). `npm test` schlägt fehl, wenn eines davon oder die Standalone-Datei veraltet ist.

## Formatierung

Der Code ist mit Prettier formatiert (`.prettierrc.json`); die Laufzeit bleibt ohne Build-Schritt.

```powershell
npm run format        # formatieren
npm run format:check  # prüfen (läuft auch in CI)
```

## Bedienung

- **Link kopieren** teilt die aktuelle Prüfung samt allen Eingaben (z. B. `#leak?rf=R404A&charge=12&det=no&herm=0&res=0`). Auch Standardwerte und das Jahr stehen im Link, damit er später dasselbe Ergebnis zeigt. Fehlende Werte werden auf den Standard gesetzt; ohne Link startet jede Sitzung frisch.
- **Ergebnis als PDF** erzeugt ein Protokoll mit Logo, Datum, App-Version, Logikstand, allen Eingaben, aufgeklappten Rechtsgrundlagen und dem Haftungshinweis. Ungültige Eingaben blockieren den PDF-Button; beim direkten Browserdruck steht dann ausdrücklich „Keine Bewertung möglich“ statt des früheren Ergebnisses.
- **Zurücksetzen** setzt nur die aktive Prüfung zurück; das Standardjahr wird zum Zeitpunkt des Zurücksetzens ermittelt. Links mit explizitem Jahr behalten dieses Jahr.
- Fehlermeldungen erscheinen erst beim Verlassen eines Feldes; während der Eingabe bleibt das letzte gültige Ergebnis stehen.

## Automatische Rechtsquellen-Prüfung

`.github/workflows/legal-monitor.yml` fragt CELLAR, das Metadaten-System des Amts für Veröffentlichungen der EU, wöchentlich montags um 06:17 UTC ab. Über **Actions → Monitor EUR-Lex F-Gas changes → Run workflow** kann die Abfrage manuell gestartet werden.

Die Quellenprüfung verfolgt die Verordnung (EU) 2024/573 und die dokumentierten Ausnahmeakte. Neue Änderungs-, Berichtigungs- oder Durchführungsakte werden als Prüfhinweis in `data/legal-monitor.json` festgehalten. Der Prüfstatus wird nicht mehr in der App angezeigt; Verordnung und Logikstand stehen in der Kopfzeile.

Die Quellenprüfung ändert Grenzwerte absichtlich nicht automatisch. Gemeldet wird jeder verknüpfte Akt, für den in `reviewedDocuments` in `data/legal-monitor.json` keine Entscheidung steht, unabhängig von seinem Datum. Nach fachlicher Prüfung werden Regelcode und Rechtsquellen aktualisiert und der Akt dort mit `celex`, `relevant` und kurzer Begründung (`reason`) eingetragen. Neue Ausnahmeakte gehören zusätzlich in `trackedDocuments`. `data/legal-sources.json` ist das zentrale Register für Rechtsgrundlagen, Ausnahmeakte und Wartungsstand.

### Gezielte Rechtsprüfung 19.12.2026

Der Beschluss (EU) 2026/2702 ist als Ausfuhr-Einzelfallgenehmigung nach Art. 22 Abs. 4 im Rechtsregister dokumentiert, nicht als berechnungsrelevante Ausnahme vom Inverkehrbringen. Die fachliche Prüfung umfasste den amtlichen englischen Volltext einschließlich Anhang (rechtsverbindlich ist nur die französische Fassung) sowie Anhang IV Nr. 9a. Daraus folgt keine neue GWP-Grenze. Zusätzlich wird die eigenständig geltende Mono-Split-Grenze nach Nr. 9a nicht mehr von der allgemeinen Sicherheitsausnahme abgeschwächt. Der Logikstand kennzeichnet diese gezielte Aktualisierung und keine vollständige Neubewertung aller Rechtsakte.

### Gezielte Rechtsprüfung 22.12.2026 (Version 1.2.2)

Grundlage ist der Abgleich mit den amtlichen deutschen Texten (siehe `docs/REVIEW-2026-12-22.md`). Eine Bestätigung durch eine fachkundige Person steht aus. Es handelt sich weiterhin nicht um eine vollständige Neubewertung.

- Die Ausnahme für Druckluft-Kältetrockner (VO (EU) 2026/1975) gilt auch für in sich geschlossene Klimageräte bis 50 kW.
- Weitere acht Ausnahmeverordnungen erscheinen als Hinweis, sobald Technik, Leistung und Jahr passen. Sie ändern das Ergebnis nicht. Die Fälle stehen als `cases` in `data/legal-sources.json` (`above` exklusiv, `upTo` inklusiv, in kW).
- Bei Split-Anlagen wird die Bauart abgefragt. Ohne Angabe gilt ein Anhang-I-Kältemittel mit GWP ≥750 als „gesondert prüfen“ (Anhang IV Nr. 9a).

## Aktualisierung der App

Der Service Worker liefert Oberfläche und Regeln immer aus dem Cache **einer** Version. Eine neue Version wird im Hintergrund geladen und erst mit „Jetzt aktualisieren“ aktiv. Die Kopfzeile zeigt die Version der geladenen Regeln; passen Dateien nicht zusammen, erscheint eine Warnung.

## GitHub Pages

Der Workflow unter `.github/workflows/pages.yml` führt Tests und Formatprüfung aus und veröffentlicht danach nach Push auf `main` genau die App-Dateien (`npm run build:site` → `_site/`, ohne `.github`, `tests`, `scripts`). Der Rechtsmonitor (`legal-monitor.yml`) hat bewusst nur `contents: write` und deployt nicht. Pages muss in den Repository-Einstellungen unter **Settings → Pages → Build and deployment** GitHub Actions als Quelle verwenden.

Alle App-Ressourcen verwenden relative URLs, damit der Projektpfad von GitHub Pages funktioniert.

## Projektdateien

- `index.html` – semantische Oberfläche und App-Shell
- `MELZER f-gas-navigator-standalone.html` – direkt öffnende Einzeldatei
- `css/` – Haupt- und PWA-Styles
- `js/app.js` – Oberfläche, Eingaben und Ergebnisdarstellung
- `js/rules.js` – testbare Berechnungs- und Ausnahmeregeln (inkl. Anhang-IV-Regelermittlung), auch beim direkten Öffnen der HTML-Datei ladbar
- `js/legal-data.js` – generiert aus `data/legal-sources.json` (nicht von Hand ändern)
- `js/pwa.js` und `js/theme-init.js` – Installations-, Offline- und Theme-Verhalten
- `data/` – Rechtsquellen und veröffentlichter Prüfstatus
- `assets/logo.png`, `icons/` – Marken- und Installationsgrafiken
- `tests/` – Node-Testmatrix inkl. DOM-Regressionstests (jsdom, nur Entwicklung)
- `scripts/sync.mjs` – hält Version, Logikstand und generierte Dateien synchron
- `scripts/build-standalone.mjs`, `scripts/build-site.mjs` – Einzeldatei bzw. Pages-Artefakt
- `scripts/check-legal-updates.mjs` – EUR-Lex CELLAR-Abfrage und Aktualisierung des Prüfstatus
- `.github/workflows/` – GitHub-Pages-Deployment und Rechtsmonitor

## Hinweis

Die App kennzeichnet ihre Ergebnisse als technische Vorprüfung. Sie ersetzt keine projektbezogene Prüfung der geltenden Vorschriften, Sicherheitsnormen oder Herstellerfreigaben.

### Gezielte Rechtsprüfung 30.12.2026 (Version 1.2.4)

Dichtheitskontrolle und Leckage-Erkennung nach Art. 5/6: Für bekannte Gemische werden die gewichteten CO₂-Äquivalente ausschließlich der Anhang-I-Stoffe sowie die Masse der Anhang-II-Gruppe-1-Stoffe getrennt berechnet. Grundlage: [UBA FAQ 2.1](https://www.umweltbundesamt.de/themen/klima-energie/fluorierte-treibhausgase-fckw/rechtliche-regelungen/haeufig-gestellte-fragen-zur-f-gas-verordnung/abschnitt-2-dichtheitskontrollen), [UBA GWP-/Zusammensetzungstabelle, Dezember 2026](https://www.umweltbundesamt.de/system/files/document/2026-12_Treibhauspotentiale_GWP_AR4_AR5_AR6_VO2024-573_Homepage_deutsch.pdf) und Anhang I der Verordnung. Für Gemische wird das strengere der tatsächlich erforderlichen Intervalle verwendet; die hermetische Ausnahme wird für beide anwendbaren Gruppen geprüft. Die Wohngebäude-Ausnahme berücksichtigt die gesamte fluorierte Masse. Ein Leckage-Erkennungssystem ist bei Erreichen einer der hohen Schwellen erforderlich. Unbekannte Zusammensetzungen (einschließlich alter benutzerdefinierter HFKW-haltiger Links) erhalten keine Freistellung. Nur bei bestätigter 100-%-Gruppenzuordnung kann weiterhin ein benutzerdefiniertes Kältemittel bewertet werden. Gesamt-GWP, Art. 13 und Anhang IV bleiben unverändert. Keine vollständige Neubeurteilung aller Rechtsakte.
