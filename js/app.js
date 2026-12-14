const { assessNewRF, assessServiceRF, getLeakInspectionPlan, isCardExceptionEligible, isSemiconductorExceptionEligible } = globalThis.FGasRules;
if('scrollRestoration' in history)history.scrollRestoration='manual';
const RF=[
{id:'open',name:'Nur Grenzwert anzeigen',gwp:null,group:'unknown'},
{id:'R744',name:'R744 (CO₂)',gwp:1,group:'natural'},
{id:'R290',name:'R290 (Propan)',gwp:.02,group:'natural'},
{id:'R717',name:'R717 (Ammoniak)',gwp:0,group:'natural'},
{id:'R32',name:'R32',gwp:675,group:'annex1'},
{id:'R134a',name:'R134a',gwp:1430,group:'annex1'},
{id:'R404A',name:'R404A',gwp:3922,group:'annex1'},
{id:'R410A',name:'R410A',gwp:2088,group:'annex1'},
{id:'R448A',name:'R448A',gwp:1386,group:'annex1'},
{id:'R449A',name:'R449A',gwp:1396,group:'annex1'},
{id:'R450A',name:'R450A',gwp:601,group:'annex1'},
{id:'R513A',name:'R513A',gwp:629,group:'annex1'},
{id:'R515B',name:'R515B',gwp:288,group:'annex1'},
{id:'R454B',name:'R454B',gwp:465,group:'annex1'},
{id:'R454C',name:'R454C',gwp:146,group:'annex1'},
{id:'R455A',name:'R455A',gwp:146,group:'annex1'},
{id:'R1234yf',name:'R1234yf',gwp:.501,group:'annex2'},
{id:'R1234ze',name:'R1234ze(E)',gwp:1.37,group:'annex2'},
{id:'R1233zd',name:'R1233zd(E)',gwp:3.88,group:'annex2'},
{id:'custom',name:'Benutzerdefiniert …',gwp:null,group:'custom'}
];
const $=id=>document.getElementById(id);
const val=id=>$(id)?.value;
const checked=id=>!!$(id)?.checked;
const radio=name=>document.querySelector(`input[name="${name}"]:checked`)?.value;
const fmt=n=>new Intl.NumberFormat('de-DE',{maximumFractionDigits:2}).format(n);
function inputNumber(id){const el=$(id);if(!el||el.value.trim()===''||!el.checkValidity())return null;const n=el.valueAsNumber;return Number.isFinite(n)?n:null}
function inputYear(id){const n=inputNumber(id);return Number.isInteger(n)&&n>=2025&&n<=2045?n:null}
function showInputError(id,message){$(id).innerHTML='<div class="core warncore" role="alert"><p><b>Eingabe prüfen</b></p><p>'+message+'</p></div>'}
const rfById=id=>RF.find(r=>r.id===id);
function fillSelect(id,open=true){const s=$(id);s.innerHTML=RF.filter(r=>open||r.id!=='open').map(r=>`<option value="${r.id}">${r.name}</option>`).join('')}
fillSelect('l-rf',false);fillSelect('s-rf',false);fillSelect('n-rf',true);
$('l-rf').value='R449A';$('s-rf').value='R449A';$('n-rf').value='open';
function getRF(prefix){
 const id=val(prefix+'-rf'),r=rfById(id);
 if(id==='custom')return {id:'custom',name:'Benutzerdefiniert',gwp:+val(prefix+'-gwp')||0,group:val(prefix+'-group')};
 return r;
}
function rfInfo(prefix){const r=getRF(prefix),el=$(prefix+'-rf-info');if(!el)return; if(!r||r.id==='open'){el.textContent='';return} el.textContent=r.group==='natural'?`nicht fluoriert · GWP ${fmt(r.gwp)}`:`GWP ${fmt(r.gwp)} · ${r.group==='annex2'?'Anhang II Gruppe 1':'Anhang-I-haltig / CO₂-Äquivalent relevant'}`}
function resultShell(status,cls,title,explain,body,details=''){return `<div class="resultbox result-${cls}"><span class="status ${cls}" role="status" aria-live="polite" aria-atomic="true">${status}</span><div class="answer ${title.length>34?'smallanswer':''}">${title}</div><p class="explain">${explain}</p>${body}${details}</div>`}
const LEGAL_PDF='https://eur-lex.europa.eu/legal-content/DE/TXT/PDF/?uri=CELEX%3A32024R0573';
const LEGAL_CONSOLIDATED='https://eur-lex.europa.eu/legal-content/DE/ALL/?uri=CELEX%3A02024R0573-20240220';
function sources(extra='',refs=[]){const refCards=refs.map(r=>{const href=r.href||`${LEGAL_PDF}#page=${r.page}`;const meta=r.meta||(r.page?`Amtliches PDF · Seite ${r.page}/67 direkt öffnen`:'Amtliches EUR-Lex-Dokument');return `<a class="source-card" href="${href}" target="_blank" rel="noopener"><b>${r.label}</b><small>${meta}</small></a>`}).join('');return `<div class="more"><details><summary>Erweiterte Informationen & Rechtsgrundlagen</summary><div class="morebody">${extra}${refCards?`<div class="source-grid">${refCards}</div>`:''}<div class="source-note"><b>Direkte Verifikation:</b> Die PDF-Links springen auf die für den ausgewählten Fall relevante Seite des amtlichen Ausgangstextes. Da VO (EU) 2024/573 berichtigt wurde, ist für den aktuellen Wortlaut zusätzlich die konsolidierte EUR-Lex-Fassung verlinkt.</div><p><a class="source" href="${LEGAL_CONSOLIDATED}" target="_blank" rel="noopener">Aktuelle konsolidierte Fassung – EUR-Lex</a><a class="source" href="https://climate.ec.europa.eu/areas-action/fluorinated-greenhouse-gases_en" target="_blank" rel="noopener">EU-Kommission – F-Gase</a></p><p class="footnote">Technische Vorprüfung. Sicherheitsnormen, Herstellerfreigaben, nationale Vorschriften und konkrete Ausnahmetatbestände sind projektbezogen separat zu prüfen.</p></div></details></div>`}
function rfCandidate(id){const r=rfById(id);return r?`<span class="rf-candidate"><b>${r.name}</b><small>GWP ${fmt(r.gwp)}</small></span>`:''}
function renderCandidates(ids,label='Regulatorisch passende Kältemittel-Kandidaten'){const unique=[...new Set(ids)].filter(id=>rfById(id));if(!unique.length)return'';return `<div class="rf-suggest"><div class="rf-suggest-head"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18M5 7l14 10M19 7 5 17M4 12h16"/></svg>${label}</div><div class="rf-grid">${unique.map(rfCandidate).join('')}</div><div class="rf-note">Regulatorische Vorauswahl, keine technische Freigabe. Drucklage, Temperaturbereich, Effizienz, Brennbarkeit/Toxizität, Füllmenge, Komponenten und Herstellerfreigaben separat prüfen.</div></div>`}
function relevantNewRefrigerants(sys){
 if(sys==='refrigeration')return ['R744','R290','R717','R454C','R455A','R515B','R513A','R450A','R448A','R449A','R134a','R404A'];
 if(sys==='chiller')return ['R290','R717','R1234ze','R1233zd','R515B','R513A','R450A','R32','R454B','R134a','R448A','R449A','R404A'];
 return ['R290','R454C','R455A','R454B','R32','R410A','R134a'];
}

