(()=>{
const fmt = value => new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 }).format(value);

/** Returns the Article 5 interval plan for F-gases and Annex II group 1 gases. */
function getLeakInspectionPlan({ charge, group, gwp = 0, hermetic = false, residential = false, detection = false }) {
  const annexII = group === 'annex2';
  const metric = annexII ? charge : charge * gwp / 1000;
  const low = annexII ? 1 : 5;
  const mid = annexII ? 10 : 50;
  const high = annexII ? 100 : 500;
  const hermeticExemption = hermetic && (annexII ? charge < 2 : metric < 10);
  const residentialExemption = hermetic && residential && charge < 3;
  const exempt = hermeticExemption || residentialExemption;
  const belowThreshold = metric < low;
  const baseInterval = metric < mid ? 12 : metric < high ? 6 : 3;
  return {
    metric, low, mid, high, exempt, belowThreshold,
    baseInterval,
    interval: detection ? baseInterval * 2 : baseInterval,
    mandatoryDetection: metric >= high,
    unit: annexII ? 'kg Anhang-II-Gruppe-1-Gas' : 't CO₂e'
  };
}

function assessServiceRF(app, y, r, src, below, nuclear) {
  let legal = true, conditional = false, why = '';
  if (r.group === 'natural') why = 'Kein F-Gas: Die GWP-basierten Serviceverbote aus Art. 13 greifen nicht.';
  else if (src === 'none') why = 'Es wird kein Kältemittel nachgefüllt. Die hier geprüften Nachfüll-/Verwendungsverbote werden dadurch nicht ausgelöst.';
  else if (app === 'ac') {
    if (r.group === 'annex1' && r.gwp >= 2500 && y >= 2026) {
      if (y < 2032 && (src === 'reclaimed' || src === 'recycled')) {
        conditional = true; why = 'GWP ≥2.500: reclaimed/recycled ist bei Klima/WP noch bis 31.12.2031 zulässig.';
      } else {
        legal = false; why = y >= 2032 ? 'GWP ≥2.500: ab 01.01.2032 endet auch die reclaimed/recycled-Ausnahme.' : 'GWP ≥2.500: Frischware ist seit 01.01.2026 verboten.';
      }
    } else why = 'Für diesen GWP-Bereich greift im gewählten Jahr kein Art.-13-Serviceverbot für Klima/Wärmepumpen.';
  } else {
    if (r.gwp >= 2500 && y >= 2025 && !below) {
      if (y < 2030 && (src === 'reclaimed' || src === 'recycled')) {
        conditional = true; why = 'GWP ≥2.500: reclaimed/recycled ist für bestehende Kälteanlagen noch bis 31.12.2029 zulässig.';
      } else {
        legal = false; why = y >= 2030 ? 'GWP ≥2.500: ab 01.01.2030 ist die Verwendung zur Wartung/Instandhaltung nicht mehr zulässig.' : 'GWP ≥2.500: Frischware ist seit 01.01.2025 verboten.';
      }
    } else if (app === 'refrigeration' && r.gwp >= 750 && y >= 2032 && !below && !nuclear) {
      if (src === 'reclaimed' || src === 'recycled') {
        conditional = true; why = 'GWP ≥750: ab 2032 bei stationärer Kälte außer Chiller nur reclaimed/recycled zulässig.';
      } else {
        legal = false; why = 'GWP ≥750: ab 01.01.2032 ist Frischware für stationäre Kälteanlagen außer Chiller verboten.';
      }
    } else if (below && r.gwp >= 2500) {
      conditional = true; why = 'Produktkühlung unter −50 °C: für das 2.500er-Serviceverbot besteht eine gesetzliche Ausnahme. Sonderfall dokumentieren.';
    } else if (app === 'refrigeration' && nuclear && r.gwp >= 750 && y >= 2032) {
      conditional = true; why = 'Für die Kühlung von Kernkraftwerken besteht bei der 750er-Servicegrenze eine Sonderausnahme.';
    } else why = 'Für diesen GWP-Bereich greift im gewählten Jahr kein Serviceverbot nach den hier relevanten Art.-13-Grenzen.';
  }
  const cls = legal ? (conditional ? 'warn' : 'ok') : 'bad';
  return { legal, conditional, why, cls, label: cls === 'ok' ? 'zulässig' : cls === 'warn' ? 'bedingt zulässig' : 'nicht zulässig' };
}

