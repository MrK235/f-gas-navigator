// VERSION wird von scripts/sync.mjs geschrieben (Quelle: package.json).
const VERSION = '1.2.2';
const CACHE_PREFIX = 'melzer-f-gas-navigator-';
const CACHE_NAME = `${CACHE_PREFIX}v${VERSION}`;
// Skripte und Styles tragen die Version in der URL (wie in index.html): So kann eine index.html
// nie Dateien einer anderen Version aus einem Cache erhalten.
const versioned = path => `${path}?v=${VERSION}`;
const APP_SHELL = [
  './index.html',
  versioned('./css/styles.css'),
  versioned('./css/pwa.css'),
  versioned('./js/theme-init.js'),
  versioned('./js/rules.js'),
  versioned('./js/legal-data.js'),
  versioned('./js/app.js'),
  versioned('./js/pwa.js'),
  './assets/logo.png',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', event => {
  // `reload` umgeht den HTTP-Cache; sonst könnten alte Dateien in den Cache der neuen Version gelangen.
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL.map(path => new Request(path, { cache: 'reload' }))))
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map(key => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

/** Nur die App-Shell selbst (Scope-Wurzel oder index.html) wird aus dem Cache beantwortet. */
function isShellUrl(url) {
  const scopePath = new URL(self.registration?.scope ?? './', url).pathname;
  return url.pathname === scopePath || url.pathname === `${scopePath}index.html`;
}

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    // Die Shell kommt immer aus dem Cache dieser Version. Eine neue Version wird erst mit
    // „Jetzt aktualisieren“ vollständig aktiv; Oberfläche und Regeln wechseln gemeinsam.
    event.respondWith(
      (async () => {
        const shell = async () => (await caches.open(CACHE_NAME)).match('./index.html');
        if (isShellUrl(url)) {
          const cached = await shell();
          if (cached) return cached;
        }
        try {
          return await fetch(request);
        } catch {
          return (await shell()) || Response.error();
        }
      })()
    );
    return;
  }

  event.respondWith(
    (async () => {
      const cached = await (await caches.open(CACHE_NAME)).match(request);
      if (cached) return cached;
      try {
        return await fetch(request);
      } catch {
        return Response.error();
      }
    })()
  );
});
