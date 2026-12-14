# Code-, UI- und UX-Review – MELZER F-Gase Navigator

Stand: 14.12.2026 · geprüfter Commit: `a5c7662` (App 1.1.5, Logikstand 08.12.2026)

**Methode:** Alle Quelldateien gelesen (`index.html`, `js/*`, `css/*`, `service-worker.js`, `serve.mjs`, `scripts/*`, Workflows, Tests). Dazu `npm test` ausgeführt (17/17 grün), Standalone-Build neu erzeugt und verglichen, und die App lokal in Chromium (Desktop 1366 px, Mobil 390 px, Druckansicht) mit Playwright gesteuert. Alle Befunde mit dem Vermerk **[verifiziert]** wurden im Browser oder per Skript reproduziert.

> Hinweis: Fachlich-rechtliche Anmerkungen sind als **Prüfpunkte** formuliert. Sie ersetzen keine Prüfung des Verordnungstextes.

---

## 1. Gesamteindruck

| Bereich | Bewertung | Kurzfazit |
|---|---|---|
| Regel-Logik (`rules.js`) | gut | Sauber vom UI getrennt, reine Funktionen, gut getestet. |
| UI-Code (`app.js`) | ausreichend | Funktioniert, aber sehr dicht, String-HTML, Regeln teils doppelt im UI. |
| PWA / Service Worker | mangelhaft | Zwei echte Bugs: ungewollter Reload beim Erstbesuch, 404 kann den Offline-Cache überschreiben. |
| Visuelles Design | gut | Ruhig, markengerecht, Dark Mode durchdacht, klare Ergebnis-Farben. |
| UX / Eingaben | ausreichend | Ungültige Zwischenschritte erzeugen Fehler, Dezimalwerte werden abgelehnt, PDF-Export ist für die Dokumentation unbrauchbar. |
| Barrierefreiheit | ausreichend | Gute Basis (Labels, Fokus-Ringe, `prefers-reduced-motion`), aber Live-Regionen und einige Labels fehlerhaft. |
| Build / CI | befriedigend | Ohne Abhängigkeiten, aber Logo fehlt lokal, Version an 5 Stellen gepflegt. |

**Die fünf wichtigsten Punkte:**

1. **Dezimalwerte werden als Fehler gemeldet:** z. B. eine Füllmenge von 2,35 kg oder eine Leistung von 12,05 kW (`step`-Attribut). **[verifiziert]**
2. **Der PDF-Export enthält weder Eingaben noch Datum, Logo oder Rechtsgrundlagen.** Er taugt nicht als Nachweis. **[verifiziert]**
3. **Beim ersten Besuch lädt die Seite ungefragt neu** (`controllerchange` → `location.reload()`). **[verifiziert]**
4. **Der Service Worker cacht jede Navigationsantwort als `index.html`**, auch eine 404-Seite. Danach ist die App offline kaputt.
5. **Lokal fehlt `assets/logo.png`.** Das Bild ist bei `node serve.mjs` defekt und das Vorab-Caching des Service Workers schlägt fehl. **[verifiziert]**

---

## 2. Code-Review

### 2.1 Kritisch / Bugs

**C1 – Zahlenfelder lehnen gängige Dezimalwerte ab** (`index.html`, `js/app.js:30`) **[verifiziert]**
`inputNumber()` verwirft alles, was `checkValidity()` nicht besteht. Wegen `step="0.1"` (Füllmenge, Leistung) bzw. `step="0.01"` (GWP) gilt dabei jede weitere Nachkommastelle als *stepMismatch*.
- Füllmenge `2.35` → „Bitte eine gültige Füllmenge ab 0 kg eingeben.“
- Nennleistung `12.05` → „Bitte eine Nennleistung größer als 0 kW eingeben.“

Die Meldung ist dabei sachlich falsch. **Fix:** `step="any"` setzen und Grenzen selbst prüfen, die Fehlermeldung nach `validity`-Grund unterscheiden.