function assessNewRFOverview(rule,r){
 const current=assessNewRF(rule,r);
 if(current.cls!=='ok'||r.group==='natural')return current;
 for(const step of rule.timeline){
   const year=parseInt(step[0],10);if(!Number.isFinite(year)||year<=rule.year)continue;
   const text=step[1];
   if(/kein F-Gas|ohne F-Gas/i.test(text))return {cls:'warn',label:'bedingt zulässig',reason:`Im gewählten Jahr zulässig, die bereits festgelegte Stufe ab ${year} verlangt jedoch grundsätzlich ein nicht fluoriertes Kältemittel.`};
   const m=text.match(/GWP\s*<\s*([0-9.]+)/i);if(m){const futureLimit=Number(m[1].replace(/\./g,''));if(Number.isFinite(futureLimit)&&r.gwp>=futureLimit)return {cls:'warn',label:'bedingt zulässig',reason:`Im gewählten Jahr zulässig, erfüllt aber die bereits festgelegte spätere Grenze GWP <${fmt(futureLimit)} ab ${year} nicht.`};}
 }
 return current;
}
function renderNewRefrigerants(rule,sys,selectedId='open'){
 const ids=relevantNewRefrigerants(sys);
 return `<details class="rf-suggest"><summary>Weitere Kältemittel vergleichen (${ids.length})</summary><div class="rf-suggest-body"><div class="rf-legend"><span class="lg-ok"><i></i>zulässig</span><span class="lg-warn"><i></i>bedingt zulässig</span><span class="lg-bad"><i></i>nicht zulässig</span></div><div class="rf-grid">${ids.map(id=>{const r=rfById(id),a=assessNewRFOverview(rule,r),sel=id===selectedId?' rf-selected':'',displayLabel=a.cls==='warn'?'bedingt zulässig':a.label;return `<span class="rf-candidate rf-${a.cls}${sel}" title="${a.reason.replace(/"/g,'&quot;')}"><b>${r.name}</b><small>GWP ${fmt(r.gwp)} · ${displayLabel}${id===selectedId?' · gewählt':''}</small></span>`}).join('')}</div><div class="rf-note">Grün = zulässig. Gelb = bedingt zulässig, z. B. wegen späterer Verschärfung oder Sonderregel. Rot = im gewählten Jahr nicht zulässig. Technische Eignung bleibt separat zu prüfen.</div></div></details>`;
}

function newCandidateIds(rule,sys){if(rule.noFgas)return sys==='ac'?['R290']:sys==='chiller'?['R290','R717','R744']:['R744','R290','R717'];if(rule.limit!==null&&rule.limit<=150)return sys==='ac'?['R290','R454C','R455A']:sys==='chiller'?['R290','R717','R1234ze','R1233zd','R454C']:['R744','R290','R717','R454C','R455A'];if(rule.limit!==null&&rule.limit<=750)return sys==='ac'?['R32','R454B','R290','R454C','R455A']:sys==='chiller'?['R513A','R515B','R32','R454B','R1234ze','R1233zd','R290','R717']:['R513A','R515B','R454B','R454C','R455A','R744','R290','R717'];if(rule.limit!==null&&rule.limit<=2500)return sys==='refrigeration'?['R513A','R515B','R454C','R455A','R744','R290','R717']:sys==='chiller'?['R513A','R515B','R1234ze','R1233zd','R32','R290','R717']:['R32','R454B','R290','R454C'];return sys==='chiller'?['R513A','R515B','R1234ze','R1233zd','R290','R717']:sys==='ac'?['R32','R454B','R290']:['R744','R290','R717','R454C','R455A']}
function serviceCandidateIds(app,r){if(!r||r.group==='natural'||r.id==='open')return[];if(app==='ac')return ['R32','R454B','R290','R454C','R455A'].filter(x=>x!==r.id);if(app==='chiller')return ['R513A','R515B','R32','R1234ze','R1233zd','R290','R717'].filter(x=>x!==r.id);return ['R513A','R515B','R454C','R455A','R744','R290','R717'].filter(x=>x!==r.id)}
function showCustom(prefix){$(prefix+'-custom')?.classList.toggle('hidden',val(prefix+'-rf')!=='custom');rfInfo(prefix)}