const isCardExceptionEligible = ({ year, system, power }) =>
  system === 'chiller' && year >= 2027 && year <= 2030 && power > 0 && power <= 12;

const isSemiconductorExceptionEligible = ({ year, system, power, below50 }) =>
  system === 'chiller' && year >= 2027 && year <= 2029 && power > 0 && (power <= 12 || (power > 12 && below50));

function assessNewRF(rule, r) {
  if (!r || r.id === 'open') return { cls: 'info', label: 'nicht gewählt', reason: 'Kein Kältemittel ausgewählt.' };
  if (r.group === 'natural') return { cls: 'ok', label: 'zulässig', reason: r.name + ' ist kein fluoriertes Treibhausgas und liegt damit außerhalb der hier geprüften F-Gas-GWP-Grenze.' };
  if (rule.cardException && r.gwp >= 150) return { cls: 'warn', label: 'bedingt zulässig', reason: 'Für Druckluft-Kältetrockner gilt von 2027 bis 2030 eine befristete Ausnahme. Die Anlage muss nach Artikel 12 gekennzeichnet werden.' };
  if (rule.semiconductorException && ((rule.power <= 12 && r.gwp >= 150) || (rule.power > 12 && rule.below50 && r.gwp >= 750))) return { cls: 'warn', label: 'bedingt zulässig', reason: 'Für bestimmte Chiller in der Halbleiterfertigung gilt von 2027 bis 2029 eine befristete Ausnahme. Die Anlage muss nach Artikel 12 gekennzeichnet werden.' };
  const regularOk = (() => {
    if (rule.noFgas || rule.exception) return false;
    if (rule.limit === null) return true;
    if (rule.hfcOnly && r.group === 'annex2') return true;
    if (rule.onlyAnnex1 && r.group === 'annex2') return null;
    return r.gwp < rule.limit;
  })();
  if (regularOk === true) return { cls: 'ok', label: 'zulässig', reason: rule.limit !== null ? `${r.name} mit GWP ${fmt(r.gwp)} liegt unter der maßgeblichen Grenze ${fmt(rule.limit)}.` : `Für ${r.name} greift in der ausgewerteten Anlagenkategorie im gewählten Jahr keine strengere GWP-Obergrenze.` };
  if (rule.safety) {
    if (rule.fallback) {
      if (r.gwp < rule.fallback) return { cls: 'warn', label: 'bedingt zulässig', reason: `Nur über die ausgewählte Sicherheitsausnahme: GWP ${fmt(r.gwp)} liegt unter dem Sicherheits-Fallback ${fmt(rule.fallback)}. Die Notwendigkeit der Ausnahme muss standortbezogen nachgewiesen werden.` };
      return { cls: 'bad', label: 'nicht zulässig', reason: `GWP ${fmt(r.gwp)} liegt auch nicht unter dem Sicherheits-Fallback ${fmt(rule.fallback)}.` };
    }
    return { cls: 'warn', label: 'bedingt zu prüfen', reason: 'Die Sicherheitsausnahme ist ausgewählt. Die reguläre Grenze wird nicht erfüllt bzw. greift nicht eindeutig; die Ausnahme muss konkret und belastbar nachgewiesen werden.' };
  }
  if (rule.exception) return { cls: 'warn', label: 'Sonderfall', reason: 'Für die ausgewählte Produktkühlung unter −50 °C besteht bei dieser Stufe eine Ausnahme. Die konkrete Anwendbarkeit ist zu dokumentieren.' };
  if (regularOk === null) return { cls: 'warn', label: 'gesondert prüfen', reason: 'Die spezielle angezeigte Regel adressiert Anhang-I-F-Gase. Für dieses Anhang-II-Kältemittel sind weitere einschlägige Produktregeln separat zu prüfen.' };
  if (rule.noFgas) return { cls: 'bad', label: 'nicht zulässig', reason: `Ab ${rule.year} sind in dieser Anlagenkategorie grundsätzlich keine fluorierten Kältemittel mehr zulässig.` };
  return { cls: 'bad', label: 'nicht zulässig', reason: `${r.name} mit GWP ${fmt(r.gwp)} erreicht die erforderliche Grenze <${fmt(rule.limit)} nicht.` };
}

globalThis.FGasRules=Object.freeze({getLeakInspectionPlan,assessServiceRF,isCardExceptionEligible,isSemiconductorExceptionEligible,assessNewRF});
})();