**C2 – Ungewollter Seiten-Reload beim ersten Besuch** (`js/pwa.js:62`, `service-worker.js:27`) **[verifiziert: 2 `load`-Events beim Erstaufruf]**
Der Service Worker ruft beim Aktivieren `clients.claim()` auf. Dadurch feuert `controllerchange` auch bei der Erstinstallation, und `pwa.js` lädt die Seite dann bedingungslos neu. Eingaben, die der Nutzer in den ersten Sekunden macht, gehen verloren.
**Fix:**
```js
let refreshing = false;
navigator.serviceWorker.addEventListener('controllerchange', () => {
  if (refreshing || !hadController) return; refreshing = true; location.reload();
});
// hadController = !!navigator.serviceWorker.controller vor register()
```

**C3 – Service Worker kann eine Fehlerseite als App-Shell cachen** (`service-worker.js:41-44`)
Bei Navigationen wird jede Netzantwort ohne Prüfung von `response.ok` unter `./index.html` gespeichert. Ruft jemand eine nicht existierende URL innerhalb des Scopes auf (Tippfehler, alter Link), landet die 404-Seite von GitHub Pages im Cache. Offline erscheint danach nur noch diese Seite.
**Fix:** `if (response.ok && response.type === 'basic') cache.put(...)`. Zusätzlich nur cachen, wenn die URL `./` oder `./index.html` ist.

**C4 – `assets/logo.png` existiert nur in CI** (`assets/logo.png.b64`, `service-worker.js:11`, README) **[verifiziert: HTTP 404]**
Das Logo liegt nur base64-kodiert im Repo und wird erst im Workflow dekodiert. Folgen bei lokalem Start bzw. Doppelklick auf `index.html` (anders als im README beschrieben):
- Das Logo ist ein defektes Bild.
- `cache.addAll(APP_SHELL)` schlägt komplett fehl, weil `./assets/logo.png` fehlt. Unter `localhost` gibt es deshalb keinen Offline-Modus.

Zusätzlich endet die `.b64`-Datei mit CRLF. `base64 --decode` liefert lokal (GNU coreutils) `invalid input` und Exit-Code 1. In CI läuft es derzeit grün, ist aber fragil.
**Fix:** PNG direkt einchecken (`*.png binary` in `.gitattributes`). Die Standalone-Datei erzeugt den Base64-String beim Build selbst.

**C5 – Logo ist ~216 kB (1757×657 px) bei 66 px Anzeigehöhe**
Das bremst den Erstaufruf mobil spürbar und bläht die Standalone-Datei auf 360 kB auf. Eine SVG-Fassung oder ein PNG mit ca. 400×150 px (oder WebP) würde unter 15 kB liegen.

### 2.2 Wichtig

**C6 – Regel-Logik teilweise im UI dupliziert bzw. aus Anzeigetext geparst**
- `ruleNew()` (`app.js:135-165`) enthält die komplette Anhang-IV-Entscheidungslogik. Sie liegt im UI-Code, ist nicht testbar und ungetestet. `rules.js` enthält nur die Bewertung, nicht die Regelermittlung. **Empfehlung:** `ruleNew` als reine Funktion `getNewEquipmentRule({year, system, refType, acType, power, splitKind, cascade, monoSplit, below50, safety})` nach `rules.js` verschieben und mit einer Tabelle testen. Das ist der fachlich risikoreichste, ungetestete Teil.
- `assessNewRFOverview()` (`app.js:55-65`) leitet künftige Grenzwerte per Regex aus deutschem Anzeigetext ab (`/GWP\s*<\s*([0-9.]+)/`, `/kein F-Gas/`). Jede Umformulierung der Timeline ändert damit unbemerkt die Bewertung. **Fix:** Die Timeline-Einträge strukturiert ablegen: `{year, limit, noFgas, label}`.
- Die Ausnahme-Eignung für CARD ist zweimal implementiert: `isCardExceptionEligible` in `rules.js` (dort ungenutzt) und inline in `app.js:134` und `app.js:162`.
- Kältemittel-Kandidatenlisten existieren dreifach mit fast gleichem Inhalt: `relevantNewRefrigerants`, `relevantServiceRefrigerants` und `newCandidateIds`/`serviceCandidateIds`. Die beiden letzten sowie `renderCandidates`/`rfCandidate` sind **toter Code**.