// Routing
const ROUTES=new Set(['leak','service','new']);
function route(name,scroll=true){const activeName=ROUTES.has(name)?name:'service';document.querySelectorAll('.route').forEach(b=>{const active=b.dataset.route===activeName;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active))});document.querySelectorAll('.workspace').forEach(w=>w.classList.toggle('active',w.id==='ws-'+activeName));if(scroll){const workspace=$('ws-'+activeName);setTimeout(()=>workspace?.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'}),20)}}
document.querySelectorAll('.route').forEach(b=>b.addEventListener('click',()=>route(b.dataset.route)));

// Optional MELZER tools
const themeMedia=window.matchMedia?window.matchMedia('(prefers-color-scheme: dark)'):null;
function resolveTheme(mode){return mode==='auto'?(themeMedia?.matches?'dark':'light'):mode}
function applyThemeMode(mode,save=true){if(!['auto','light','dark'].includes(mode))mode='auto';const resolved=resolveTheme(mode);document.documentElement.dataset.themeMode=mode;document.documentElement.dataset.theme=resolved;if(save){try{localStorage.setItem('fg-theme-mode',mode);localStorage.removeItem('fg-theme')}catch(e){}}const label=$('theme-label');if(label)label.textContent=mode==='auto'?'Auto':mode==='light'?'Hell':'Dunkel';const btn=$('theme-toggle');if(btn){const text=mode==='auto'?`Automatisch (${resolved==='dark'?'Dunkel':'Hell'})`:mode==='light'?'Hell':'Dunkel';btn.setAttribute('aria-label',`Darstellung: ${text}`);btn.title=`Darstellung: ${text} · klicken für ${mode==='auto'?'Hell':mode==='light'?'Dunkel':'Auto'}`}}
function currentThemeMode(){return document.documentElement.dataset.themeMode||'auto'}
$('theme-toggle')?.addEventListener('click',()=>{const mode=currentThemeMode();applyThemeMode(mode==='auto'?'light':mode==='light'?'dark':'auto')});
if(themeMedia){const onSystemThemeChange=()=>{if(currentThemeMode()==='auto')applyThemeMode('auto',false)};if(themeMedia.addEventListener)themeMedia.addEventListener('change',onSystemThemeChange);else if(themeMedia.addListener)themeMedia.addListener(onSystemThemeChange)}
applyThemeMode(currentThemeMode(),false);
function toast(msg){const t=$('toast');if(!t)return;t.textContent=msg;t.classList.add('show');clearTimeout(window.__toastTimer);window.__toastTimer=setTimeout(()=>t.classList.remove('show'),2200)}
$('pdf-result')?.addEventListener('click',()=>{toast('Im Druckdialog „Als PDF speichern“ wählen');setTimeout(()=>window.print(),120)});

// Leak checks
function calcLeak(){showCustom('l');const charge=inputNumber('l-charge');if(charge===null){showInputError('leak-result','Bitte eine gültige Füllmenge ab 0 kg eingeben.');return}const r=getRF('l');if(r?.group==='annex1'&&r.id==='custom'&&inputNumber('l-gwp')===null){showInputError('leak-result','Bitte für ein Anhang-I-Kältemittel einen gültigen GWP-Wert ab 0 eingeben.');return}const det=radio('l-det')==='yes',herm=checked('l-hermetic'),res=checked('l-residential');let title,cls='info',status='Ergebnis',explain='',facts='',core='';
 if(r.group==='natural'){
  title='Keine F-Gas-Dichtheitskontrolle';cls='ok';status='nicht betroffen';explain=`${r.name} ist kein fluoriertes Treibhausgas. Die Prüfintervalle aus Art. 5 VO (EU) 2024/573 greifen hierfür nicht.`;
  facts=`<div class="facts"><div class="fact"><small>Kältemittel</small><b>${r.name}</b></div><div class="fact"><small>Füllmenge</small><b>${fmt(charge)} kg</b></div></div>`;
 } else {
  const plan=getLeakInspectionPlan({charge,group:r.group,gwp:r.gwp,hermetic:herm,residential:res,detection:det});const {metric,low,mid,high,unit,exempt}=plan;
  if(exempt){title='Keine regelmäßige Pflicht';cls='ok';status='unter Ausnahme';explain='Die hermetisch geschlossene und gekennzeichnete Anlage liegt unter der einschlägigen Ausnahmegrenze.'}
  else if(plan.belowThreshold){title='Keine regelmäßige Pflicht';cls='ok';status='unter Mengenschwelle';explain=`Die Menge liegt unter ${fmt(low)} ${unit}.`}
  else {
   let base=plan.baseInterval,interval=plan.interval,mandatory=plan.mandatoryDetection;
   title=`alle ${interval} Monate`;cls=mandatory&&!det?'warn':'info';status='Dichtheitsprüfung';explain=`Regelintervall nach Art. 5: ${base} Monate${det?`; mit Leckage-Erkennung ${interval} Monate`:''}.`;
   if(mandatory&&!det) core=`<div class="core warncore"><p><b>Leckage-Erkennungssystem vorgeschrieben.</b></p><p>Ab ${fmt(high)} ${unit} verlangt Art. 6 ein automatisches Leckage-Erkennungssystem. Mit System beträgt das Kontrollintervall ${base*2} Monate.</p></div>`;
  }
  facts=`<div class="facts"><div class="fact"><small>Bewertungsmenge</small><b>${fmt(metric)} ${unit}</b></div><div class="fact"><small>Hermetisch</small><b>${herm?'ja, gekennzeichnet':'nein'}</b></div></div>`;
 }
 const detail=`<p><b>Schwellen:</b> Anhang I: ab 5 / 50 / 500 t CO₂e → 12 / 6 / 3 Monate. Mit Leckage-Erkennung: 24 / 12 / 6 Monate. Anhang II Gruppe 1: ab 1 / 10 / 100 kg mit denselben Intervallen.</p><p>Hermetisch und gekennzeichnet: keine regelmäßige Kontrolle unter 10 t CO₂e (Anhang I) bzw. unter 2 kg (Anhang II Gruppe 1). In Wohngebäuden zusätzlich unter 3 kg F-Gas.</p>`;
 $('leak-result').innerHTML=resultShell(status,cls,title,explain,facts+core,sources(detail,[{label:'Art. 5 – Dichtheitskontrollen',page:17},{label:'Art. 6 – Leckage-Erkennungssysteme',page:18}]));
}

// Service
function serviceTimeline(app){if(app==='ac')return `<div class="timeline"><div class="mile"><b>2026</b><span>GWP ≥2.500: Frischware für Klima/WP verboten; reclaimed/recycled noch zulässig.</span></div><div class="mile"><b>2032</b><span>GWP ≥2.500: auch die reclaimed/recycled-Ausnahme endet.</span></div></div>`;if(app==='chiller')return `<div class="timeline"><div class="mile"><b>2025</b><span>GWP ≥2.500: Frischware bei Kälteanlagen einschließlich Chiller verboten.</span></div><div class="mile"><b>2030</b><span>GWP ≥2.500: reclaimed/recycled-Ausnahme endet.</span></div><div class="mile"><b>2032</b><span>Die zusätzliche 750er-Servicegrenze gilt ausdrücklich nicht für Chiller.</span></div></div>`;return `<div class="timeline"><div class="mile"><b>2025</b><span>GWP ≥2.500: Frischware für jede Kälteanlage verboten.</span></div><div class="mile"><b>2030</b><span>GWP ≥2.500: auch reclaimed/recycled nicht mehr zulässig.</span></div><div class="mile"><b>2032</b><span>Stationäre Kälte außer Chiller: GWP ≥750 nur noch reclaimed/recycled; Frischware verboten.</span></div></div>`}

function relevantServiceRefrigerants(app){
 if(app==='refrigeration')return ['R744','R290','R717','R454C','R455A','R515B','R513A','R450A','R448A','R449A','R134a','R404A'];
 if(app==='chiller')return ['R290','R717','R1234ze','R1233zd','R515B','R513A','R450A','R32','R454B','R134a','R448A','R449A','R404A'];
 return ['R290','R454C','R455A','R454B','R32','R410A','R134a','R404A'];
}
function renderServiceRefrigerants(app,y,src,below,nuclear,selectedId){
 const ids=relevantServiceRefrigerants(app);
 return `<details class="rf-suggest"><summary>Weitere Kältemittel vergleichen (${ids.length})</summary><div class="rf-suggest-body"><div class="rf-legend"><span class="lg-ok"><i></i>zulässig</span><span class="lg-warn"><i></i>bedingt zulässig</span><span class="lg-bad"><i></i>nicht zulässig</span></div><div class="rf-grid">${ids.map(id=>{const r=rfById(id),a=assessServiceRF(app,y,r,src,below,nuclear),sel=id===selectedId?' rf-selected':'';return `<span class="rf-candidate rf-${a.cls}${sel}" title="${a.why.replace(/"/g,'&quot;')}"><b>${r.name}</b><small>GWP ${fmt(r.gwp)} · ${a.label}${id===selectedId?' · gewählt':''}</small></span>`}).join('')}</div><div class="rf-note">Bewertung passend zu Jahr, Anwendung und gewählter Nachfüllart. Grün = zulässig, Gelb = bedingt zulässig, Rot = nach der ausgewerteten Service-Grenze nicht zulässig. Bei „kein Kältemittel wird nachgefüllt“ werden die Art.-13-Nachfüllverbote nicht ausgelöst.</div></div></details>`;
}
function calcService(){showCustom('s');const y=inputYear('s-year');if(y===null){showInputError('service-result','Bitte ein ganzzahliges Jahr zwischen 2025 und 2045 angeben.');return}const app=val('s-app'),r=getRF('s'),src=val('s-source'),below=checked('s-below50'),nuclear=checked('s-nuclear');if(r?.id==='custom'&&r.group!=='natural'&&inputNumber('s-gwp')===null){showInputError('service-result','Bitte für das ausgewählte Kältemittel einen gültigen GWP-Wert ab 0 eingeben.');return}$('s-nuclear-wrap').classList.toggle('hidden',app!=='refrigeration');
 const a=assessServiceRF(app,y,r,src,below,nuclear),legal=a.legal,conditional=a.conditional,why=a.why;
 const title=legal?(conditional?'Zulässig mit Bedingung':'Service zulässig'):'Nachfüllen nicht zulässig';const cls=a.cls;const status=legal?(conditional?'Sonderregel':'zulässig'):'Verbot';
 const facts=`<div class="facts"><div class="fact"><small>Anwendung</small><b>${app==='refrigeration'?'stationäre Kälte':app==='chiller'?'Chiller':'Klima / WP'}</b></div><div class="fact"><small>Kältemittel</small><b>${r.name} · GWP ${fmt(r.gwp)}</b></div><div class="fact"><small>Jahr</small><b>${y}</b></div><div class="fact"><small>Nachfüllung</small><b>${src==='virgin'?'Frischware':src==='reclaimed'?'reclaimed':src==='recycled'?'recycled':'keine'}</b></div></div>`;
 const core=`<div class="core ${legal?(conditional?'warncore':''):'badcore'}"><p><b>${why}</b></p>${serviceTimeline(app)}</div>`;
 const detail=`<p><b>Art. 13 Abs. 3:</b> Seit 2025 GWP ≥2.500 bei jeder Kälteanlage verboten; reclaimed/recycled nur bis 01.01.2030 ausgenommen.</p><p><b>Art. 13 Abs. 4:</b> Bei Klima/WP gilt die GWP-2.500-Grenze ab 2026 für in Anhang I gelistete F-Gase; reclaimed/recycled-Ausnahme bis 01.01.2032.</p><p><b>Art. 13 Abs. 5:</b> Ab 2032 stationäre Kälte außer Chiller GWP ≥750 verboten; reclaimed/recycled bleibt für diese 750er-Regel ausgenommen. Ein bereits strengeres ≥2.500-Verbot bleibt bestehen.</p>`;
 const serviceRefrigerants=renderServiceRefrigerants(app,y,src,below,nuclear,r.id);
 $('service-result').innerHTML=resultShell(status,cls,title,why,facts+core+serviceRefrigerants,sources(detail,[{label:'Art. 13 Abs. 3–4 – Serviceverbote',page:28},{label:'Art. 13 Abs. 5–6 – weitere Servicegrenzen',page:29}]));
}

