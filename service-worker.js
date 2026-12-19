const CACHE_NAME = 'melzer-f-gas-navigator-v1.2.1';
const APP_SHELL = [
  './',
  './index.html',
  './css/styles.css',
  './css/pwa.css',
  './js/theme-init.js',
  './js/rules.js',
  './js/legal-data.js',
  './js/app.js',
  './js/pwa.js',
  './assets/logo.png',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter(key => key.startsWith('melzer-f-gas-navigator-') && key !== CACHE_NAME)
          .map(key => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

/** Nur die App-Shell selbst (Scope-Wurzel oder index.html) darf als ./index.html gecacht werden. */
function isShellUrl(url) {
  const scopePath = new URL(self.registration?.scope ?? './', url).pathname;
  return url.pathname === scopePath || url.pathname === `${scopePath}index.html`;
}

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request);
          // Fehlerseiten (404 …) und fremde Antworttypen niemals als App-Shell speichern.
          if (response.ok && response.type === 'basic' && isShellUrl(url)) {
            const cache = await caches.open(CACHE_NAME);
            await cache.put('./index.html', response.clone());
          }
          return response;
        } catch {
          return (await caches.match(request)) || (await caches.match('./index.html')) || Response.error();
        }
      })()
    );
    return;
  }

  event.respondWith(
    (async () => {
      const cached = await caches.match(request);
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response.ok) (await caches.open(CACHE_NAME)).put(request, response.clone());
        return response;
      } catch {
        return Response.error();
      }
    })()
  );
});