**C7 – Ergebnis wird bei jedem Tastendruck komplett neu gerendert** (`app.js:196-198`)
`innerHTML` ersetzt die ganze Ergebnisbox. Das hat drei Folgen:
- Geöffnete `<details>` („Weitere Kältemittel vergleichen“, „Rechtsgrundlagen“) klappen bei jeder Eingabe zu. **[verifiziert]**
- Die Live-Region (`role="status"`) wird jedes Mal neu erzeugt. Screenreader kündigen neu eingefügte Live-Regionen meist gar nicht an.
- Beim Tippen von „2030“ erscheint bei „2“, „20“, „203“ jeweils kurz ein Fehler mit `role="alert"`. **[verifiziert]**

**Fix:** Den Open-Zustand der `<details>` merken und wiederherstellen, Container-Live-Region dauerhaft im DOM halten, nur den Text aktualisieren. Validierungsfehler erst bei `change`/`blur` zeigen, während der Eingabe das letzte gültige Ergebnis stehen lassen.

**C8 – App-Version an fünf Stellen gepflegt**
Die Version steht in `index.html` (Meta und Label), als Fallback in `pwa.js`, in `CACHE_NAME` im Service Worker und als „Logikstand“ fest im Header. Da Assets cache-first ausgeliefert werden, bleiben Nutzer bei vergessenem Hochzählen des `CACHE_NAME` dauerhaft auf altem JS. **Fix:** Version aus `package.json` per Build-Skript (das es für die Standalone-Datei ohnehin gibt) in alle Stellen schreiben und per Test abgleichen.

**C9 – `data/legal-sources.json` wird von der App nicht verwendet**
Die Datei wird zwar vom Service Worker gecacht, aber alle Links sind in `app.js` (`LEGAL_PDF`, `newRefs`, …) fest verdrahtet. Das „zentrale Register“ laut README ist damit nicht die Quelle der Wahrheit. Ändert sich ein Datum dort, ändert sich in der App nichts.

**C10 – Tests decken das UI-nahe Verhalten nicht ab**
- In `tests/rules.test.mjs` wird `src: 'fresh'` verwendet, die App nutzt aber `'virgin'`. Der Test ist nur zufällig grün, weil jeder unbekannte Wert als Frischware behandelt wird. **Fix:** Herkunft als Enum validieren, sonst Fehler.
- Keine Tests für `ruleNew`/Anhang IV (siehe C6), keine für `assessServiceRF` mit `none` bzw. natürlichen Kältemitteln.
- `structure.test.mjs` prüft nur, *ob* die Standalone-Datei Skripte enthält, nicht ob sie aktuell ist. Ein Vergleich mit einem frischen Build würde Drift verhindern. (Aktuell ist sie bis auf Zeilenenden synchron.)

### 2.3 Fachliche Prüfpunkte (Logik)

Bitte gegen den konsolidierten Text abgleichen. Die Punkte sind hier nicht entschieden.

- **P1** `assessServiceRF`: Im Zweig Klima/WP wird `group === 'annex1'` geprüft, im Zweig Kälte/Chiller nicht. Bei Anhang-II-Gasen ist das wegen des niedrigen GWP praktisch folgenlos, bei benutzerdefiniertem GWP aber nicht.
- **P2** Art. 13 Abs. 3: Ausnahmen über „−50 °C“ hinaus (z. B. militärische Ausrüstung) und eine eventuelle Füllmengen-Schwelle bilden die App nicht ab. Bitte prüfen, ob das gewollt ist, und das im UI benennen.
- **P3** Leckage: „Hermetische Anlage in Wohngebäude“ wirkt nur zusammen mit „Hermetisch“. Ist „hermetisch“ nicht angehakt, bleibt die Checkbox ohne Wirkung und ohne Hinweis (siehe auch U6).
- **P4** Neuanlage: Ein `multipack` unter 40 kW fällt auf „allgemeine Kälteregel“ zurück. Das sollte im Ergebnis ausdrücklich erklärt werden (das Feld „Anwendungsfall“ zeigt es, aber leicht übersehbar).