// New equipment
function updateNewFields(){const sys=val('n-system'),rt=val('n-ref-type'),at=val('n-ac-type'),p=inputNumber('n-power')??0,y=inputYear('n-year')??2026,below=checked('n-below50');$('n-ref-type-wrap').classList.toggle('hidden',sys!=='refrigeration');$('n-ac-type-wrap').classList.toggle('hidden',sys!=='ac');const needPower=sys==='chiller'||sys==='ac'||(sys==='refrigeration'&&rt==='multipack');$('n-power-wrap').classList.toggle('hidden',!needPower);$('n-cascade-wrap').classList.toggle('hidden',!(sys==='refrigeration'&&rt==='multipack'));$('n-split-kind-wrap').classList.toggle('hidden',!(sys==='ac'&&at==='split'&&p<=12));$('n-monosplit-wrap').classList.toggle('hidden',!(sys==='ac'&&at==='split'));$('n-below50-wrap').classList.toggle('hidden',sys==='ac');const cardEligible=sys==='chiller'&&p>0&&p<=12;$('n-card-wrap').classList.toggle('hidden',!(cardEligible&&y>=2027&&y<=2030));const semiconductorEligible=isSemiconductorExceptionEligible({year:y,system:sys,power:p,below50:below});$('n-semiconductor-wrap').classList.toggle('hidden',!semiconductorEligible)}
function ruleNew(){const y=inputYear('n-year')??2026,sys=val('n-system'),p=inputNumber('n-power')??0,safety=checked('n-safety'),below=checked('n-below50');let rule={year:y,limit:null,noFgas:false,scope:'',basis:'',fallback:null,timeline:[],tag:'Keine spezifische neue GWP-Stufe'};
 if(sys==='refrigeration'){
   const t=val('n-ref-type');
   if(t==='self'){
     rule.scope='Self-contained Kälteanlage';rule.basis='Anhang IV Nr. 4';rule.timeline=[['2025','F-Gas GWP ≥150 verboten']];if(y>=2025){rule.limit=150;rule.tag='GWP <150'}
   } else if(t==='multipack'&&p>=40){
     rule.scope='Zentraler Verbund ≥40 kW für Einzelhandel/Food-Service';rule.basis='Anhang IV Nr. 6';const cas=radio('n-cascade')==='yes';rule.timeline=[['2022','Anhang-I-F-Gas: GWP <150'],['Kaskade','Primärkreis: GWP <1.500']];rule.limit=cas?1500:150;rule.onlyAnnex1=true;rule.tag=cas?'Primärkreis: GWP <1.500':'Anhang-I-F-Gas: GWP <150';
   } else {
     rule.scope=t==='multipack'?'Verbund <40 kW → allgemeine Kälteregel':'Ortsmontierte stationäre Kälte';rule.basis='Anhang IV Nr. 5';rule.timeline=[['2025','F-Gas GWP <2.500'],['2030','F-Gas GWP <150']];if(y>=2030){rule.limit=150;rule.tag='GWP <150'}else if(y>=2025){if(below){rule.limit=null;rule.tag='−50-°C-Ausnahme zur 2.500er-Stufe';rule.exception=true}else{rule.limit=2500;rule.tag='GWP <2.500'}}
   }
 } else if(sys==='chiller'){
   rule.scope=p<=12?'Chiller ≤12 kW':'Chiller >12 kW';rule.basis='Anhang IV Nr. 7';if(p<=12){rule.timeline=[['2027','F-Gas GWP <150'],['2032','grundsätzlich kein F-Gas']];if(y>=2032){rule.noFgas=true;rule.tag='kein F-Gas'}else if(y>=2027){rule.limit=150;rule.tag='GWP <150'}else{rule.limit=2500;rule.hfcOnly=true;rule.tag='HFKW <2.500'}}else{rule.timeline=[['2027','F-Gas GWP <750']];if(y>=2027){rule.limit=750;rule.tag='GWP <750'}else{rule.limit=2500;rule.hfcOnly=true;rule.tag='HFKW <2.500'}}
 } else {
   const t=val('n-ac-type');rule.basis=t==='self'?'Anhang IV Nr. 8':'Anhang IV Nr. 9';
   if(t==='self'){
     rule.scope=`Self-contained Klima/WP · ${p<=12?'≤12 kW':p<=50?'>12 bis 50 kW':'>50 kW'}`;
     if(p<=12){rule.timeline=[['2027','F-Gas GWP <150'],['2032','grundsätzlich kein F-Gas']];if(y>=2032){rule.noFgas=true;rule.tag='kein F-Gas';rule.fallback=750}else if(y>=2027){rule.limit=150;rule.tag='GWP <150';rule.fallback=750}}
     else if(p<=50){rule.timeline=[['2027','F-Gas GWP <150']];if(y>=2027){rule.limit=150;rule.tag='GWP <150';rule.fallback=750}}
     else{rule.timeline=[['2030','F-Gas GWP <150']];if(y>=2030){rule.limit=150;rule.tag='GWP <150';rule.fallback=750}}
   } else {
     const k=val('n-split-kind'),mono=checked('n-monosplit');rule.scope=`Split Klima/WP · ${p<=12?'≤12 kW':'>12 kW'}`;
     if(p<=12){if(k==='airwater')rule.timeline=[['2027','Luft/Wasser: GWP <150'],['2035','grundsätzlich kein F-Gas']];else if(k==='airair')rule.timeline=[['2029','Luft/Luft: GWP <150'],['2035','grundsätzlich kein F-Gas']];else rule.timeline=[['2035','grundsätzlich kein F-Gas']];if(y>=2035){rule.noFgas=true;rule.tag='kein F-Gas'}else if((k==='airwater'&&y>=2027)||(k==='airair'&&y>=2029)){rule.limit=150;rule.tag='GWP <150'} }
     else{rule.timeline=[['2029','GWP <750'],['2033','GWP <150']];if(y>=2033){rule.limit=150;rule.tag='GWP <150'}else if(y>=2029){rule.limit=750;rule.tag='GWP <750'}}
     if(mono&&y>=2025&&!rule.noFgas){rule.timeline.unshift(['2025','Mono-Split <3 kg Anhang I: GWP <750']);if(rule.limit===null||rule.limit>750){rule.limit=750;rule.onlyAnnex1=true;rule.tag='Mono-Split: GWP <750'}}
   }
 }
 rule.power=p;rule.system=sys;rule.below50=below;
 rule.cardException=checked('n-card')&&sys==='chiller'&&y>=2027&&y<=2030&&p>0&&p<=12;
 rule.semiconductorException=checked('n-semiconductor')&&isSemiconductorExceptionEligible({year:y,system:sys,power:p,below50:below});
 rule.safety=safety;return rule;
}
function checkNewRF(rule,r){
 if(!r||r.id==='open')return '';
 const a=assessNewRF(rule,r),coreClass=a.cls==='bad'?' badcore':a.cls==='warn'?' warncore':'';
 return `<div class="core${coreClass}"><p><b>${r.name} · GWP ${fmt(r.gwp)} → ${a.label}</b></p><p>${a.reason}</p></div>`;
}
function calcNew(){showCustom('n');updateNewFields();const y=inputYear('n-year');if(y===null){showInputError('new-result','Bitte ein ganzzahliges Jahr zwischen 2025 und 2045 angeben.');return}const sys=val('n-system'),rt=val('n-ref-type'),at=val('n-ac-type'),powerRequired=sys==='chiller'||sys==='ac'||(sys==='refrigeration'&&rt==='multipack');if(powerRequired&&!(inputNumber('n-power')>0)){showInputError('new-result','Bitte eine Nennleistung größer als 0 kW eingeben.');return}const r=getRF('n');if(r?.id==='custom'&&r.group!=='natural'&&inputNumber('n-gwp')===null){showInputError('new-result','Bitte für das ausgewählte Kältemittel einen gültigen GWP-Wert ab 0 eingeben.');return}const rule=ruleNew(),hasRF=!!r&&r.id!=='open';let title=rule.tag,cls=rule.noFgas?'warn':rule.limit!==null?'info':'ok',status='Ziel für '+rule.year;
 if(rule.safety){if(rule.fallback){title=`Regel: ${rule.tag} · Sicherheit ggf. <${rule.fallback}`;cls='warn'}else{title=`Regel: ${rule.tag} · Sicherheitsausnahme prüfen`;cls='warn'}}
 let explain=rule.noFgas?'Für diese Kategorie ist ab dem gewählten Jahr grundsätzlich auf nicht fluorierte Kältemittel umzustellen.':rule.limit!==null?`Die relevante GWP-Grenze ist kleiner als ${fmt(rule.limit)}${rule.onlyAnnex1?' für die bezeichnete Anhang-I-Regel':''}.`:'Für diese Anlagenkategorie greift im gewählten Jahr keine weitere allgemeine GWP-Obergrenze aus der ausgewerteten Anhang-IV-Zeile.';
 if(hasRF){const a=assessNewRF(rule,r);cls=a.cls;status=a.cls==='ok'?'zulässig':a.cls==='bad'?'nicht zulässig':'bedingt prüfen';title=`${r.name}: ${a.label}`;explain=a.reason}
 const facts=`<div class="facts"><div class="fact"><small>Anwendungsfall</small><b>${rule.scope}</b></div><div class="fact"><small>Maßgebliche Regel</small><b>${rule.tag}</b></div>${hasRF?`<div class="fact"><small>Kältemittel</small><b>${r.name} · GWP ${fmt(r.gwp)}</b></div>`:''}<div class="fact"><small>Rechtsgrundlage</small><b>${rule.basis}</b></div></div>`;
 const timeline='<div class="core"><p><b>Relevante Stufen</b></p><div class="timeline">'+rule.timeline.map(x=>'<div class="mile"><b>'+x[0]+'</b><span>'+x[1]+'</span></div>').join('')+'</div></div>';
  const exceptionNote=!hasRF&&rule.cardException?'<div class="core warncore"><p><b>Ausnahme für CARD gewählt</b></p><p>Die Ausnahme gilt nur für die in VO (EU) 2026/1975 genannten Druckluft-Kältetrockner von 2027 bis 2030 und setzt die Kennzeichnung nach Artikel 12 voraus.</p></div>':!hasRF&&rule.semiconductorException?'<div class="core warncore"><p><b>Ausnahme für Halbleiter-Chiller gewählt</b></p><p>Die Ausnahme gilt nur für bestimmte Chiller in der Halbleiterfertigung von 2027 bis 2029 und setzt die Kennzeichnung nach Artikel 12 voraus.</p></div>':'';
 const refrigerants=renderNewRefrigerants(rule,sys,hasRF?r.id:'open');
 const detail=`<p><b>40 kW:</b> Nur relevant für mehrteilige zentralisierte Kälteanlagen für „commercial use“ (Einzelhandel/Food-Service). Bei ≥40 kW gilt für Anhang-I-F-Gase seit 2022 GWP &lt;150; im Kaskaden-Primärkreis &lt;1.500.</p><p><b>Chiller:</b> Eigene 12-kW-Grenze: ab 2027 ≤12 kW &lt;150, &gt;12 kW &lt;750; ab 2032 ≤12 kW grundsätzlich ohne F-Gas.</p><p><b>Klima/WP:</b> Self-contained und Split haben getrennte Zeitpläne; bei Split sind 12 kW sowie Luft/Wasser vs. Luft/Luft relevant.</p>`;
 const newRefs=sys==='refrigeration'?[{label:'Anhang IV Nr. 4–6 – stationäre Kälte',page:54}]:sys==='chiller'?[{label:'Anhang IV Nr. 7 – Chiller',page:55},{label:'Berichtigung 24.03.2025 – Nr. 13',href:'https://eur-lex.europa.eu/eli/reg/2024/573/corrigendum/2025-03-24/oj/deu/pdf',meta:'Korrektur zu GWP 750 oder mehr bei Chiller >12 kW'},{label:'Sonderausnahme Halbleiter-Chiller – VO (EU) 2026/286',href:'https://eur-lex.europa.eu/legal-content/DE/TXT/PDF/?uri=CELEX%3A32026R0286',meta:'Nur bestimmte Halbleiter-Anwendungen · 01.01.2027–31.12.2029'},{label:'Sonderausnahme Druckluft-Kältetrockner – VO (EU) 2026/1975',href:'https://eur-lex.europa.eu/legal-content/DE/TXT/PDF/?uri=CELEX%3A32026R1975',meta:'Nur CARDs ≤12 kW · 01.01.2027–31.12.2030'}]:val('n-ac-type')==='self'?[{label:'Anhang IV Nr. 8 – Self-contained Klima/WP',page:55},{label:'Sonderausnahme Druckluft-Kältetrockner – VO (EU) 2026/1975',href:'https://eur-lex.europa.eu/legal-content/DE/TXT/PDF/?uri=CELEX%3A32026R1975',meta:'Nur self-contained CARDs · 01.01.2027–31.12.2030'}]:[{label:'Anhang IV Nr. 9 – Split Klima/WP',page:56}];
 $('new-result').innerHTML=resultShell(status,cls,title,explain,facts+checkNewRF(rule,r)+exceptionNote+timeline+refrigerants,sources(detail,newRefs));
}

