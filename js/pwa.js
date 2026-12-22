(() => {
  // Die Version wird von scripts/sync.mjs in index.html geschrieben (Quelle: package.json).
  const APP_VERSION = document.querySelector('meta[name="app-version"]')?.content || 'unbekannt';
  const installBtn = document.getElementById('pwa-install');
  const bar = document.getElementById('pwa-bar');
  const barTitle = document.getElementById('pwa-bar-title');
  const barText = document.getElementById('pwa-bar-text');
  const barPrimary = document.getElementById('pwa-bar-primary');
  const barLater = document.getElementById('pwa-bar-later');
  const themeMeta = document.getElementById('pwa-theme-color');
  let deferredInstall = null;
  let waitingWorker = null;

  const standalone = () =>
    window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  const isIOS = () =>
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const canUseSW = () =>
    location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  const hideBar = () => bar?.classList.remove('show');
  const showBar = (title, text, primary = 'OK', onPrimary = null) => {
    if (!bar) return;
    barTitle.textContent = title;
    barText.textContent = text;
    barPrimary.textContent = primary;
    barPrimary.onclick = () => {
      hideBar();
      if (onPrimary) onPrimary();
    };
    barLater.onclick = hideBar;
    bar.classList.add('show');
  };

  // Match the browser chrome with the manually selected app theme without touching calculation logic.
  const syncThemeColor = () => {
    if (themeMeta) themeMeta.content = document.documentElement.dataset.theme === 'dark' ? '#151c27' : '#273a69';
  };
  syncThemeColor();
  new MutationObserver(syncThemeColor).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme']
  });

  // Android/Chromium install prompt. iOS uses the native Share -> Add to Home Screen flow.
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    deferredInstall = event;
    if (!standalone()) installBtn?.classList.add('show');
  });
  window.addEventListener('appinstalled', () => {
    deferredInstall = null;
    installBtn?.classList.remove('show');
    hideBar();
  });
  if (canUseSW() && isIOS() && !standalone()) installBtn?.classList.add('show');
  installBtn?.addEventListener('click', async () => {
    if (deferredInstall) {
      const promptEvent = deferredInstall;
      let choice = null;
      try {
        await promptEvent.prompt();
        choice = await promptEvent.userChoice;
      } catch (e) {}
      deferredInstall = null;
      if (choice?.outcome === 'accepted') installBtn?.classList.remove('show');
      else installBtn?.classList.add('show');
      return;
    }
    if (isIOS()) {
      showBar(
        'Auf iPhone / iPad installieren',
        'In Safari: „Teilen“ (Quadrat mit Pfeil nach oben) → „Zum Home-Bildschirm“ → „Hinzufügen“.',
        'Verstanden'
      );
      return;
    }
    showBar(
      'Installation',
      'Im Browsermenü „App installieren“ oder „Zum Startbildschirm hinzufügen“ wählen.',
      'Verstanden'
    );
  });

  // Offline cache + update notification. Service Workers require HTTPS (or localhost).
  if ('serviceWorker' in navigator && canUseSW()) {
    // Nur wenn bereits ein Worker die Seite kontrolliert, bedeutet ein Wechsel eine Aktualisierung.
    // Beim Erstbesuch feuert controllerchange durch clients.claim() ebenfalls – dort darf nicht neu geladen werden.
    const hadController = !!navigator.serviceWorker.controller;
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || refreshing) return;
      refreshing = true;
      location.reload();
    });
    window.addEventListener('load', async () => {
      try {
        const reg = await navigator.serviceWorker.register('./service-worker.js', {
          scope: './',
          updateViaCache: 'none'
        });
        if (reg.waiting && navigator.serviceWorker.controller) {
          waitingWorker = reg.waiting;
          showUpdate();
        }
        reg.addEventListener('updatefound', () => {
          const worker = reg.installing;
          if (!worker) return;
          worker.addEventListener('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) {
              waitingWorker = worker;
              showUpdate();
            }
          });
        });
        // Installierte Apps bleiben oft tagelang offen: beim Zurückkehren nach einer neuen Version suchen.
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') reg.update().catch(() => {});
        });
      } catch (e) {
        console.warn('PWA Service Worker konnte nicht registriert werden.', e);
      }
    });
  }

  function showUpdate() {
    showBar(
      'Neue Version verfügbar',
      'Eine aktualisierte Version des MELZER F-Gase Navigators ist bereit.',
      'Jetzt aktualisieren',
      () => waitingWorker?.postMessage({ type: 'SKIP_WAITING' })
    );
  }

  // Nur zur Diagnose im DOM sichtbar (kein globaler Zustand).
  document.documentElement.dataset.appVersion = APP_VERSION;
})();
