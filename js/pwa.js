(()=>{
  const APP_VERSION=document.querySelector('meta[name="app-version"]')?.content||'1.1.2';
  const versionLabel=document.getElementById('app-version-label');
  if(versionLabel)versionLabel.textContent=APP_VERSION;
  const installBtn=document.getElementById('pwa-install');
  const bar=document.getElementById('pwa-bar');
  const barTitle=document.getElementById('pwa-bar-title');
  const barText=document.getElementById('pwa-bar-text');
  const barPrimary=document.getElementById('pwa-bar-primary');
  const barLater=document.getElementById('pwa-bar-later');
  const themeMeta=document.getElementById('pwa-theme-color');
  let deferredInstall=null;
  let waitingWorker=null;

  const standalone=()=>window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone===true;
  const isIOS=()=>/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const canUseSW=()=>location.protocol==='https:' || location.hostname==='localhost' || location.hostname==='127.0.0.1';
  const hideBar=()=>bar?.classList.remove('show');
  const showBar=(title,text,primary='OK',onPrimary=null)=>{
    if(!bar)return;
    barTitle.textContent=title;barText.textContent=text;barPrimary.textContent=primary;
    barPrimary.onclick=()=>{hideBar();if(onPrimary)onPrimary()};
    barLater.onclick=hideBar;bar.classList.add('show');
  };

  // Match the browser chrome with the manually selected app theme without touching calculation logic.
  const syncThemeColor=()=>{if(themeMeta)themeMeta.content=document.documentElement.dataset.theme==='dark'?'#151c27':'#273a69'};
  syncThemeColor();
  new MutationObserver(syncThemeColor).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});

  // Android/Chromium install prompt. iOS uses the native Share -> Add to Home Screen flow.
  window.addEventListener('beforeinstallprompt',event=>{
    event.preventDefault();deferredInstall=event;if(!standalone())installBtn?.classList.add('show');
  });
  window.addEventListener('appinstalled',()=>{deferredInstall=null;installBtn?.classList.remove('show');hideBar()});
  if(canUseSW() && isIOS() && !standalone()) installBtn?.classList.add('show');
  installBtn?.addEventListener('click',async()=>{
    if(deferredInstall){
      const promptEvent=deferredInstall;let choice=null;
      try{await promptEvent.prompt();choice=await promptEvent.userChoice}catch(e){}
      deferredInstall=null;
      if(choice?.outcome==='accepted')installBtn?.classList.remove('show');
      else installBtn?.classList.add('show');
      return;
    }
    if(isIOS()){
      showBar('Auf iPhone / iPad installieren','In Safari: Teilen -> Zum Home-Bildschirm -> Als Web-App öffnen bzw. Hinzufügen.','Verstanden');
      return;
    }
    showBar('Installation','Im Browsermenü „App installieren“ oder „Zum Startbildschirm hinzufügen“ wählen.','Verstanden');
  });

  // Offline cache + update notification. Service Workers require HTTPS (or localhost).
  if('serviceWorker' in navigator && canUseSW()){
    window.addEventListener('load',async()=>{
      try{
        const reg=await navigator.serviceWorker.register('./service-worker.js',{scope:'./',updateViaCache:'none'});
        if(reg.waiting && navigator.serviceWorker.controller){waitingWorker=reg.waiting;showUpdate()}
        reg.addEventListener('updatefound',()=>{
          const worker=reg.installing;if(!worker)return;
          worker.addEventListener('statechange',()=>{
            if(worker.state==='installed' && navigator.serviceWorker.controller){waitingWorker=worker;showUpdate()}
          });
        });
      }catch(e){console.warn('PWA Service Worker konnte nicht registriert werden.',e)}
    });
    navigator.serviceWorker.addEventListener('controllerchange',()=>location.reload());
  }

  function showUpdate(){
    showBar('Neue Version verfügbar','Eine aktualisierte Version des MELZER F-Gase Navigators ist bereit.','Jetzt aktualisieren',()=>waitingWorker?.postMessage({type:'SKIP_WAITING'}));
  }

  // Expose version only for diagnostics; no interaction with the F-Gas calculations.
  window.MELZER_PWA_VERSION=APP_VERSION;
})();