function resetSessionState(){
 try{localStorage.removeItem('fg-route')}catch(e){}
 document.querySelectorAll('input,select,textarea').forEach(el=>{
  if(el instanceof HTMLInputElement){if(el.type==='checkbox'||el.type==='radio')el.checked=el.defaultChecked;else el.value=el.defaultValue}
  else if(el instanceof HTMLSelectElement){const selected=[...el.options].findIndex(option=>option.defaultSelected);el.selectedIndex=selected<0?0:selected}
  else el.value=el.defaultValue;
 });
 $('l-rf').value='R449A';$('s-rf').value='R449A';$('n-rf').value='open';
 document.querySelectorAll('details').forEach(details=>details.open=false);
}

// Events
['l-rf','l-charge','l-hermetic','l-residential','l-gwp','l-group'].forEach(id=>$(id)?.addEventListener('input',calcLeak));document.querySelectorAll('input[name="l-det"]').forEach(x=>x.addEventListener('change',calcLeak));
['s-year','s-app','s-rf','s-source','s-gwp','s-group','s-below50','s-nuclear'].forEach(id=>$(id)?.addEventListener('input',calcService));
['n-year','n-system','n-ref-type','n-ac-type','n-power','n-split-kind','n-rf','n-gwp','n-group','n-safety','n-below50','n-monosplit','n-card','n-semiconductor'].forEach(id=>$(id)?.addEventListener('input',calcNew));document.querySelectorAll('input[name="n-cascade"]').forEach(x=>x.addEventListener('change',calcNew));
resetSessionState();calcLeak();calcService();calcNew();route('service',false);window.scrollTo(0,0);requestAnimationFrame(()=>window.scrollTo(0,0));

