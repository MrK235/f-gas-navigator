# MELZER F-Gase Navigator

Statische PWA zur technischen Vorprüfung von Dichtheitskontrollen, Service und Neuanlagen anhand der Verordnung (EU) 2024/573. Die Anwendung basiert auf der bereitgestellten HTML-Datei; die Rechtsgrundlagen sind in der App verlinkt.

## Lokal starten

Die App benötigt keinen Build-Schritt. Für Service-Worker und Offline-Betrieb über localhost starten:

```powershell
node serve.mjs
```

Dann `http://localhost:8080` öffnen. Das Serverskript nutzt nur Node.js-Bordmittel und bindet sich ausschließlich an localhost.

## GitHub Pages

Der Workflow unter `.github/workflows/pages.yml` veröffentlicht den Inhalt des Repositorys nach jedem Push auf `main` und bei manuellem Start. In den Repository-Einstellungen unter **Settings → Pages → Build and deployment** muss **GitHub Actions** als Quelle eingestellt sein.

Die Manifest-URLs und der Service-Worker verwenden relative Pfade, damit die App auch unter dem Projektpfad von GitHub Pages funktioniert.

## Projektdateien

- `index.html` – Navigator und Berechnungslogik
- `manifest.webmanifest` – Installationsmetadaten
- `service-worker.js` – Offline-Cache und Aktualisierung
- `serve.mjs` – lokaler HTTP-Server ohne Zusatzpakete
- `icons/` – PWA- und Apple-Touch-Icons
- `.github/workflows/pages.yml` – GitHub-Pages-Deployment

## Hinweis

Die App kennzeichnet ihre Ergebnisse selbst als technische Vorprüfung. Sie ersetzt keine projektbezogene Prüfung der geltenden Vorschriften, Sicherheitsnormen oder Herstellerfreigaben.