### 2.4 Code-Qualität / Wartbarkeit

- **Lesbarkeit:** `app.js` und `index.html` enthalten Zeilen mit bis zu 3.000 Zeichen (Header, `ruleNew`, `sources`, `calcNew`). Das erschwert Reviews und Diffs erheblich. Formatierung mit Prettier o. ä., ohne Build-Schritt für die Laufzeit, wird empfohlen.
- **HTML per String-Template:** Werte werden ohne Escaping in `innerHTML` eingesetzt. Derzeit stammen sie aus Konstanten oder Zahlen, das Risiko ist also gering. Sobald Kältemittel aus JSON oder Nutzereingaben kommen (z. B. ein eigener Name für „Benutzerdefiniert“), entsteht eine XSS-Lücke. Ein kleines `esc()`-Helper jetzt einführen.
- **Globale Zustände:** `window.__toastTimer`, `window.MELZER_PWA_VERSION`. Unkritisch, aber besser modul-lokal halten.
- **Inline-Styles** in `index.html` (`style="margin-top:8px"`, `style="font-weight:400;color:var(--muted)"`) gehören ins CSS.
- **Doppelte Default-Werte:** `R449A`/`open` werden in `app.js:36` und `app.js:191` gesetzt. Besser als `selected` im HTML oder einmalig als Konstante.
- **CSS:** `css/styles.css` ist in wenigen Riesenzeilen minifiziert-handgeschrieben. Dark-Mode-Overrides für jede Komponente einzeln statt über Tokens. Viele harte Farben (`#cfd4dc`, `#d7dbe3`, `#e2e4e8`, `#4a4c52`, …) sollten als Variablen geführt werden, dann wird der Dark-Mode-Block deutlich kürzer.
- **`serve.mjs`:** solide (Path-Traversal-Schutz, nur `127.0.0.1`). Kleinigkeit: Ein Verzeichnis ohne abschließenden Slash liefert 404 statt Redirect.

### 2.5 CI / Deployment

- `pages.yml` → Job `monitor-check` fragt bei **jedem Push** live CELLAR ab, aber `deploy` hängt nicht davon ab. Das kostet Zeit, liefert ein flakiges Signal und bewirkt nichts. Entweder in `needs` aufnehmen oder entfernen (der wöchentliche Monitor deckt es ab).
- `sleep 10` vor `deploy-pages` ist ein Workaround. Lieber `actions/upload-pages-artifact@v4` / `deploy-pages@v4` in aktuellen Versionen nutzen und den Sleep entfernen.
- `path: .` veröffentlicht das ganze Repo inklusive `.github/`, `tests/`, `scripts/` und der 288-kB-`.b64`-Datei. Besser vor dem Upload einen `_site`-Ordner mit genau den App-Dateien zusammenstellen.
- `legal-monitor.yml` deployt Pages ebenfalls, aber mit anderer `concurrency`-Gruppe als `pages.yml`. Dadurch können zwei Deployments gleichzeitig laufen. Gemeinsame Gruppe `pages` verwenden.
- `legal-monitor.yml` vergibt `contents: write` + `pages: write` + `id-token: write` an einen einzigen Job, der auch externe Daten verarbeitet. Besser zwei Jobs: Monitor mit `contents: write`, Deploy mit `pages`/`id-token`.

---

## 3. UI-Review (visuell)

