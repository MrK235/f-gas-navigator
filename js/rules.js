(() => {
  // Wird von scripts/sync.mjs gesetzt (Quelle: package.json). Die Kopfzeile zeigt diesen Wert,
  // damit immer die Version der tatsächlich rechnenden Regeln sichtbar ist.
  const RULES_VERSION = '1.2.4';

  const fmt = value => new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 }).format(value);

  /** Returns the Article 5 interval plan for F-gases and Annex II group 1 gases. */
  function getLeakInspectionPlan({ charge, group, gwp = 0, hermetic = false, residential = false, detection = false }) {
    const metric = group === 'annex2' ? charge : (charge * gwp) / 1000;
    return leakGroupPlan(metric, group, {
      hermetic,
      residentialExemption: hermetic && residential && charge < 3,
      detection
    });
  }

  function leakGroupPlan(metric, group, { hermetic = false, residentialExemption = false, detection = false }) {
    const annexII = group === 'annex2';
    const low = annexII ? 1 : 5;
    const mid = annexII ? 10 : 50;
    const high = annexII ? 100 : 500;
    const hermeticExemption = hermetic && metric < (annexII ? 2 : 10);
    const exempt = hermeticExemption || residentialExemption;
    const belowThreshold = metric < low;
    const baseInterval = metric < mid ? 12 : metric < high ? 6 : 3;
    return {
      metric,
      low,
      mid,
      high,
      exempt,
      belowThreshold,
      baseInterval,
      interval: detection ? baseInterval * 2 : baseInterval,
      mandatoryDetection: metric >= high,
      unit: annexII ? 'kg Anhang-II-Gruppe-1-Gas' : 't CO₂e'
    };
  }

  // Massenanteile in Promille, Stoffgruppen und GWP ausschließlich für Art. 5/6.
  // UBA GWP-/Gemischtabelle, Stand 12/2026, sowie Anhang I der VO (EU) 2024/573.
  // Der tabellierte Gesamt-GWP für Art. 13 / Anhang IV bleibt unverändert.
  const LEAK_COMPONENTS = {
    R32: { group: 'annex1', gwp: 675 },
    R125: { group: 'annex1', gwp: 3500 },
    R134a: { group: 'annex1', gwp: 1430 },
    R143a: { group: 'annex1', gwp: 4470 },
    R227ea: { group: 'annex1', gwp: 3220 },
    R1234yf: { group: 'annex2' },
    R1234ze: { group: 'annex2' },
    R1233zd: { group: 'annex2' },
    R744: { group: 'natural' },
    R290: { group: 'natural' },
    R717: { group: 'natural' }
  };
  const LEAK_COMPOSITIONS = {
    R32: { R32: 1000 },
    R134a: { R134a: 1000 },
    R404A: { R125: 440, R143a: 520, R134a: 40 },
    R410A: { R32: 500, R125: 500 },
    R448A: { R32: 260, R125: 260, R134a: 210, R1234yf: 200, R1234ze: 70 },
    R449A: { R32: 243, R125: 247, R134a: 257, R1234yf: 253 },
    R450A: { R134a: 420, R1234ze: 580 },
    R513A: { R134a: 440, R1234yf: 560 },
    R515B: { R227ea: 89, R1234ze: 911 },
    R454B: { R32: 689, R1234yf: 311 },
    R454C: { R32: 215, R1234yf: 785 },
    R455A: { R32: 215, R1234yf: 755, R744: 30 },
    R1234yf: { R1234yf: 1000 },
    R1234ze: { R1234ze: 1000 },
    R1233zd: { R1233zd: 1000 },
    R744: { R744: 1000 },
    R290: { R290: 1000 },
    R717: { R717: 1000 }
  };

  /**
   * Art. 5/6: nicht den Gesamt-GWP eines Gemischs für die Anhang-I-Schwellen
   * verwenden. Beide regulierten Stoffgruppen separat auswerten, bei Pflicht
   * das kürzere Intervall wählen. Kein grünes Ergebnis bei unbekannter Zusammensetzung.
   */
  function getLeakAssessment({ charge, refrigerant, hermetic = false, residential = false, detection = false }) {
    if (!Number.isFinite(charge) || charge < 0 || !refrigerant) return { known: false };
    let annex1 = 0,
      annex2 = 0,
      weightedGwp = 0;
    if (refrigerant.id === 'custom') {
      // Das frühere „annex1“ bedeutete auch unbekannte HFKW-haltige Gemische.
      // Nur explizit vollständig zugeordnete Kältemittel sind bewertbar.
      if (refrigerant.group === 'annex1pure' && Number.isFinite(refrigerant.gwp) && refrigerant.gwp > 0) {
        annex1 = 1000;
        weightedGwp = 1000 * refrigerant.gwp;
      } else if (refrigerant.group === 'annex2') annex2 = 1000;
      else if (refrigerant.group !== 'natural') return { known: false };
    } else {
      const composition = Object.hasOwn(LEAK_COMPOSITIONS, refrigerant.id) && LEAK_COMPOSITIONS[refrigerant.id];
      if (!composition || Object.values(composition).reduce((a, b) => a + b, 0) !== 1000) return { known: false };
      for (const [id, fraction] of Object.entries(composition)) {
        const component = LEAK_COMPONENTS[id];
        if (!component) return { known: false };
        if (component.group === 'annex1') {
          annex1 += fraction;
          weightedGwp += fraction * component.gwp;
        } else if (component.group === 'annex2') annex2 += fraction;
      }
    }
    const fluorinatedKg = (charge * (annex1 + annex2)) / 1000;
    const annex1T = (charge * weightedGwp) / 1000000;
    const annex2Kg = (charge * annex2) / 1000;
    if (![fluorinatedKg, annex1T, annex2Kg].every(Number.isFinite)) return { known: false };
    // Wohngebäude-Ausnahme: Masse der fluorierten Gase, ohne z.B. CO₂ in R455A.
    const residentialExemption = hermetic && residential && fluorinatedKg < 3;
    const plans = [];
    if (annex1) plans.push({ group: 'annex1', ...leakGroupPlan(annex1T, 'annex1', { hermetic, detection }) });
    if (annex2) plans.push({ group: 'annex2', ...leakGroupPlan(annex2Kg, 'annex2', { hermetic, detection }) });
    const required = plans.filter(p => !residentialExemption && !p.exempt && !p.belowThreshold);
    const mandatoryDetection = plans.some(p => p.mandatoryDetection);
    const baseInterval = required.length ? Math.min(...required.map(p => p.baseInterval)) : null;
    return {
      known: true,
      plans,
      annex1T,
      annex2Kg,
      fluorinatedKg,
      residentialExemption,
      mandatoryDetection,
      exempt: !required.length && (residentialExemption || plans.some(p => p.exempt && !p.belowThreshold)),
      required: required.length > 0,
      baseInterval,
      interval: baseInterval === null ? null : detection ? baseInterval * 2 : baseInterval
    };
  }

  const SERVICE_APPLICATIONS = Object.freeze(['refrigeration', 'chiller', 'ac']);
  const SERVICE_SOURCES = Object.freeze(['virgin', 'reclaimed', 'recycled', 'none']);

  function assessServiceRF(app, y, r, src, below, nuclear) {
    if (!SERVICE_APPLICATIONS.includes(app)) throw new RangeError(`Unbekannte Anwendung: ${app}`);
    if (!SERVICE_SOURCES.includes(src)) throw new RangeError(`Unbekannte Herkunft des Kältemittels: ${src}`);
    let legal = true,
      conditional = false,
      why = '';
    if (r.group === 'natural') why = 'Kein F-Gas: Die GWP-basierten Serviceverbote aus Art. 13 greifen nicht.';
    else if (src === 'none')
      why =
        'Es wird kein Kältemittel nachgefüllt. Die hier geprüften Nachfüll-/Verwendungsverbote werden dadurch nicht ausgelöst.';
    else if (app === 'ac') {
      if (r.group === 'annex1' && r.gwp >= 2500 && y >= 2026) {
        if (y < 2032 && (src === 'reclaimed' || src === 'recycled')) {
          conditional = true;
          why = 'GWP ≥2.500: reclaimed/recycled ist bei Klima/WP noch bis 31.12.2031 zulässig.';
        } else {
          legal = false;
          why =
            y >= 2032
              ? 'GWP ≥2.500: ab 01.01.2032 endet auch die reclaimed/recycled-Ausnahme.'
              : 'GWP ≥2.500: Frischware ist seit 01.01.2026 verboten.';
        }
      } else why = 'Für diesen GWP-Bereich greift im gewählten Jahr kein Art.-13-Serviceverbot für Klima/Wärmepumpen.';
    } else {
      if (r.gwp >= 2500 && y >= 2025 && !below) {
        if (y < 2030 && (src === 'reclaimed' || src === 'recycled')) {
          conditional = true;
          why = 'GWP ≥2.500: reclaimed/recycled ist für bestehende Kälteanlagen noch bis 31.12.2029 zulässig.';
        } else {
          legal = false;
          why =
            y >= 2030
              ? 'GWP ≥2.500: ab 01.01.2030 ist die Verwendung zur Wartung/Instandhaltung nicht mehr zulässig.'
              : 'GWP ≥2.500: Frischware ist seit 01.01.2025 verboten.';
        }
      } else if (app === 'refrigeration' && r.gwp >= 750 && y >= 2032 && !below && !nuclear) {
        if (src === 'reclaimed' || src === 'recycled') {
          conditional = true;
          why = 'GWP ≥750: ab 2032 bei stationärer Kälte außer Chiller nur reclaimed/recycled zulässig.';
        } else {
          legal = false;
          why = 'GWP ≥750: ab 01.01.2032 ist Frischware für stationäre Kälteanlagen außer Chiller verboten.';
        }
      } else if (below && r.gwp >= 2500) {
        conditional = true;
        why =
          'Produktkühlung unter −50 °C: für das 2.500er-Serviceverbot besteht eine gesetzliche Ausnahme. Sonderfall dokumentieren.';
      } else if (app === 'refrigeration' && nuclear && r.gwp >= 750 && y >= 2032) {
        conditional = true;
        why = 'Für die Kühlung von Kernkraftwerken besteht bei der 750er-Servicegrenze eine Sonderausnahme.';
      } else
        why =
          'Für diesen GWP-Bereich greift im gewählten Jahr kein Serviceverbot nach den hier relevanten Art.-13-Grenzen.';
    }
    const cls = legal ? (conditional ? 'warn' : 'ok') : 'bad';
    return {
      legal,
      conditional,
      why,
      cls,
      label: cls === 'ok' ? 'zulässig' : cls === 'warn' ? 'bedingt zulässig' : 'nicht zulässig'
    };
  }

  /** VO (EU) 2026/1975 Art. 1: Chiller ≤12 kW (Abs. 1), in sich geschlossene Klimageräte ≤12 kW (Abs. 2) und ≤50 kW (Abs. 3). */
  const isCardExceptionEligible = ({ year, system, acType, power }) =>
    year >= 2027 &&
    year <= 2030 &&
    power > 0 &&
    ((system === 'chiller' && power <= 12) || (system === 'ac' && acType === 'self' && power <= 50));

  const isSemiconductorExceptionEligible = ({ year, system, power, below50 }) =>
    system === 'chiller' && year >= 2027 && year <= 2029 && power > 0 && (power <= 12 || (power > 12 && below50));

  /**
   * Befristete Ausnahmen, die für die Anlage in Frage kommen (nur Hinweis, keine Wirkung auf das Ergebnis).
   * Die Fälle stehen als Daten in data/legal-sources.json: `above` ist exklusiv, `upTo` inklusiv (kW).
   */
  function findExceptionHints({ year, system, refType, acType, splitKind, power = 0 }, exceptions) {
    const hints = [];
    for (const exception of exceptions) {
      for (const c of exception.cases ?? []) {
        const until = c.until ?? exception.appliesUntil;
        if (year < Number(exception.appliesFrom.slice(0, 4)) || year > Number(until.slice(0, 4))) continue;
        if (c.system !== system) continue;
        if (c.refType && c.refType !== refType) continue;
        if (c.acType && c.acType !== acType) continue;
        if (c.splitKind && c.splitKind !== splitKind) continue;
        if (c.above !== undefined && !(power > c.above)) continue;
        if (c.upTo !== undefined && !(power <= c.upTo)) continue;
        hints.push({ exception, condition: c.condition, until });
      }
    }
    return hints;
  }

  function assessNewRF(rule, r) {
    const result = assessNewRFBase(rule, r);
    // Ohne Angabe der Bauart darf ein von Nr. 9a möglicherweise verbotenes Gerät nicht als zulässig erscheinen.
    if (rule.monoSplitOpen && r?.group === 'annex1' && r.gwp >= 750 && result.cls !== 'bad')
      return {
        cls: 'warn',
        label: 'gesondert prüfen',
        reason: `Bitte die Bauart der Split-Anlage angeben: Mono-Split mit weniger als 3 kg Anhang-I-F-Gas ist seit 2025 mit GWP ≥750 verboten (Anhang IV Nr. 9a). ${r.name} hat GWP ${fmt(r.gwp)}.`
      };
    return result;
  }

  function assessNewRFBase(rule, r) {
    if (!r || r.id === 'open') return { cls: 'info', label: 'nicht gewählt', reason: 'Kein Kältemittel ausgewählt.' };
    if (r.group === 'natural')
      return {
        cls: 'ok',
        label: 'zulässig',
        reason:
          r.name + ' ist kein fluoriertes Treibhausgas und liegt damit außerhalb der hier geprüften F-Gas-GWP-Grenze.'
      };
    // Nr. 9a gilt eigenständig; die Sicherheitsausnahmen der Nr. 9b–f heben sie nicht auf.
    if (rule.monoSplitRestriction && r.group === 'annex1' && r.gwp >= 750)
      return {
        cls: 'bad',
        label: 'nicht zulässig',
        reason:
          'Anhang IV Nr. 9a: Bei Mono-Split mit weniger als 3 kg Anhang-I-F-Gas ist GWP ≥750 verboten. Diese Regel enthält keine Sicherheitsausnahme.'
      };
    if (rule.cardException && r.gwp >= 150)
      return {
        cls: 'warn',
        label: 'bedingt zulässig',
        reason:
          'Für Druckluft-Kältetrockner gilt von 2027 bis 2030 eine befristete Ausnahme. Die Anlage muss nach Artikel 12 gekennzeichnet werden.'
      };
    if (
      rule.semiconductorException &&
      ((rule.power <= 12 && r.gwp >= 150) || (rule.power > 12 && rule.below50 && r.gwp >= 750))
    )
      return {
        cls: 'warn',
        label: 'bedingt zulässig',
        reason:
          'Für bestimmte Chiller in der Halbleiterfertigung gilt von 2027 bis 2029 eine befristete Ausnahme. Die Anlage muss nach Artikel 12 gekennzeichnet werden.'
      };
    const regularOk = (() => {
      if (rule.noFgas || rule.exception) return false;
      if (rule.limit === null) return true;
      if (rule.hfcOnly && r.group === 'annex2') return true;
      if (rule.onlyAnnex1 && r.group === 'annex2') return null;
      return r.gwp < rule.limit;
    })();
    if (regularOk === true)
      return {
        cls: 'ok',
        label: 'zulässig',
        reason:
          rule.limit !== null
            ? `${r.name} mit GWP ${fmt(r.gwp)} liegt unter der maßgeblichen Grenze ${fmt(rule.limit)}.`
            : `Für ${r.name} greift in der ausgewerteten Anlagenkategorie im gewählten Jahr keine strengere GWP-Obergrenze.`
      };
    if (rule.safety && !(rule.monoSplitRestriction && rule.onlyAnnex1)) {
      if (rule.fallback) {
        if (r.gwp < rule.fallback)
          return {
            cls: 'warn',
            label: 'bedingt zulässig',
            reason: `Nur über die ausgewählte Sicherheitsausnahme: GWP ${fmt(r.gwp)} liegt unter dem Sicherheits-Fallback ${fmt(rule.fallback)}. Die Notwendigkeit der Ausnahme muss standortbezogen nachgewiesen werden.`
          };
        return {
          cls: 'bad',
          label: 'nicht zulässig',
          reason: `GWP ${fmt(r.gwp)} liegt auch nicht unter dem Sicherheits-Fallback ${fmt(rule.fallback)}.`
        };
      }
      return {
        cls: 'warn',
        label: 'gesondert prüfen',
        reason:
          'Die Sicherheitsausnahme ist ausgewählt. Die reguläre Grenze wird nicht erfüllt bzw. greift nicht eindeutig; die Ausnahme muss konkret und belastbar nachgewiesen werden.'
      };
    }
    if (rule.exception)
      return {
        cls: 'warn',
        label: 'bedingt zulässig',
        reason:
          'Für die ausgewählte Produktkühlung unter −50 °C besteht bei dieser Stufe eine Ausnahme. Die konkrete Anwendbarkeit ist zu dokumentieren.'
      };
    if (regularOk === null)
      return {
        cls: 'warn',
        label: 'gesondert prüfen',
        reason:
          'Die spezielle angezeigte Regel adressiert Anhang-I-F-Gase. Für dieses Anhang-II-Kältemittel sind weitere einschlägige Produktregeln separat zu prüfen.'
      };
    if (rule.noFgas)
      return {
        cls: 'bad',
        label: 'nicht zulässig',
        reason: `Ab ${rule.year} sind in dieser Anlagenkategorie grundsätzlich keine fluorierten Kältemittel mehr zulässig.`
      };
    return {
      cls: 'bad',
      label: 'nicht zulässig',
      reason: `${r.name} mit GWP ${fmt(r.gwp)} erreicht die erforderliche Grenze <${fmt(rule.limit)} nicht.`
    };
  }

  /**
   * Structured timeline entry: `when` is the label shown to the user, `year` the
   * numeric start year (null if not year based), `limit` the GWP ceiling that
   * starts then (exclusive) and `noFgas` marks the switch to non-fluorinated gases.
   */
  const step = (
    when,
    text,
    { year = /^\d{4}$/.test(when) ? Number(when) : null, limit = null, noFgas = false } = {}
  ) => ({ when, year, text, limit, noFgas });

  /**
   * Annex IV decision logic for new equipment (previously inside the UI layer).
   * `monoSplit`: true = Mono-Split <3 kg, false = andere Split-Anlage, null = noch nicht angegeben.
   */
  function getNewEquipmentRule({
    year,
    system,
    refType = 'field',
    acType = 'split',
    power = 0,
    splitKind = 'airwater',
    cascade = false,
    monoSplit = false,
    below50 = false,
    safety = false,
    card = false,
    semiconductor = false
  }) {
    const y = year,
      p = power;
    const rule = {
      year: y,
      limit: null,
      noFgas: false,
      scope: '',
      basis: '',
      fallback: null,
      timeline: [],
      tag: 'Keine spezifische neue GWP-Stufe',
      note: '',
      exception: false,
      onlyAnnex1: false,
      hfcOnly: false,
      monoSplitRestriction: false,
      monoSplitOpen: false
    };
    if (system === 'refrigeration') {
      if (refType === 'self') {
        rule.scope = 'Self-contained Kälteanlage';
        rule.basis = 'Anhang IV Nr. 4';
        rule.timeline = [step('2025', 'F-Gas GWP ≥150 verboten')];
        if (y >= 2025) {
          rule.limit = 150;
          rule.tag = 'GWP <150';
        }
      } else if (refType === 'multipack' && p >= 40) {
        rule.scope = 'Zentraler Verbund ≥40 kW für Einzelhandel/Food-Service';
        rule.basis = 'Anhang IV Nr. 6';
        rule.timeline = [
          step('2022', 'Anhang-I-F-Gas: GWP <150', { limit: 150 }),
          step('Kaskade', 'Primärkreis: GWP <1.500', { limit: 1500 })
        ];
        rule.limit = cascade ? 1500 : 150;
        rule.onlyAnnex1 = true;
        rule.tag = cascade ? 'Primärkreis: GWP <1.500' : 'Anhang-I-F-Gas: GWP <150';
      } else {
        const belowForty = refType === 'multipack';
        rule.scope = belowForty ? 'Verbund <40 kW → allgemeine Kälteregel' : 'Ortsmontierte stationäre Kälte';
        rule.basis = 'Anhang IV Nr. 5';
        if (belowForty)
          rule.note =
            'Die 40-kW-Sonderregel (Nr. 6) gilt nur ab 40 kW. Unterhalb davon greift die allgemeine Regel für ortsmontierte stationäre Kälte (Nr. 5).';
        rule.timeline = [
          step('2025', 'F-Gas GWP <2.500', { limit: 2500 }),
          step('2030', 'F-Gas GWP <150', { limit: 150 })
        ];
        if (y >= 2030) {
          rule.limit = 150;
          rule.tag = 'GWP <150';
        } else if (y >= 2025) {
          if (below50) {
            rule.tag = '−50-°C-Ausnahme zur 2.500er-Stufe';
            rule.exception = true;
          } else {
            rule.limit = 2500;
            rule.tag = 'GWP <2.500';
          }
        }
      }
    } else if (system === 'chiller') {
      rule.scope = p <= 12 ? 'Chiller ≤12 kW' : 'Chiller >12 kW';
      rule.basis = 'Anhang IV Nr. 7';
      if (p <= 12) {
        rule.timeline = [
          step('2027', 'F-Gas GWP <150', { limit: 150 }),
          step('2032', 'grundsätzlich kein F-Gas', { noFgas: true })
        ];
        if (y >= 2032) {
          rule.noFgas = true;
          rule.tag = 'kein F-Gas';
        } else if (y >= 2027) {
          rule.limit = 150;
          rule.tag = 'GWP <150';
        } else {
          rule.limit = 2500;
          rule.hfcOnly = true;
          rule.tag = 'HFKW <2.500';
        }
      } else {
        rule.timeline = [step('2027', 'F-Gas GWP <750', { limit: 750 })];
        if (y >= 2027) {
          rule.limit = 750;
          rule.tag = 'GWP <750';
        } else {
          rule.limit = 2500;
          rule.hfcOnly = true;
          rule.tag = 'HFKW <2.500';
        }
      }
    } else if (system === 'ac') {
      rule.basis = acType === 'self' ? 'Anhang IV Nr. 8' : 'Anhang IV Nr. 9';
      if (acType === 'self') {
        rule.scope = `Self-contained Klima/WP · ${p <= 12 ? '≤12 kW' : p <= 50 ? '>12 bis 50 kW' : '>50 kW'}`;
        if (p <= 12) {
          rule.timeline = [
            step('2027', 'F-Gas GWP <150', { limit: 150 }),
            step('2032', 'grundsätzlich kein F-Gas', { noFgas: true })
          ];
          if (y >= 2032) {
            rule.noFgas = true;
            rule.tag = 'kein F-Gas';
            rule.fallback = 750;
          } else if (y >= 2027) {
            rule.limit = 150;
            rule.tag = 'GWP <150';
            rule.fallback = 750;
          }
        } else if (p <= 50) {
          rule.timeline = [step('2027', 'F-Gas GWP <150', { limit: 150 })];
          if (y >= 2027) {
            rule.limit = 150;
            rule.tag = 'GWP <150';
            rule.fallback = 750;
          }
        } else {
          rule.timeline = [step('2030', 'F-Gas GWP <150', { limit: 150 })];
          if (y >= 2030) {
            rule.limit = 150;
            rule.tag = 'GWP <150';
            rule.fallback = 750;
          }
        }
      } else {
        rule.scope = `Split Klima/WP · ${p <= 12 ? '≤12 kW' : '>12 kW'}`;
        if (p <= 12) {
          const end = step('2035', 'grundsätzlich kein F-Gas', { noFgas: true });
          if (splitKind === 'airwater') rule.timeline = [step('2027', 'Luft/Wasser: GWP <150', { limit: 150 }), end];
          else if (splitKind === 'airair') rule.timeline = [step('2029', 'Luft/Luft: GWP <150', { limit: 150 }), end];
          else rule.timeline = [end];
          if (y >= 2035) {
            rule.noFgas = true;
            rule.tag = 'kein F-Gas';
          } else if ((splitKind === 'airwater' && y >= 2027) || (splitKind === 'airair' && y >= 2029)) {
            rule.limit = 150;
            rule.tag = 'GWP <150';
          }
        } else {
          rule.timeline = [step('2029', 'GWP <750', { limit: 750 }), step('2033', 'GWP <150', { limit: 150 })];
          if (y >= 2033) {
            rule.limit = 150;
            rule.tag = 'GWP <150';
          } else if (y >= 2029) {
            rule.limit = 750;
            rule.tag = 'GWP <750';
          }
        }
        rule.monoSplitRestriction = !!monoSplit && y >= 2025;
        if (rule.monoSplitRestriction) {
          rule.timeline.unshift(step('2025', 'Mono-Split <3 kg Anhang I: GWP <750', { limit: 750 }));
          rule.note = 'Anhang IV Nr. 9a gilt ohne Sicherheitsausnahme unabhängig von den späteren Split-Stufen.';
          if (!rule.noFgas && (rule.limit === null || rule.limit > 750)) {
            rule.limit = 750;
            rule.onlyAnnex1 = true;
            rule.tag = 'Mono-Split: GWP <750';
          }
        } else if (monoSplit === null && y >= 2025) {
          rule.monoSplitOpen = true;
          rule.timeline.unshift(step('2025', 'Nur Mono-Split <3 kg Anhang I: GWP <750', { limit: 750 }));
          if (!rule.noFgas && rule.limit === null) rule.tag = 'abhängig von der Bauart (Nr. 9a)';
        }
      }
    } else {
      throw new RangeError(`Unbekannte Technik: ${system}`);
    }
    rule.power = p;
    rule.system = system;
    rule.below50 = below50;
    rule.safety = safety;
    rule.cardException = !!card && isCardExceptionEligible({ year: y, system, acType, power: p });
    rule.semiconductorException =
      !!semiconductor && isSemiconductorExceptionEligible({ year: y, system, power: p, below50 });
    return rule;
  }

  /** Like assessNewRF, but a currently valid refrigerant is downgraded if an already fixed later step excludes it. */
  function assessNewRFOverview(rule, r) {
    const current = assessNewRF(rule, r);
    if (current.cls !== 'ok' || r.group === 'natural') return current;
    for (const entry of rule.timeline) {
      if (entry.year === null || entry.year <= rule.year) continue;
      if (entry.noFgas)
        return {
          cls: 'warn',
          label: 'bedingt zulässig',
          reason: `Im gewählten Jahr zulässig, die bereits festgelegte Stufe ab ${entry.year} verlangt jedoch grundsätzlich ein nicht fluoriertes Kältemittel.`
        };
      if (entry.limit !== null && r.gwp >= entry.limit)
        return {
          cls: 'warn',
          label: 'bedingt zulässig',
          reason: `Im gewählten Jahr zulässig, erfüllt aber die bereits festgelegte spätere Grenze GWP <${fmt(entry.limit)} ab ${entry.year} nicht.`
        };
    }
    return current;
  }

  globalThis.FGasRules = Object.freeze({
    RULES_VERSION,
    getLeakInspectionPlan,
    getLeakAssessment,
    assessServiceRF,
    isCardExceptionEligible,
    isSemiconductorExceptionEligible,
    findExceptionHints,
    assessNewRF,
    getNewEquipmentRule,
    assessNewRFOverview,
    SERVICE_SOURCES,
    SERVICE_APPLICATIONS
  });
})();