let monitorLoading=false;
async function loadLegalMonitor(manual=false){
 const panel=$('legal-monitor');if(!panel||monitorLoading)return;
 if(location.protocol==='file:'){panel.innerHTML='<div class="monitor-copy"><h3>Rechtsänderungs-Monitor</h3><p>Die Berechnungen funktionieren lokal. Den aktuellen EUR-Lex-Prüfstatus zeigt die GitHub-Pages-Version.</p></div>';return}
 monitorLoading=true;panel.setAttribute('aria-busy','true');
 const oldButton=panel.querySelector('.monitor-refresh');if(oldButton){oldButton.disabled=true;oldButton.textContent='Aktualisiere …'}
 if(manual){let loading=panel.querySelector('.monitor-feedback');if(!loading){loading=document.createElement('p');loading.className='monitor-feedback';panel.querySelector('.monitor-copy')?.append(loading)}loading.textContent='Veröffentlichten Prüfstatus laden …'}
 const refresh=document.createElement('button');refresh.type='button';refresh.className='monitor-refresh';refresh.textContent='Status aktualisieren';refresh.addEventListener('click',()=>loadLegalMonitor(true));
 try{
  const response=await fetch('./data/legal-monitor.json',{cache:'no-store'});if(!response.ok)throw new Error('HTTP '+response.status);
  const status=await response.json();panel.classList.toggle('has-alerts',(status.pendingReview||[]).length>0);panel.classList.remove('has-error');panel.replaceChildren();
  const copy=document.createElement('div');copy.className='monitor-copy';const heading=document.createElement('h3');heading.textContent='Rechtsänderungs-Monitor';copy.append(heading);
  const stamp=status.lastSuccessfulCheckAt?new Intl.DateTimeFormat('de-DE',{dateStyle:'medium',timeStyle:'short'}).format(new Date(status.lastSuccessfulCheckAt)):'noch kein erfolgreicher Lauf';
  const pending=status.pendingReview||[];const summary=document.createElement('p');summary.textContent=pending.length?`${pending.length} neue EUR-Lex-Fundstelle${pending.length===1?'':'n'} warten auf fachliche Prüfung.`:`EUR-Lex wird wöchentlich abgefragt. Letzter erfolgreicher Lauf: ${stamp}.`;copy.append(summary);
  if(pending.length){const list=document.createElement('ul');list.className='monitor-list';for(const item of pending){const li=document.createElement('li');const link=document.createElement('a');link.href=item.url;link.target='_blank';link.rel='noopener';link.textContent=`${item.celex}${item.date?' · '+item.date:''} — ${item.title}`;li.append(link);list.append(li)}copy.append(list);const note=document.createElement('p');note.className='monitor-note';note.textContent='Die Rechtswerte werden erst nach fachlicher Prüfung angepasst.';copy.append(note)}
  if(manual){const feedback=document.createElement('p');feedback.className='monitor-feedback';feedback.textContent=`Veröffentlichter Status neu geladen. Letzte EUR-Lex-Abfrage: ${stamp}.`;copy.append(feedback)}
  panel.append(copy,refresh);
 }catch(error){panel.classList.add('has-error');panel.replaceChildren();const copy=document.createElement('div');copy.className='monitor-copy';const heading=document.createElement('h3');heading.textContent='Rechtsänderungs-Monitor';const note=document.createElement('p');note.textContent='Der veröffentlichte Prüfstatus konnte nicht geladen werden.';copy.append(heading,note);if(manual){const feedback=document.createElement('p');feedback.className='monitor-feedback';feedback.textContent='Aktualisierung fehlgeschlagen. Bitte erneut versuchen.';copy.append(feedback)}panel.append(copy,refresh)}
 finally{monitorLoading=false;panel.removeAttribute('aria-busy')}
}
loadLegalMonitor();