**Stärken**
- Ruhige, professionelle Gestaltung im MELZER-Blau. Klare Hierarchie aus Hero, Routenkarten, Eingabe- und Ergebnispanel.
- Gelungenes Ergebnis-Design: Status-Pill, große Kernaussage, Faktenkacheln, farbcodierte Box mit seitlichem Balken (grün/gelb/rot/blau).
- Der Dark Mode ist konsequent umgesetzt, inklusive invertiertem Logo, angepasster `theme-color` und Print-Fallback auf hell.
- Touch-Ziele mit 44 px, sichtbare Fokus-Ringe, `prefers-reduced-motion` wird respektiert.

**Befunde**

| # | Befund | Schwere |
|---|---|---|
| U1 | **Selects haben keinen Pfeil.** `appearance:none` ohne Ersatz-Chevron, „R449A“ oder „Stationäre Kälteanlage“ sehen aus wie Textfelder. **[verifiziert, Screenshot]** | hoch |
| U2 | **Sehr kleine Schrift:** 32 sichtbare Textelemente ≤ 11 px, mehrere mit 10 px (Fakten-Labels, Legende, `rf-note`, Quellen-Karten, Versionsbadge). Für Techniker auf der Baustelle am Handy zu klein. Mindestens 12 px, besser 13 px. **[verifiziert]** | mittel |
| U3 | Einheiten („kg“, „kW“) stehen als Fußnote *unter* dem Feld statt als Suffix im Feld oder im Label („Füllmenge (kg)“). | mittel |
| U4 | Checkboxen erben `min-height:44px` aus der globalen Regel `input{…}`, die gerenderte Höhe ist aber 0 px. Das Touch-Ziel ist nur über das umschließende Label groß, was funktioniert, aber versehentlich so entstanden ist. Regel auf `input:not([type=checkbox]):not([type=radio])` einschränken. | niedrig |
| U5 | Kopfzeile wiederholt die Marke dreifach: Logo „melzer Kälte \| Klima \| Lüftung“, Eyebrow „MELZER KÄLTE · KLIMA · LÜFTUNG“ und `alt`-Text. Die Eyebrow kann entfallen. | niedrig |
| U6 | Hero-Text „Schnell zur passenden F-Gase-Aussage / Wenige Eingaben, klare Kernaussage …“ ist generisch und kostet auf Mobil viel Höhe vor der eigentlichen Aufgabe. | niedrig |
| U7 | Segment „Nein / Ja“ wird unter 600 px auf eine Spalte umgebrochen. Zwei kurze Optionen passen problemlos nebeneinander und sparen Höhe. | niedrig |
| U8 | Der Statusbegriff ist uneinheitlich: „bedingt zulässig“, „bedingt prüfen“, „bedingt zu prüfen“, „gesondert prüfen“, „Sonderfall“, „Sonderregel“. Besser 3–4 feste Begriffe mit Legende. | mittel |
| U9 | Die Rechtsquellen-Karten sind beschriftet mit „Amtliches PDF · Seite 17/67 direkt öffnen“. `#page=` funktioniert aber nur in manchen PDF-Viewern (nicht in iOS Safari). Text neutraler formulieren. | niedrig |

---

## 4. UX-Review (Abläufe)

### 4.1 Hauptbefunde

**X1 – PDF-Export ist als Nachweis unbrauchbar** **[verifiziert, Druckvorschau]**
Die Druckansicht blendet Header, Hero und das gesamte Eingabepanel aus. Im PDF steht dann nur „GWP <750, Chiller >12 kW“. Es fehlen:
- alle Eingaben, z. B. bei der Leckageprüfung Kältemittel, Füllmenge und Leckage-Erkennungssystem (die Faktenkacheln zeigen dort nur „Bewertungsmenge“ und „Hermetisch“),
- Datum/Uhrzeit, App-Version und Logikstand,
- Logo/Firma,
- der Haftungshinweis „Technische Vorprüfung …“,
- die Rechtsgrundlagen und die Kältemittelübersicht, weil sie in geschlossenen `<details>` stecken. Die Regel `.more>summary{display:none}` greift nicht, weil `summary` kein direktes Kind von `.more` ist. Ins PDF kommen also die leeren Aufklapp-Zeilen.

