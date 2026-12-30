(() => {
  'use strict';

  const {
    RULES_VERSION,
    assessNewRF,
    assessNewRFOverview,
    assessServiceRF,
    findExceptionHints,
    isCardExceptionEligible,
    isSemiconductorExceptionEligible,
    getLeakAssessment,
    getNewEquipmentRule
  } = globalThis.FGasRules;
  const LEGAL = globalThis.FGasLegal;

  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

  /* ------------------------------------------------------------------ *
   * Daten
   * ------------------------------------------------------------------ */
  const RF = [
    { id: 'open', name: 'Nur Grenzwert anzeigen', gwp: null, group: 'unknown' },
    { id: 'R744', name: 'R744 (CO₂)', gwp: 1, group: 'natural' },
    { id: 'R290', name: 'R290 (Propan)', gwp: 0.02, group: 'natural' },
    { id: 'R717', name: 'R717 (Ammoniak)', gwp: 0, group: 'natural' },
    { id: 'R32', name: 'R32', gwp: 675, group: 'annex1' },
    { id: 'R134a', name: 'R134a', gwp: 1430, group: 'annex1' },
    { id: 'R404A', name: 'R404A', gwp: 3922, group: 'annex1' },
    { id: 'R410A', name: 'R410A', gwp: 2088, group: 'annex1' },
    { id: 'R448A', name: 'R448A', gwp: 1386, group: 'annex1' },
    { id: 'R449A', name: 'R449A', gwp: 1396, group: 'annex1' },
    { id: 'R450A', name: 'R450A', gwp: 601, group: 'annex1' },
    { id: 'R513A', name: 'R513A', gwp: 629, group: 'annex1' },
    { id: 'R515B', name: 'R515B', gwp: 288, group: 'annex1' },
    { id: 'R454B', name: 'R454B', gwp: 465, group: 'annex1' },
    { id: 'R454C', name: 'R454C', gwp: 146, group: 'annex1' },
    { id: 'R455A', name: 'R455A', gwp: 146, group: 'annex1' },
    { id: 'R1234yf', name: 'R1234yf', gwp: 0.501, group: 'annex2' },
    { id: 'R1234ze', name: 'R1234ze(E)', gwp: 1.37, group: 'annex2' },
    { id: 'R1233zd', name: 'R1233zd(E)', gwp: 3.88, group: 'annex2' },
    { id: 'custom', name: 'Benutzerdefiniert …', gwp: null, group: 'custom' }
  ];
  const DEFAULT_RF = { l: 'R449A', s: 'R449A', n: 'open' };

  /** Kältemittel, die im Vergleich pro Technik angezeigt werden. */
  const COMPARE_LISTS = {
    new: {
      refrigeration: [
        'R744',
        'R290',
        'R717',
        'R454C',
        'R455A',
        'R515B',
        'R513A',
        'R450A',
        'R448A',
        'R449A',
        'R134a',
        'R404A'
      ],
      chiller: [
        'R290',
        'R717',
        'R1234ze',
        'R1233zd',
        'R515B',
        'R513A',
        'R450A',
        'R32',
        'R454B',
        'R134a',
        'R448A',
        'R449A',
        'R404A'
      ],
      ac: ['R290', 'R454C', 'R455A', 'R454B', 'R32', 'R410A', 'R134a']
    },
    service: {
      refrigeration: [
        'R744',
        'R290',
        'R717',
        'R454C',
        'R455A',
        'R515B',
        'R513A',
        'R450A',
        'R448A',
        'R449A',
        'R134a',
        'R404A'
      ],
      chiller: [
        'R290',
        'R717',
        'R1234ze',
        'R1233zd',
        'R515B',
        'R513A',
        'R450A',
        'R32',
        'R454B',
        'R134a',
        'R448A',
        'R449A',
        'R404A'
      ],
      ac: ['R290', 'R454C', 'R455A', 'R454B', 'R32', 'R410A', 'R134a', 'R404A']
    }
  };

  const YEAR_MIN = 2025;
  const YEAR_MAX = 2045;
  const currentYear = () => Math.min(YEAR_MAX, Math.max(YEAR_MIN, new Date().getFullYear()));

  /** Zahlenfelder: Beschriftung für Fehlermeldungen und Grenzen. */
  const NUMBER_SPECS = {
    'l-charge': { name: 'Füllmenge', article: 'eine', unit: 'kg', min: 0 },
    'l-gwp': { name: 'GWP-Wert', article: 'einen', min: 0 },
    's-gwp': { name: 'GWP-Wert', article: 'einen', min: 0 },
    'n-gwp': { name: 'GWP-Wert', article: 'einen', min: 0 },
    'n-power': { name: 'Nennleistung', article: 'eine', unit: 'kW', positive: true },
    's-year': { name: 'Jahr', year: true },
    'n-year': { name: 'Jahr', year: true }
  };

  /* ------------------------------------------------------------------ *
   * Hilfsfunktionen
   * ------------------------------------------------------------------ */
  const $ = id => document.getElementById(id);
  const val = id => $(id)?.value;
  const checked = id => !!$(id)?.checked;
  const radio = name => document.querySelector(`input[name="${name}"]:checked`)?.value;
  const fmt = n => new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 }).format(n);
  const rfById = id => RF.find(r => r.id === id);

  /** HTML-Template mit automatischem Escaping aller eingesetzten Werte. */
  const esc = v =>
    String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  class Raw {
    constructor(text) {
      this.text = text;
    }
  }
  const raw = text => new Raw(text);
  const part = v =>
    v instanceof Raw
      ? v.text
      : Array.isArray(v)
        ? v.map(part).join('')
        : v === null || v === undefined || v === false
          ? ''
          : esc(v);
  const h = (strings, ...values) =>
    new Raw(strings.reduce((out, s, i) => out + s + (i < values.length ? part(values[i]) : ''), ''));

  /** Liest das Kältemittel des Präfixes l / s / n. */
  function getRF(prefix) {
    const id = val(`${prefix}-rf`);
    if (id === 'custom') {
      return {
        id: 'custom',
        name: 'Benutzerdefiniert',
        gwp: Number(val(`${prefix}-gwp`)) || 0,
        group: val(`${prefix}-group`)
      };
    }
    return rfById(id);
  }

  function fillSelect(id, selectedId, withOpen) {
    $(id).innerHTML = RF.filter(r => withOpen || r.id !== 'open')
      .map(r => `<option value="${esc(r.id)}"${r.id === selectedId ? ' selected' : ''}>${esc(r.name)}</option>`)
      .join('');
  }

  function rfInfo(prefix) {
    const r = getRF(prefix);
    const el = $(`${prefix}-rf-info`);
    if (!el) return;
    if (!r || r.id === 'open') {
      el.textContent = '';
      return;
    }
    if (prefix === 'l' && r.id === 'custom') {
      el.textContent =
        r.group === 'annex1'
          ? 'Zusammensetzung nicht bestätigt – keine abschließende Bewertung'
          : r.group === 'annex1pure'
            ? '100 % Anhang I (GWP der gesamten Füllung)'
            : r.group === 'annex2'
              ? '100 % Anhang II Gruppe 1'
              : 'nicht fluoriert';
      return;
    }
    if (prefix === 'l' && r.id !== 'custom') {
      const plan = getLeakAssessment({ charge: 1, refrigerant: r });
      if (plan.known && plan.plans.length === 2) {
        el.textContent = `GWP ${fmt(r.gwp)} · Gemisch: Anhang I und Anhang II Gruppe 1`;
        return;
      }
    }
    el.textContent =
      r.group === 'natural'
        ? `nicht fluoriert · GWP ${fmt(r.gwp)}`
        : `GWP ${fmt(r.gwp)} · ${r.group === 'annex2' ? 'Anhang II Gruppe 1' : 'Anhang-I-haltig / CO₂-Äquivalent relevant'}`;
  }

  function showCustom(prefix) {
    $(`${prefix}-custom`)?.classList.toggle('hidden', val(`${prefix}-rf`) !== 'custom');
    rfInfo(prefix);
  }

  /* ------------------------------------------------------------------ *
   * Eingabe-Validierung (Fehler am Feld, Dezimalwerte erlaubt)
   * ------------------------------------------------------------------ */
  /** Liefert eine Fehlermeldung oder null. */
  function validateNumber(id) {
    const spec = NUMBER_SPECS[id];
    const el = $(id);
    const unit = spec.unit ? ` ${spec.unit}` : '';
    if (el.validity.badInput || el.value.trim() === '' || !Number.isFinite(el.valueAsNumber)) {
      return spec.year
        ? `Bitte ein ganzzahliges Jahr zwischen ${YEAR_MIN} und ${YEAR_MAX} angeben.`
        : `Bitte ${spec.article} ${spec.name} als Zahl eingeben.`;
    }
    const n = el.valueAsNumber;
    if (spec.year) {
      return Number.isInteger(n) && n >= YEAR_MIN && n <= YEAR_MAX
        ? null
        : `Bitte ein ganzzahliges Jahr zwischen ${YEAR_MIN} und ${YEAR_MAX} angeben.`;
    }
    if (spec.positive) return n > 0 ? null : `Die ${spec.name} muss größer als 0${unit} sein.`;
    return n >= spec.min ? null : `Die ${spec.name} darf nicht negativ sein (mindestens ${spec.min}${unit}).`;
  }

  const numberValue = id => $(id).valueAsNumber;
  const yearValue = id => {
    const n = $(id).valueAsNumber;
    return Number.isInteger(n) && n >= YEAR_MIN && n <= YEAR_MAX ? n : currentYear();
  };

  function collectErrors(ids) {
    const errors = {};
    for (const id of ids) {
      const message = validateNumber(id);
      if (message) errors[id] = message;
    }
    return errors;
  }

  /* ------------------------------------------------------------------ *
   * Rechtsquellen (aus data/legal-sources.json, generiert in js/legal-data.js)
   * ------------------------------------------------------------------ */
  const formatIsoDate = iso => iso.split('-').reverse().join('.');
  const pdfLink = page => `${LEGAL.legalBasis.pdfUrl}#page=${page}`;

  function legalRef(key) {
    const ref = LEGAL.references[key];
    return {
      label: ref.label,
      href: ref.href || pdfLink(ref.page),
      meta:
        ref.meta ||
        (ref.page
          ? `Amtliches PDF · ca. Seite ${ref.page} von ${LEGAL.legalBasis.pdfPages}`
          : 'Amtliches EUR-Lex-Dokument')
    };
  }

  function exceptionRef(id, scope) {
    const e = LEGAL.exceptions.find(x => x.id === id);
    return {
      label: e.label,
      href: e.pdfUrl,
      meta: `${scope} · ${formatIsoDate(e.appliesFrom)}–${formatIsoDate(e.appliesUntil)}`
    };
  }

  function sourcesBlock(extra, refs) {
    const cards = refs.map(
      r =>
        h`<a class="source-card" href="${r.href}" target="_blank" rel="noopener"><b>${r.label}</b><small>${r.meta}</small></a>`
    );
    const linkNote = h`<div class="source-note">
      <b>Hinweis zu den Links:</b> Die PDF-Links verweisen auf die ungefähre Seite im amtlichen Ausgangstext. Nicht
      jeder PDF-Viewer (z. B. iOS Safari) springt auf die Seite. Da VO (EU) 2024/573 berichtigt wurde, ist für den
      aktuellen Wortlaut zusätzlich die konsolidierte EUR-Lex-Fassung verlinkt.
    </div>`;
    const links = h`<p>
      <a class="source" href="${LEGAL.legalBasis.consolidatedUrl}" target="_blank" rel="noopener">Aktuelle konsolidierte Fassung – EUR-Lex</a>
      <a class="source" href="${LEGAL.legalBasis.commissionUrl}" target="_blank" rel="noopener">EU-Kommission – F-Gase</a>
    </p>`;
    const footnote = h`<p class="footnote">
      Technische Vorprüfung. Sicherheitsnormen, Herstellerfreigaben, nationale Vorschriften und konkrete
      Ausnahmetatbestände sind projektbezogen separat zu prüfen.
    </p>`;
    return h`<div class="more"><details data-key="sources">
      <summary>Erweiterte Informationen &amp; Rechtsgrundlagen</summary>
      <div class="morebody">
        ${extra}${cards.length ? h`<div class="source-grid">${cards}</div>` : ''}
        ${linkNote}${links}${footnote}
      </div>
    </details></div>`;
  }

  /* ------------------------------------------------------------------ *
   * Ergebnis-Bausteine
   * ------------------------------------------------------------------ */
  const fact = (label, value) => h`<div class="fact"><small>${label}</small><b>${value}</b></div>`;
  const facts = items => h`<div class="facts">${items.map(([l, v]) => fact(l, v))}</div>`;
  const core = (variant, content) => h`<div class="core${variant ? ` ${variant}` : ''}">${content}</div>`;
  const coreClass = cls => (cls === 'bad' ? 'badcore' : cls === 'warn' ? 'warncore' : '');

  /** Rendert ein Ergebnis-Objekt `view` als HTML. */
  function resultHtml(view) {
    return h`<div class="resultbox result-${view.cls}"><span class="status ${view.cls}">${view.status}</span><div class="answer${
      view.title.length > 34 ? ' smallanswer' : ''
    }">${view.title}</div><p class="explain">${view.explain}</p>${view.body}${view.details}</div>`.text;
  }

  function comparison({ ids, assess, selectedId, note, selectId }) {
    const cards = ids.map(id => {
      const r = rfById(id);
      const a = assess(r);
      const selected = id === selectedId;
      return h`<button type="button" class="rf-candidate rf-${a.cls}${selected ? ' rf-selected' : ''}" data-rf="${id}" data-select="${selectId}" aria-pressed="${selected}" title="${a.reason}"><b>${r.name}</b><small>GWP ${fmt(r.gwp)} · ${a.label}${selected ? ' · gewählt' : ''}</small><span class="sr-only">Begründung: ${a.reason}</span></button>`;
    });
    return h`<details class="rf-suggest" data-key="compare"><summary>Weitere Kältemittel vergleichen (${ids.length})</summary><div class="rf-suggest-body"><div class="rf-legend"><span class="lg-ok"><i></i>zulässig</span><span class="lg-warn"><i></i>bedingt zulässig</span><span class="lg-bad"><i></i>nicht zulässig</span></div><div class="rf-grid">${cards}</div><div class="rf-note">${note} Ein Tipp auf ein Kältemittel übernimmt es als Auswahl und zeigt die Begründung im Ergebnis. Technische Eignung bleibt separat zu prüfen.</div></div></details>`;
  }

  /* ------------------------------------------------------------------ *
   * Dichtheitsprüfung (Art. 5 / 6)
   * ------------------------------------------------------------------ */
  function updateLeakFields() {
    showCustom('l');
    $('l-gwp').parentElement.classList.toggle('hidden', val('l-group') !== 'annex1pure');
    const hermetic = checked('l-hermetic');
    const residential = $('l-residential');
    residential.disabled = !hermetic;
    if (!hermetic) residential.checked = false;
  }

  function computeLeak() {
    const r = getRF('l');
    const ids = ['l-charge'];
    if (r?.id === 'custom' && r.group === 'annex1pure') ids.push('l-gwp');
    const errors = collectErrors(ids);
    if (Object.keys(errors).length) return { errors };

    const charge = numberValue('l-charge');
    const detection = radio('l-det') === 'yes';
    const hermetic = checked('l-hermetic');
    const residential = checked('l-residential');
    const numeric = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 8 });
    const leakFacts = [
      ['Kältemittel', r.id === 'custom' && r.group !== 'annex1pure' ? r.name : `${r.name} · GWP ${fmt(r.gwp)}`],
      ['Füllmenge', `${numeric.format(charge)} kg`]
    ];
    let title,
      explain,
      status = 'Ergebnis',
      cls = 'info',
      warning = '';
    const plan = getLeakAssessment({ charge, refrigerant: r, hermetic, residential, detection });
    const groupLabel = p => (p.group === 'annex1' ? 'Anhang I' : 'Anhang II Gruppe 1');
    // Das Band zeigt ausdrücklich die Seite des Grenzwerts, auch wenn die
    // gerundete Zahl optisch auf dem Grenzwert liegt.
    const band = p => {
      const thresholds = [p.low, p.mid, p.high, ...(hermetic ? [p.group === 'annex1' ? 10 : 2] : [])].sort(
        (a, b) => a - b
      );
      const upper = thresholds.find(t => p.metric < t);
      const lower = thresholds.filter(t => p.metric >= t).at(-1);
      return [lower === undefined ? '' : `≥ ${fmt(lower)}`, upper === undefined ? '' : `< ${fmt(upper)}`]
        .filter(Boolean)
        .join(' / ');
    };

    if (!plan.known) {
      title = 'Keine Bewertung möglich';
      cls = 'warn';
      status = 'Zusammensetzung ungeklärt';
      explain =
        'Für Art. 5/6 sind die Anteile und GWP der Anhang-I-Stoffe sowie die Masse der Anhang-II-Gruppe-1-Stoffe erforderlich. Ein Gesamt-GWP allein genügt bei einem unbekannten Gemisch nicht.';
    } else if (!plan.plans.length) {
      title = 'Keine F-Gas-Dichtheitskontrolle';
      cls = 'ok';
      status = 'nicht betroffen';
      explain = `${r.name} ist kein fluoriertes Treibhausgas. Die Prüfintervalle aus Art. 5 VO (EU) 2024/573 greifen hierfür nicht.`;
    } else {
      if (r.id !== 'custom' && plan.plans.length > 1) {
        leakFacts.push(['Gesamt-CO₂e (tabellierter GWP, nur Information)', `${fmt((charge * r.gwp) / 1000)} t CO₂e`]);
      }
      for (const p of plan.plans) {
        leakFacts.push([`Bewertungsmenge ${groupLabel(p)}`, `${numeric.format(p.metric)} ${p.unit} (${band(p)})`]);
      }
      if (plan.plans.length > 1 || residential)
        leakFacts.push([
          'F-Gas-Masse gesamt',
          `${numeric.format(plan.fluorinatedKg)} kg${residential ? (plan.fluorinatedKg < 3 ? ' (< 3)' : ' (≥ 3)') : ''}`
        ]);
      if (!plan.required) {
        title = 'Keine regelmäßige Pflicht';
        cls = 'ok';
        status = plan.exempt ? 'unter Ausnahme' : 'unter Mengenschwelle';
        explain = plan.exempt
          ? 'Die hermetisch geschlossene und gekennzeichnete Anlage erfüllt die einschlägigen Ausnahmegrenzen für alle betroffenen Stoffgruppen.'
          : 'Alle betroffenen Stoffgruppen liegen unter ihren jeweiligen Mengenschwellen.';
      } else {
        title = `alle ${plan.interval} Monate`;
        cls = 'info';
        status = 'Dichtheitsprüfung';
        explain = `Maßgeblich ist das kürzeste erforderliche Intervall der betroffenen Stoffgruppen: ${plan.baseInterval} Monate${detection ? `; mit Leckage-Erkennung ${plan.interval} Monate` : ''}.`;
      }
      if (plan.mandatoryDetection && !detection) {
        cls = 'warn';
        const limits = plan.plans
          .filter(p => p.mandatoryDetection)
          .map(p => `${fmt(p.high)} ${p.unit}`)
          .join(' / ');
        warning = core(
          'warncore',
          h`<p><b>Leckage-Erkennungssystem vorgeschrieben.</b></p><p>Art. 6: Schwelle erreicht (${limits}). Mit System beträgt das Kontrollintervall, soweit erforderlich, ${plan.baseInterval === null ? 'projektbezogen prüfen' : plan.baseInterval * 2 + ' Monate'}.</p>`
        );
      }
    }
    leakFacts.push(
      ['Leckage-Erkennungssystem', detection ? 'ja' : 'nein'],
      ['Hermetisch', hermetic ? (residential ? 'ja, gekennzeichnet · Wohngebäude' : 'ja, gekennzeichnet') : 'nein']
    );
    const body = [facts(leakFacts), warning];
    const detail = h`<p><b>Schwellen:</b> Anhang I: ab 5 / 50 / 500 t CO₂e → 12 / 6 / 3 Monate. Mit Leckage-Erkennung: 24 / 12 / 6 Monate. Anhang II Gruppe 1: ab 1 / 10 / 100 kg mit denselben Intervallen.</p><p>Gemische: Anhang-I-CO₂e aus den GWP der enthaltenen Anhang-I-Stoffe; Anhang-II-Gruppe-1-Masse separat. Das strengere erforderliche Intervall gilt. Hermetisch und gekennzeichnet: unter 10 t CO₂e bzw. unter 2 kg je Gruppe. In Wohngebäuden zusätzlich unter 3 kg fluorierte Gase insgesamt. Kein Ersatz für die projektbezogene Prüfung der Voraussetzungen.</p>`;
    return {
      view: {
        status,
        cls,
        title,
        explain,
        body: raw(part(body)),
        details: sourcesBlock(detail, [
          legalRef('leakArt5'),
          legalRef('leakArt6'),
          legalRef('ubaLeak'),
          legalRef('ubaComposition')
        ])
      }
    };
  }

  /* ------------------------------------------------------------------ *
   * Service (Art. 13)
   * ------------------------------------------------------------------ */
  const SERVICE_TIMELINES = {
    ac: [
      ['2026', 'GWP ≥2.500: Frischware für Klima/WP verboten; reclaimed/recycled noch zulässig.'],
      ['2032', 'GWP ≥2.500: auch die reclaimed/recycled-Ausnahme endet.']
    ],
    chiller: [
      ['2025', 'GWP ≥2.500: Frischware bei Kälteanlagen einschließlich Chiller verboten.'],
      ['2030', 'GWP ≥2.500: reclaimed/recycled-Ausnahme endet.'],
      ['2032', 'Die zusätzliche 750er-Servicegrenze gilt ausdrücklich nicht für Chiller.']
    ],
    refrigeration: [
      ['2025', 'GWP ≥2.500: Frischware für jede Kälteanlage verboten.'],
      ['2030', 'GWP ≥2.500: auch reclaimed/recycled nicht mehr zulässig.'],
      ['2032', 'Stationäre Kälte außer Chiller: GWP ≥750 nur noch reclaimed/recycled; Frischware verboten.']
    ]
  };
  const timelineHtml = entries =>
    h`<div class="timeline">${entries.map(([when, text]) => h`<div class="mile"><b>${when}</b><span>${text}</span></div>`)}</div>`;

  const SERVICE_LABELS = {
    app: { refrigeration: 'stationäre Kälte', chiller: 'Chiller', ac: 'Klima / WP' },
    source: { virgin: 'Frischware', reclaimed: 'reclaimed', recycled: 'recycled', none: 'keine' }
  };

  function updateServiceFields() {
    showCustom('s');
    const app = val('s-app');
    $('s-nuclear-wrap').classList.toggle('hidden', app !== 'refrigeration');
    $('s-below50-wrap').classList.toggle('hidden', app === 'ac');
  }

  function computeService() {
    const r = getRF('s');
    const ids = ['s-year'];
    if (r?.id === 'custom' && r.group !== 'natural') ids.push('s-gwp');
    const errors = collectErrors(ids);
    if (Object.keys(errors).length) return { errors };

    const y = yearValue('s-year');
    const app = val('s-app');
    const src = val('s-source');
    const below = checked('s-below50');
    const nuclear = checked('s-nuclear');
    const a = assessServiceRF(app, y, r, src, below, nuclear);
    const title = a.legal
      ? a.conditional
        ? 'Zulässig mit Bedingung'
        : 'Service zulässig'
      : 'Nachfüllen nicht zulässig';
    const status = a.legal ? (a.conditional ? 'bedingt zulässig' : 'zulässig') : 'nicht zulässig';
    const body = [
      facts([
        ['Anwendung', SERVICE_LABELS.app[app]],
        ['Kältemittel', `${r.name} · GWP ${fmt(r.gwp)}`],
        ['Jahr', String(y)],
        ['Nachfüllung', SERVICE_LABELS.source[src]]
      ]),
      core(coreClass(a.cls), h`<p><b>${a.why}</b></p>${timelineHtml(SERVICE_TIMELINES[app])}`),
      comparison({
        ids: COMPARE_LISTS.service[app],
        assess: rf => {
          const x = assessServiceRF(app, y, rf, src, below, nuclear);
          return { cls: x.cls, label: x.label, reason: x.why };
        },
        selectedId: r.id,
        selectId: 's-rf',
        note: 'Bewertung passend zu Jahr, Anwendung und gewählter Nachfüllart. Bei „kein Kältemittel wird nachgefüllt“ werden die Art.-13-Nachfüllverbote nicht ausgelöst.'
      })
    ];
    const detail = h`<p><b>Art. 13 Abs. 3:</b> Seit 2025 GWP ≥2.500 bei jeder Kälteanlage verboten; reclaimed/recycled nur bis 01.01.2030 ausgenommen.</p>
      <p><b>Art. 13 Abs. 4:</b> Bei Klima/WP gilt die GWP-2.500-Grenze ab 2026 für in Anhang I gelistete F-Gase; reclaimed/recycled-Ausnahme bis 01.01.2032.</p>
      <p><b>Art. 13 Abs. 5:</b> Ab 2032 stationäre Kälte außer Chiller GWP ≥750 verboten; reclaimed/recycled bleibt für diese 750er-Regel ausgenommen. Ein bereits strengeres ≥2.500-Verbot bleibt bestehen.</p>
      <p><b>Nicht abgebildet:</b> Über die −50-°C-Produktkühlung und Kernkraftwerke hinausgehende Ausnahmen des Art. 13 (z. B. für militärische Ausrüstung) sowie mögliche Mengenschwellen werden von dieser Vorprüfung nicht ausgewertet und sind am konsolidierten Wortlaut gesondert zu prüfen.</p>`;
    return {
      view: {
        status,
        cls: a.cls,
        title,
        explain: a.why,
        body: raw(part(body)),
        details: sourcesBlock(detail, [legalRef('serviceArt13a'), legalRef('serviceArt13b')])
      }
    };
  }

  /* ------------------------------------------------------------------ *
   * Neuanlage (Anhang IV)
   * ------------------------------------------------------------------ */
  const newPowerRequired = () => {
    const sys = val('n-system');
    return sys === 'chiller' || sys === 'ac' || (sys === 'refrigeration' && val('n-ref-type') === 'multipack');
  };

  function updateNewFields() {
    showCustom('n');
    const sys = val('n-system');
    const refType = val('n-ref-type');
    const acType = val('n-ac-type');
    const power = Number.isFinite(numberValue('n-power')) ? numberValue('n-power') : 0;
    const y = yearValue('n-year');
    const below50 = checked('n-below50');
    const show = (id, visible) => $(id).classList.toggle('hidden', !visible);
    show('n-ref-type-wrap', sys === 'refrigeration');
    show('n-ac-type-wrap', sys === 'ac');
    show('n-power-wrap', newPowerRequired());
    show('n-cascade-wrap', sys === 'refrigeration' && refType === 'multipack');
    show('n-split-kind-wrap', sys === 'ac' && acType === 'split' && power <= 12);
    show('n-monosplit-wrap', sys === 'ac' && acType === 'split');
    show('n-below50-wrap', sys !== 'ac');
    show('n-card-wrap', isCardExceptionEligible({ year: y, system: sys, acType, power }));
    show('n-semiconductor-wrap', isSemiconductorExceptionEligible({ year: y, system: sys, power, below50 }));
  }

  /** true = Mono-Split <3 kg, false = andere Split-Anlage, null = noch nicht angegeben. */
  const monoSplitValue = () => {
    const value = val('n-monosplit');
    return value === 'unknown' ? null : value === '1';
  };

  function readNewRule() {
    return getNewEquipmentRule({
      year: yearValue('n-year'),
      system: val('n-system'),
      refType: val('n-ref-type'),
      acType: val('n-ac-type'),
      power: Number.isFinite(numberValue('n-power')) ? numberValue('n-power') : 0,
      splitKind: val('n-split-kind'),
      cascade: radio('n-cascade') === 'yes',
      monoSplit: monoSplitValue(),
      below50: checked('n-below50'),
      safety: checked('n-safety'),
      card: checked('n-card'),
      semiconductor: checked('n-semiconductor')
    });
  }

  function computeNew() {
    const r = getRF('n');
    const ids = ['n-year'];
    if (newPowerRequired()) ids.push('n-power');
    if (r?.id === 'custom' && r.group !== 'natural') ids.push('n-gwp');
    const errors = collectErrors(ids);
    if (Object.keys(errors).length) return { errors };

    const rule = readNewRule();
    const sys = rule.system;
    const hasRF = !!r && r.id !== 'open';
    let title = rule.tag;
    let cls = rule.noFgas ? 'warn' : rule.limit !== null ? 'info' : 'ok';
    let status = `Ziel für ${rule.year}`;
    if (rule.safety && !(rule.monoSplitRestriction && rule.onlyAnnex1)) {
      title = rule.fallback
        ? `Regel: ${rule.tag} · Sicherheit ggf. <${rule.fallback}`
        : `Regel: ${rule.tag} · Sicherheitsausnahme prüfen`;
      cls = 'warn';
    }
    let explain = rule.noFgas
      ? 'Für diese Kategorie ist ab dem gewählten Jahr grundsätzlich auf nicht fluorierte Kältemittel umzustellen.'
      : rule.limit !== null
        ? `Die relevante GWP-Grenze ist kleiner als ${fmt(rule.limit)}${rule.onlyAnnex1 ? ' für die bezeichnete Anhang-I-Regel' : ''}.`
        : 'Für diese Anlagenkategorie greift im gewählten Jahr keine weitere allgemeine GWP-Obergrenze aus der ausgewerteten Anhang-IV-Zeile.';
    if (!hasRF && rule.monoSplitOpen && rule.limit === null && !rule.noFgas) {
      title = 'Bauart angeben';
      cls = 'warn';
      explain =
        'Für Mono-Split mit weniger als 3 kg Anhang-I-F-Gas gilt seit 2025 GWP <750 (Nr. 9a). Für andere Split-Anlagen greift im gewählten Jahr keine GWP-Obergrenze.';
    }
    let assessment = null;
    if (hasRF) {
      assessment = assessNewRF(rule, r);
      cls = assessment.cls;
      status = assessment.label;
      title = `${r.name}: ${assessment.label}`;
      explain = assessment.reason;
    }
    // Nr. 9a kennt keine dieser Ausnahmen; bei zulässigen oder bereits gewählten Ausnahmen ist der Hinweis unnötig.
    const query = {
      year: rule.year,
      system: sys,
      refType: val('n-ref-type'),
      acType: val('n-ac-type'),
      splitKind: val('n-split-kind'),
      power: rule.power
    };
    const showHints =
      assessment?.cls !== 'ok' &&
      !rule.cardException &&
      !rule.semiconductorException &&
      !(rule.monoSplitRestriction && hasRF && r.gwp >= 750);
    const hints = showHints ? findExceptionHints(query, LEGAL.exceptions) : [];
    const cardOption = showHints && isCardExceptionEligible(query);
    const hasHints = hints.length > 0 || cardOption;
    if (hasHints && assessment?.cls === 'bad') explain += ' Befristete Ausnahmen für bestimmte Geräte: siehe unten.';

    const factItems = [
      ['Anwendungsfall', rule.scope],
      ['Maßgebliche Regel', rule.tag]
    ];
    if (hasRF) factItems.push(['Kältemittel', `${r.name} · GWP ${fmt(r.gwp)}`]);
    factItems.push(['Rechtsgrundlage', rule.basis]);

    const rfCheck = assessment
      ? core(
          coreClass(assessment.cls),
          h`<p><b>${r.name} · GWP ${fmt(r.gwp)} → ${assessment.label}</b></p><p>${assessment.reason}</p>`
        )
      : '';
    const ruleNote = rule.note ? core('', h`<p><b>Hinweis zur Einordnung</b></p><p>${rule.note}</p>`) : '';
    let exceptionNote = '';
    if (!hasRF && rule.cardException) {
      exceptionNote = core(
        'warncore',
        h`<p><b>Ausnahme für CARD gewählt</b></p><p>Die Ausnahme gilt nur für die in VO (EU) 2026/1975 genannten Druckluft-Kältetrockner von 2027 bis 2030 und setzt die Kennzeichnung nach Artikel 12 voraus.</p>`
      );
    } else if (!hasRF && rule.semiconductorException) {
      exceptionNote = core(
        'warncore',
        h`<p><b>Ausnahme für Halbleiter-Chiller gewählt</b></p><p>Die Ausnahme gilt nur für bestimmte Chiller in der Halbleiterfertigung von 2027 bis 2029 und setzt die Kennzeichnung nach Artikel 12 voraus.</p>`
      );
    }
    const hintNote = hasHints
      ? core('warncore', [
          h`<p><b>Befristete Ausnahmen für bestimmte Geräte</b></p>`,
          hints.length
            ? h`<p>Im Ergebnis nicht berücksichtigt. Trifft einer dieser Fälle zu, ist das Inverkehrbringen trotz der GWP-Grenze erlaubt, sofern das Gerät nach Art. 12 Abs. 2 gekennzeichnet ist:</p><ul class="hint-list">${hints.map(
                hint =>
                  h`<li><b>${hint.exception.title}</b> (bis ${formatIsoDate(hint.until)})<span>${hint.condition}</span><a href="${hint.exception.pdfUrl}" target="_blank" rel="noopener">${hint.exception.label.split(' – ').pop()}</a></li>`
              )}</ul>`
            : '',
          cardOption
            ? h`<p class="hint-option"><b>Druckluft-Kältetrockner?</b> Dafür gibt es eine eigene Option unter „Erweiterte Angaben / Ausnahmen“.</p>`
            : ''
        ])
      : '';
    const timeline = core(
      '',
      h`<p><b>Relevante Stufen</b></p>${timelineHtml(rule.timeline.map(x => [x.when, x.text]))}`
    );
    const compare = comparison({
      ids: COMPARE_LISTS.new[sys],
      assess: rf => assessNewRFOverview(rule, rf),
      selectedId: hasRF ? r.id : 'open',
      selectId: 'n-rf',
      note: 'Grün = zulässig. Gelb = bedingt zulässig, z. B. wegen späterer Verschärfung oder Sonderregel. Rot = im gewählten Jahr nicht zulässig.'
    });

    const isSplit = sys === 'ac' && val('n-ac-type') === 'split';
    const detail = h`<p><b>40 kW:</b> Nur relevant für mehrteilige zentralisierte Kälteanlagen für „commercial use“ (Einzelhandel/Food-Service). Bei ≥40 kW gilt für Anhang-I-F-Gase seit 2022 GWP &lt;150; im Kaskaden-Primärkreis &lt;1.500.</p>
      <p><b>Chiller:</b> Eigene 12-kW-Grenze: ab 2027 ≤12 kW &lt;150, &gt;12 kW &lt;750; ab 2032 ≤12 kW grundsätzlich ohne F-Gas.</p>
      <p><b>Klima/WP:</b> Self-contained und Split haben getrennte Zeitpläne; bei Split sind 12 kW sowie Luft/Wasser vs. Luft/Luft relevant.</p>
      ${
        isSplit
          ? h`<p><b>Ausfuhrgenehmigung (EU) 2026/2702:</b> ${LEGAL.references.exportHeatPumps20262702.note}</p>`
          : ''
      }`;
    const refs =
      sys === 'refrigeration'
        ? [legalRef('annexIVRefrigeration')]
        : sys === 'chiller'
          ? [
              legalRef('annexIVChiller'),
              legalRef('corrigendumChiller'),
              exceptionRef('semiconductor', 'Nur bestimmte Halbleiter-Anwendungen'),
              exceptionRef('card', 'Nur CARDs ≤12 kW')
            ]
          : val('n-ac-type') === 'self'
            ? [legalRef('annexIVAcSelf'), exceptionRef('card', 'Nur self-contained CARDs ≤50 kW')]
            : [legalRef('annexIVAcSplit'), legalRef('exportArt22'), legalRef('exportHeatPumps20262702')];

    return {
      view: {
        status,
        cls,
        title,
        explain,
        body: raw(part([facts(factItems), rfCheck, hintNote, ruleNote, exceptionNote, timeline, compare])),
        details: sourcesBlock(detail, refs)
      }
    };
  }

  /* ------------------------------------------------------------------ *
   * Routen-Konfiguration: Felder, URL-Parameter, Berechnung
   * ------------------------------------------------------------------ */
  const ROUTES = {
    leak: {
      container: 'leak-result',
      prepare: updateLeakFields,
      compute: computeLeak,
      title: 'Häufigkeit Dichtheitsprüfung (Art. 5 / 6)',
      params: {
        rf: 'l-rf',
        charge: 'l-charge',
        det: 'name:l-det',
        herm: 'l-hermetic',
        res: 'l-residential',
        gwp: 'l-gwp',
        grp: 'l-group'
      }
    },
    service: {
      container: 'service-result',
      prepare: updateServiceFields,
      compute: computeService,
      title: 'Service an Bestandsanlagen (Art. 13)',
      params: {
        year: 's-year',
        app: 's-app',
        rf: 's-rf',
        src: 's-source',
        gwp: 's-gwp',
        grp: 's-group',
        b50: 's-below50',
        nuc: 's-nuclear'
      }
    },
    new: {
      container: 'new-result',
      prepare: updateNewFields,
      compute: computeNew,
      title: 'Neuanlage / Inverkehrbringen (Anhang IV)',
      params: {
        year: 'n-year',
        sys: 'n-system',
        rt: 'n-ref-type',
        at: 'n-ac-type',
        power: 'n-power',
        sk: 'n-split-kind',
        casc: 'name:n-cascade',
        rf: 'n-rf',
        gwp: 'n-gwp',
        grp: 'n-group',
        safe: 'n-safety',
        b50: 'n-below50',
        mono: 'n-monosplit',
        card: 'n-card',
        semi: 'n-semiconductor'
      }
    }
  };
  const ROUTE_NAMES = Object.keys(ROUTES);
  const DEFAULT_ROUTE = 'leak';
  let activeRoute = DEFAULT_ROUTE;

  const state = Object.fromEntries(
    ROUTE_NAMES.map(name => [
      name,
      { lastHtml: '', openKeys: new Set(), shownErrors: new Set(), hasResult: false, view: null }
    ])
  );

  /* -- Ergebnisanzeige --------------------------------------------- */
  let announceTimer = null;
  let lastAnnouncement = '';
  function announce(text) {
    clearTimeout(announceTimer);
    announceTimer = setTimeout(() => {
      if (text === lastAnnouncement) return;
      lastAnnouncement = text;
      $('live-status').textContent = text;
    }, 600);
  }

  function clearFieldErrors(name, keep = new Set()) {
    for (const id of state[name].shownErrors) {
      if (keep.has(id)) continue;
      const el = $(id);
      el.removeAttribute('aria-invalid');
      el.classList.remove('invalid');
      const box = $(`${id}-error`);
      if (box) {
        box.hidden = true;
        box.textContent = '';
      }
      state[name].shownErrors.delete(id);
    }
  }

  function showFieldErrors(name, errors) {
    for (const [id, message] of Object.entries(errors)) {
      const el = $(id);
      el.setAttribute('aria-invalid', 'true');
      el.classList.add('invalid');
      const box = $(`${id}-error`);
      if (box) {
        box.hidden = false;
        box.textContent = message;
      }
      state[name].shownErrors.add(id);
    }
  }

  function renderView(name, view) {
    const s = state[name];
    const container = $(ROUTES[name].container);
    const markup = resultHtml(view);
    if (markup !== s.lastHtml) {
      container.innerHTML = markup;
      s.lastHtml = markup;
      container.querySelectorAll('details[data-key]').forEach(d => {
        d.open = s.openKeys.has(d.dataset.key);
      });
    }
    s.hasResult = true;
    s.view = view;
    container.classList.remove('is-stale');
    $(`${name}-stale`).hidden = true;
  }

  function renderPlaceholder(name) {
    const s = state[name];
    const markup = resultHtml({
      cls: 'info',
      status: 'Eingabe prüfen',
      title: 'Noch kein Ergebnis',
      explain: 'Bitte die markierten Felder korrigieren.',
      body: raw(''),
      details: raw('')
    });
    if (markup !== s.lastHtml) {
      $(ROUTES[name].container).innerHTML = markup;
      s.lastHtml = markup;
    }
    s.view = null;
  }

  /**
   * Berechnet eine Route neu. Fehlermeldungen erscheinen erst beim Verlassen
   * des Feldes (`commit`), während der Eingabe bleibt das letzte gültige
   * Ergebnis (abgedunkelt) stehen.
   */
  function update(name, { commit = false } = {}) {
    const cfg = ROUTES[name];
    const s = state[name];
    cfg.prepare();
    const result = cfg.compute();
    const container = $(cfg.container);
    if (result.errors) {
      const ids = new Set(Object.keys(result.errors));
      clearFieldErrors(name, commit ? new Set() : ids);
      if (commit) showFieldErrors(name, result.errors);
      if (s.hasResult) {
        container.classList.add('is-stale');
        $(`${name}-stale`).hidden = !commit;
      } else {
        renderPlaceholder(name);
      }
      if (commit) announce(`Eingabe prüfen: ${Object.values(result.errors)[0]}`);
      if (name === activeRoute) updateResultBar();
      return;
    }
    clearFieldErrors(name);
    renderView(name, result.view);
    if (name === activeRoute) {
      announce(`${result.view.status}: ${result.view.title}`);
      updateResultBar();
      scheduleHashUpdate();
    }
  }

  // Geöffnete <details> merken, damit sie beim Neuzeichnen offen bleiben.
  ROUTE_NAMES.forEach(name => {
    $(ROUTES[name].container).addEventListener(
      'toggle',
      event => {
        const key = event.target.dataset?.key;
        if (!key) return;
        const keys = state[name].openKeys;
        if (event.target.open) keys.add(key);
        else keys.delete(key);
      },
      true
    );
  });

  // Kältemittel-Vergleich: Tipp übernimmt das Kältemittel.
  document.addEventListener('click', event => {
    const button = event.target.closest('button.rf-candidate');
    if (!button) return;
    const select = $(button.dataset.select);
    if (select.value === button.dataset.rf) return;
    select.value = button.dataset.rf;
    update(activeRoute, { commit: true });
    // Das Ergebnis wurde neu gezeichnet: Fokus auf dieselbe Schaltfläche zurücksetzen.
    $(ROUTES[activeRoute].container).querySelector(`[data-rf="${button.dataset.rf}"]`)?.focus();
  });

  /* -- Mobile Ergebnisleiste --------------------------------------- */
  const resultVisible = {};
  function updateResultBar() {
    const bar = $('result-bar');
    const view = state[activeRoute].view;
    if (!view) {
      bar.hidden = true;
      return;
    }
    $('result-bar-status').className = `status ${view.cls}`;
    $('result-bar-status').textContent = view.status;
    $('result-bar-title').textContent = view.title;
    bar.hidden = !!resultVisible[activeRoute];
  }
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      entries => {
        for (const entry of entries) resultVisible[entry.target.dataset.route] = entry.intersectionRatio > 0.15;
        updateResultBar();
      },
      { threshold: [0, 0.15, 0.5] }
    );
    ROUTE_NAMES.forEach(name => {
      const panel = $(ROUTES[name].container).closest('.result');
      panel.dataset.route = name;
      observer.observe(panel);
    });
  }
  $('result-bar').addEventListener('click', () => {
    $(ROUTES[activeRoute].container)
      .closest('.result')
      .scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
  });

  /* ------------------------------------------------------------------ *
   * Navigation (Tabs)
   * ------------------------------------------------------------------ */
  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function route(name, { scroll = false, focus = false } = {}) {
    const next = ROUTES[name] ? name : DEFAULT_ROUTE;
    activeRoute = next;
    document.querySelectorAll('.route').forEach(tab => {
      const active = tab.dataset.route === next;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      if (active && focus) tab.focus();
    });
    document.querySelectorAll('.workspace').forEach(ws => {
      ws.hidden = ws.id !== `ws-${next}`;
    });
    update(next);
    if (scroll) {
      setTimeout(
        () => $(`ws-${next}`).scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' }),
        20
      );
    }
    scheduleHashUpdate();
  }

  document.querySelectorAll('.route').forEach((tab, index, tabs) => {
    tab.addEventListener('click', () => route(tab.dataset.route, { scroll: true }));
    tab.addEventListener('keydown', event => {
      const keys = { ArrowRight: 1, ArrowLeft: -1 };
      let target = null;
      if (event.key in keys) target = tabs[(index + keys[event.key] + tabs.length) % tabs.length];
      else if (event.key === 'Home') target = tabs[0];
      else if (event.key === 'End') target = tabs[tabs.length - 1];
      if (!target) return;
      event.preventDefault();
      route(target.dataset.route, { focus: true });
    });
  });

  /* ------------------------------------------------------------------ *
   * Zustand in der URL (Deep Links)
   * ------------------------------------------------------------------ */
  function fieldElements(spec) {
    return spec.startsWith('name:') ? [...document.querySelectorAll(`input[name="${spec.slice(5)}"]`)] : [$(spec)];
  }

  function readField(spec) {
    const els = fieldElements(spec);
    if (els[0].type === 'radio') return els.find(e => e.checked)?.value ?? '';
    if (els[0].type === 'checkbox') return els[0].checked ? '1' : '0';
    return els[0].value;
  }
  function writeField(spec, value) {
    const els = fieldElements(spec);
    if (els[0].type === 'radio') {
      const hit = els.find(e => e.value === value);
      if (hit) hit.checked = true;
      return;
    }
    if (els[0].type === 'checkbox') {
      els[0].checked = value === '1';
      return;
    }
    if (els[0].tagName === 'SELECT') {
      if ([...els[0].options].some(o => o.value === value)) els[0].value = value;
      return;
    }
    els[0].value = value;
  }

  function buildHash() {
    const params = new URLSearchParams();
    const { params: specs } = ROUTES[activeRoute];
    const custom = readField(specs.rf) === 'custom';
    for (const [key, spec] of Object.entries(specs)) {
      // Alle Werte ausschreiben: Standardwerte (vor allem das aktuelle Jahr) können sich bis zum Öffnen ändern.
      if ((key === 'gwp' || key === 'grp') && !custom) continue;
      params.set(key, readField(spec));
    }
    const query = params.toString();
    return `#${activeRoute}${query ? `?${query}` : ''}`;
  }

  let hashTimer = null;
  function scheduleHashUpdate() {
    clearTimeout(hashTimer);
    hashTimer = setTimeout(() => {
      try {
        history.replaceState(null, '', buildHash());
      } catch {
        /* z. B. file:// ohne History-API */
      }
    }, 150);
  }

  /**
   * Wendet `#route?key=value&…` an; nicht genannte Felder erhalten ihren Standardwert.
   * Gibt true zurück, wenn ein Hash ausgewertet wurde.
   */
  function applyHash() {
    const [name, query = ''] = location.hash.slice(1).split('?');
    if (!ROUTES[name]) return false;
    const params = new URLSearchParams(query);
    resetInputs($(`ws-${name}`));
    for (const [key, spec] of Object.entries(ROUTES[name].params)) {
      if (params.has(key)) writeField(spec, params.get(key));
    }
    // Ein unbekanntes Kältemittel aus einem Link nicht still durch den
    // Standard R449A ersetzen.
    if (name === 'leak' && params.has('rf') && ![...$('l-rf').options].some(o => o.value === params.get('rf'))) {
      $('l-rf').value = 'custom';
      $('l-group').value = 'annex1';
    }
    route(name);
    update(name, { commit: true });
    // Links aus Versionen vor 1.2.2 enthalten das Jahr nicht, wenn es beim Versenden das aktuelle war.
    if (query && ROUTES[name].params.year && !params.has('year'))
      toast(`Link ohne Jahresangabe – gerechnet wird mit ${yearValue(ROUTES[name].params.year)}`, 6000);
    return true;
  }

  /* ------------------------------------------------------------------ *
   * Aktionen: PDF, Link, Zurücksetzen
   * ------------------------------------------------------------------ */
  function toast(message, duration = 2400) {
    const t = $('toast');
    t.textContent = message;
    t.classList.add('show');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => t.classList.remove('show'), duration);
  }

  function inputLabel(el) {
    const forLabel = el.id && document.querySelector(`label[for="${el.id}"]`);
    if (forLabel) return forLabel.textContent.replace(/\(optional\)/, '').trim();
    return el.closest('label')?.querySelector('b')?.textContent.trim() ?? el.id;
  }

  /** Alle sichtbaren Eingaben der aktiven Prüfung als [Bezeichnung, Wert]. */
  function collectInputs() {
    const rows = [];
    const seenRadios = new Set();
    const panel = $(`ws-${activeRoute}`).querySelector('.panel');
    panel.querySelectorAll('input, select').forEach(el => {
      if (el.closest('.hidden')) return;
      if (el.type === 'radio') {
        if (seenRadios.has(el.name)) return;
        seenRadios.add(el.name);
        const group = el.closest('fieldset');
        rows.push([
          group.querySelector('legend').textContent.trim(),
          document
            .querySelector(`label[for="${document.querySelector(`input[name="${el.name}"]:checked`).id}"]`)
            .textContent.trim()
        ]);
        return;
      }
      if (el.type === 'checkbox') {
        rows.push([inputLabel(el), el.checked ? 'ja' : 'nein']);
        return;
      }
      if (el.tagName === 'SELECT') {
        rows.push([inputLabel(el), el.selectedOptions[0].textContent.trim()]);
        return;
      }
      const unit = NUMBER_SPECS[el.id]?.unit;
      rows.push([inputLabel(el).replace(/ in (kg|kW)$/, ''), `${el.value}${unit ? ` ${unit}` : ''}`]);
    });
    return rows;
  }

  function preparePrint() {
    // Nicht das ggf. veraltete Bildschirm-Ergebnis drucken, sondern Eingaben
    // und Ergebnis aus derselben aktuellen Berechnung übernehmen.
    const cfg = ROUTES[activeRoute];
    cfg.prepare();
    const result = cfg.compute();
    const rows = collectInputs();
    $('print-inputs').innerHTML = rows
      .map(([label, value]) => h`<tr><th scope="row">${label}</th><td>${value}</td></tr>`.text)
      .join('');
    const now = new Date();
    const stamp = new Intl.DateTimeFormat('de-DE', { dateStyle: 'long', timeStyle: 'short' }).format(now);
    $('print-meta').textContent =
      `${ROUTES[activeRoute].title} · Erstellt am ${stamp} Uhr · App ${$('app-version-label').textContent} · VO (EU) 2024/573 · Logikstand ${$('logic-date').textContent}`;
    const output = $('print-result');
    const view = result.errors
      ? {
          cls: 'bad',
          status: 'Eingaben ungültig',
          title: 'Keine Bewertung möglich',
          explain: 'Die aktuellen Eingaben sind ungültig. Es wird kein früheres Ergebnis ausgegeben.',
          body: h`<ul>${Object.values(result.errors).map(message => h`<li>${message}</li>`)}</ul>`,
          details: raw('')
        }
      : result.view;
    output.innerHTML = resultHtml(view);
    output.querySelectorAll('details').forEach(d => {
      d.open = true;
    });
    return !result.errors;
  }

  // Auch Strg+P, Browser-Menü und Systemdruck müssen neu validieren.
  window.addEventListener('beforeprint', preparePrint);

  async function copyLink() {
    clearTimeout(hashTimer);
    try {
      history.replaceState(null, '', buildHash());
    } catch {
      /* ignorieren */
    }
    try {
      await navigator.clipboard.writeText(location.href);
      toast('Link mit allen Eingaben kopiert');
    } catch {
      toast('Kopieren nicht möglich – Adresse bitte aus der Adresszeile kopieren');
    }
  }

  function resetInputs(scope = document) {
    scope.querySelectorAll('input, select').forEach(el => {
      if (el.type === 'checkbox' || el.type === 'radio') el.checked = el.defaultChecked;
      else if (el.tagName === 'SELECT')
        el.selectedIndex = Math.max(
          0,
          [...el.options].findIndex(o => o.defaultSelected)
        );
      else el.value = NUMBER_SPECS[el.id]?.year ? String(currentYear()) : el.defaultValue;
    });
    scope.querySelectorAll('details').forEach(d => {
      d.open = false;
    });
    ROUTE_NAMES.forEach(name => {
      if (scope === document || scope.contains($(ROUTES[name].container))) state[name].openKeys.clear();
    });
  }

  document.addEventListener('click', event => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const action = button.dataset.action;
    if (action === 'pdf') {
      if (!preparePrint()) {
        update(activeRoute, { commit: true });
        toast('PDF nicht erstellt – bitte ungültige Eingaben korrigieren');
        return;
      }
      window.print();
    } else if (action === 'share') {
      copyLink();
    } else if (action === 'reset') {
      resetInputs($(`ws-${activeRoute}`));
      clearFieldErrors(activeRoute);
      update(activeRoute);
      toast('Eingaben zurückgesetzt');
    }
  });

  /* ------------------------------------------------------------------ *
   * Darstellung (Hell / Dunkel)
   * ------------------------------------------------------------------ */
  const themeMedia = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  const resolveTheme = mode => (mode === 'auto' ? (themeMedia?.matches ? 'dark' : 'light') : mode);
  const currentThemeMode = () => document.documentElement.dataset.themeMode || 'auto';
  const THEME_LABELS = { auto: 'Auto', light: 'Hell', dark: 'Dunkel' };

  function applyThemeMode(mode, save = true) {
    if (!THEME_LABELS[mode]) mode = 'auto';
    const resolved = resolveTheme(mode);
    document.documentElement.dataset.themeMode = mode;
    document.documentElement.dataset.theme = resolved;
    if (save) {
      try {
        localStorage.setItem('fg-theme-mode', mode);
        localStorage.removeItem('fg-theme');
      } catch {
        /* Speicher nicht verfügbar */
      }
    }
    $('theme-label').textContent = THEME_LABELS[mode];
    const text = mode === 'auto' ? `Automatisch (${resolved === 'dark' ? 'Dunkel' : 'Hell'})` : THEME_LABELS[mode];
    const nextMode = mode === 'auto' ? 'light' : mode === 'light' ? 'dark' : 'auto';
    const btn = $('theme-toggle');
    btn.setAttribute('aria-label', `Darstellung: ${text}`);
    btn.title = `Darstellung: ${text} · klicken für ${THEME_LABELS[nextMode]}`;
  }
  $('theme-toggle').addEventListener('click', () => {
    const mode = currentThemeMode();
    applyThemeMode(mode === 'auto' ? 'light' : mode === 'light' ? 'dark' : 'auto');
  });
  if (themeMedia) {
    const onChange = () => {
      if (currentThemeMode() === 'auto') applyThemeMode('auto', false);
    };
    if (themeMedia.addEventListener) themeMedia.addEventListener('change', onChange);
    else if (themeMedia.addListener) themeMedia.addListener(onChange);
  }
  applyThemeMode(currentThemeMode(), false);

  /* ------------------------------------------------------------------ *
   * Start
   * ------------------------------------------------------------------ */
  // Kopfzeile und Protokoll zeigen die Version der geladenen Regeln, nicht die der HTML-Datei.
  $('app-version-label').textContent = RULES_VERSION;
  $('logic-date').textContent = formatIsoDate(LEGAL.legalBasis.reviewedAt);
  const htmlVersion = document.querySelector('meta[name="app-version"]')?.content;
  $('version-warning').hidden = RULES_VERSION === LEGAL.appVersion && RULES_VERSION === htmlVersion;

  fillSelect('l-rf', DEFAULT_RF.l, false);
  fillSelect('s-rf', DEFAULT_RF.s, false);
  fillSelect('n-rf', DEFAULT_RF.n, true);
  // resetInputs setzt das Jahr bei jedem Aufruf auf das aktuelle Kalenderjahr.
  // Browser-Formularwiederherstellung (z. B. Firefox) verwerfen: jede Sitzung startet frisch.
  resetInputs();

  const eventsFor = {
    leak: { input: ['l-rf', 'l-charge', 'l-hermetic', 'l-residential', 'l-gwp', 'l-group'], radios: ['l-det'] },
    service: {
      input: ['s-year', 's-app', 's-rf', 's-source', 's-gwp', 's-group', 's-below50', 's-nuclear'],
      radios: []
    },
    new: {
      input: [
        'n-year',
        'n-system',
        'n-ref-type',
        'n-ac-type',
        'n-power',
        'n-split-kind',
        'n-rf',
        'n-gwp',
        'n-group',
        'n-safety',
        'n-below50',
        'n-monosplit',
        'n-card',
        'n-semiconductor'
      ],
      radios: ['n-cascade']
    }
  };
  for (const [name, { input, radios }] of Object.entries(eventsFor)) {
    for (const id of input) {
      $(id).addEventListener('input', () => update(name));
      $(id).addEventListener('change', () => update(name, { commit: true }));
    }
    for (const group of radios) {
      document
        .querySelectorAll(`input[name="${group}"]`)
        .forEach(el => el.addEventListener('change', () => update(name, { commit: true })));
    }
  }

  ROUTE_NAMES.forEach(name => update(name));
  if (!applyHash()) route(DEFAULT_ROUTE);
  window.addEventListener('hashchange', () => {
    if (location.hash !== buildHash()) applyHash();
  });
  window.scrollTo(0, 0);
  requestAnimationFrame(() => window.scrollTo(0, 0));
})();