**Empfehlung:** einen eigenen Druckkopf mit Logo, Titel, Datum, Version und Logikstand. Darunter eine kompakte Tabelle „Eingaben“, die das Ergebnis enthält. Vor `print()` alle `<details>` öffnen (`beforeprint`/`afterprint`) und den Haftungshinweis immer drucken. Für Kunden-/Behördenablage ist das der wichtigste Mehrwert der App.

**X2 – Validierung unterbricht das Tippen** (siehe C1, C7)
Fehlermeldungen erscheinen schon für Zwischenzustände. Bei Dezimalwerten ist die Meldung außerdem falsch. **Empfehlung:** Fehler inline am Feld (`aria-invalid`, `aria-describedby`) statt anstelle des Ergebnisses. Das letzte gültige Ergebnis gedimmt stehen lassen.

**X3 – Mobil ist das Ergebnis beim Bearbeiten nicht sichtbar** **[verifiziert]**
Unter 1024 px steht das Ergebnis unter allen Eingaben. Nach Tippen auf eine Route beginnt es bei ca. 730 px von 844 px Viewport. Wer Füllmenge oder Jahr ändert, sieht nicht, dass sich etwas tut. **Empfehlung:** eine kompakte, fixierte Ergebnisleiste unten („alle 12 Monate · Dichtheitsprüfung“ → Tipp scrollt zum Detail) oder das Ergebnis auf Mobil *über* den Eingaben anzeigen.

**X4 – Zustand geht bei jedem Neuladen verloren; keine Deep Links**
`resetSessionState()` setzt bei jedem Laden alles zurück und öffnet immer „Service“. Kombiniert mit C2 (Auto-Reload beim Erstbesuch) verliert der Nutzer Eingaben. Es gibt zudem keine Möglichkeit, eine Prüfung per Link zu teilen („schau dir das an“). **Empfehlung:** Route und Eingaben im URL-Hash bzw. in Query-Parametern (`#leak?rf=R404A&charge=12`). Der Neustart bleibt per „Zurücksetzen“-Button möglich, und Teilen wird einfach.

**X5 – Default-Jahr ist hart auf 2026 gesetzt**
Heute (Dez. 2026) passt das noch, ab 01.01.2027 starten Service- und Neuanlagen-Prüfungen im falschen Jahr. Das ist relevant, weil genau 2027 viele Stufen greifen. **Fix:** `new Date().getFullYear()` als Default, `min` = aktuelles Jahr − 1.

**X6 – Irrelevante bzw. wirkungslose Optionen**
- „Hermetische Anlage in Wohngebäude“ ist sichtbar und anklickbar, obwohl „Hermetisch“ nicht gesetzt ist. Die Checkbox sollte bis dahin deaktiviert oder ausgeblendet sein, mit Hinweis.
- Im Service-Pfad ist „Produktkühlung unter −50 °C“ auch bei Klima/WP sichtbar, obwohl dort wirkungslos.
- In der Leckageprüfung ist bei der Auswahl „Benutzerdefiniert“ die Gruppen-Auswahl (Anhang I/II/natürlich) zwar entscheidend, steht aber unbeschriftet unter dem GWP-Feld (siehe A2).

**X7 – Routenwahl**
- Die Reihenfolge der Karten ist Dichtheit → Service → Neuanlage, aktiv ist beim Start aber „Service“ (Mitte). Das ist ungewöhnlich: Entweder die erste Karte vorauswählen oder gar keine und die Workspaces erst nach Wahl zeigen.
- Nach Klick wird zum Workspace gescrollt. Die Routenkarten (die „Navigation“) verschwinden dann nach oben, ein Wechsel erfordert Zurückscrollen. Eine kompakte, sticky Segment-Navigation würde helfen.

**X8 – „Als PDF speichern“ sitzt im Hero, weit weg vom Ergebnis**
Die natürliche Position ist am Ergebnis („Ergebnis als PDF“). Mobil steht der Button sogar vor den Routenkarten.

**X9 – Kältemittelvergleich**
Die Begründung pro Kältemittel steht nur im `title`-Tooltip. Auf Touch-Geräten ist sie damit unsichtbar, für Tastatur- und Screenreader-Nutzer ebenfalls. Die Kandidaten sind außerdem nicht klickbar. Ein Tipp auf einen Kandidaten sollte ihn als „Kältemittel“ übernehmen, das wäre der naheliegende Flow.

**X10 – Installations-Hinweis iOS**
Text: „Teilen -> Zum Home-Bildschirm“. ASCII-Pfeil statt „→“ und keine Icons. Klein, aber für die Zielgruppe hilfreich zu verbessern.

### 4.2 Barrierefreiheit (WCAG 2.2)

| # | Befund | Kriterium |
|---|---|---|
| A1 | Live-Region wird bei jedem Render neu erzeugt (s. C7), deshalb werden Ergebnisänderungen nicht zuverlässig angesagt. `role="alert"` feuert beim Tippen. | 4.1.3 |
| A2 | `l-group`, `s-group`, `n-group` (Anhang I/II/natürlich) haben **kein Label**. **[verifiziert]** | 1.3.1 / 4.1.2 |
| A3 | Routen nutzen `aria-pressed` + `aria-controls`. Semantisch passt das Tab-Muster (`role="tablist"`/`tab`/`tabpanel`, `aria-selected`) oder eine Nav mit `aria-current`. | 4.1.2 |
| A4 | Ein Toast („Im Druckdialog …“) ohne `role="status"` wird nicht angesagt. | 4.1.3 |
| A5 | Fehler stehen im Ergebnisbereich statt am Feld, ohne `aria-invalid`/`aria-describedby`. | 3.3.1 |
| A6 | Die Radio-Gruppen sind `div role="radiogroup"` statt `fieldset`/`legend`. Das funktioniert, aber `fieldset` wäre nativ und robuster. | 1.3.1 |
| A7 | Die Kältemittel-Begründungen sind nur per `title` verfügbar (s. X9). | 1.3.1 / 2.1.1 |
| A8 | Schrift ≤ 10–11 px (s. U2). Kontraste sind ok (`--muted` #74767b auf Weiß ≈ 4,6:1), die Größe aber grenzwertig. | 1.4.4 |

---

## 5. Priorisierte Maßnahmen

**Sofort (Bugs, je < 1 h)**
1. `step="any"` für Füllmenge, Leistung und GWP (C1).
2. `controllerchange`-Reload nur nach Update-Klick (C2).
3. Service Worker: nur `response.ok` cachen (C3).
4. `logo.png` (verkleinert) einchecken, `.b64` entfernen (C4/C5).
5. Labels für die Gruppen-Selects (A2), Chevron für Selects (U1).
6. Default-Jahr dynamisch (X5).

**Kurzfristig (UX mit hohem Nutzen)**
7. Druck-/PDF-Layout mit Eingaben, Datum, Version, Logo, Haftungshinweis und geöffneten Details (X1).
8. Validierung auf `change`/`blur`, Fehler am Feld, Ergebnis stehen lassen (X2/C7/A1/A5).
9. Zustand der `<details>` beim Re-Render erhalten (C7).
10. Mobile Ergebnisleiste (X3).
11. Zustand im URL-Hash, „Zurücksetzen“-Button (X4).

**Mittelfristig (Wartbarkeit / Qualität)**
12. `ruleNew` nach `rules.js`, strukturierte Timeline, Tests für Anhang IV (C6).
13. Toten Code entfernen, Kältemittel-Listen und Version zentralisieren (C6/C8), `legal-sources.json` tatsächlich nutzen (C9).
14. Formatter einführen, CSS-Tokens für Dark Mode (2.4).
15. CI: `_site`-Artefakt, gemeinsame Concurrency, Probe-Job klären (2.5).
16. Statusbegriffe vereinheitlichen, Schriftgrößen ≥ 12 px (U2/U8).
