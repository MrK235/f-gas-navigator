import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/rules.js';
const {
  assessNewRF,
  assessNewRFOverview,
  assessServiceRF,
  getLeakInspectionPlan,
  findExceptionHints,
  getNewEquipmentRule,
  isCardExceptionEligible,
  isSemiconductorExceptionEligible
} = globalThis.FGasRules;

test('Article 5 Annex I thresholds use strict lower bands and prescribed intervals', () => {
  assert.deepEqual(
    [4.999, 5, 50, 500].map(tco2e => {
      const result = getLeakInspectionPlan({ charge: tco2e, gwp: 1000, group: 'annex1' });
      return [result.belowThreshold, result.interval, result.mandatoryDetection];
    }),
    [
      [true, 12, false],
      [false, 12, false],
      [false, 6, false],
      [false, 3, true]
    ]
  );
});

test('leak detection doubles intervals and does not remove the 500 tCO2e requirement', () => {
  const result = getLeakInspectionPlan({ charge: 500, gwp: 1000, group: 'annex1', detection: true });
  assert.equal(result.interval, 6);
  assert.equal(result.mandatoryDetection, true);
});

test('Annex II group 1 uses kilogram thresholds', () => {
  assert.deepEqual(
    [0.999, 1, 10, 100].map(charge => {
      const result = getLeakInspectionPlan({ charge, group: 'annex2' });
      return [result.belowThreshold, result.interval, result.mandatoryDetection];
    }),
    [
      [true, 12, false],
      [false, 12, false],
      [false, 6, false],
      [false, 3, true]
    ]
  );
});

test('hermetic and residential exemptions apply only below their stated limits', () => {
  assert.equal(getLeakInspectionPlan({ charge: 9.99, gwp: 1000, group: 'annex1', hermetic: true }).exempt, true);
  assert.equal(getLeakInspectionPlan({ charge: 10, gwp: 1000, group: 'annex1', hermetic: true }).exempt, false);
  assert.equal(
    getLeakInspectionPlan({ charge: 2.99, gwp: 10000, group: 'annex1', hermetic: true, residential: true }).exempt,
    true
  );
  assert.equal(
    getLeakInspectionPlan({ charge: 3, gwp: 10000, group: 'annex1', hermetic: true, residential: true }).exempt,
    false
  );
  assert.equal(getLeakInspectionPlan({ charge: 1.99, group: 'annex2', hermetic: true }).exempt, true);
  assert.equal(getLeakInspectionPlan({ charge: 2, group: 'annex2', hermetic: true }).exempt, false);
});

test('Article 13 service dates distinguish fresh, reclaimed and recycled refrigerant', () => {
  const high = { id: 'R404A', group: 'annex1', gwp: 2500 };
  assert.equal(assessServiceRF('refrigeration', 2025, high, 'virgin', false, false).legal, false);
  assert.equal(assessServiceRF('refrigeration', 2029, high, 'reclaimed', false, false).conditional, true);
  assert.equal(assessServiceRF('refrigeration', 2030, high, 'recycled', false, false).legal, false);
  assert.equal(assessServiceRF('ac', 2031, high, 'reclaimed', false, false).conditional, true);
  assert.equal(assessServiceRF('ac', 2032, high, 'reclaimed', false, false).legal, false);
});

test('the 2032 GWP 750 service restriction applies to stationary refrigeration only', () => {
  const refrigerant = { id: 'R448A', group: 'annex1', gwp: 750 };
  assert.equal(assessServiceRF('refrigeration', 2032, refrigerant, 'virgin', false, false).legal, false);
  assert.equal(assessServiceRF('refrigeration', 2032, refrigerant, 'reclaimed', false, false).conditional, true);
  assert.equal(assessServiceRF('chiller', 2032, refrigerant, 'virgin', false, false).legal, true);
  assert.equal(assessServiceRF('refrigeration', 2032, refrigerant, 'virgin', false, true).conditional, true);
});

test('CARD exception covers all three cases of (EU) 2026/1975 Art. 1 in 2027–2030', () => {
  assert.equal(isCardExceptionEligible({ year: 2027, system: 'chiller', power: 12 }), true);
  assert.equal(isCardExceptionEligible({ year: 2030, system: 'chiller', power: 12.01 }), false);
  for (const power of [10, 12, 12.01, 50])
    assert.equal(isCardExceptionEligible({ year: 2027, system: 'ac', acType: 'self', power }), true, `${power} kW`);
  assert.equal(isCardExceptionEligible({ year: 2027, system: 'ac', acType: 'self', power: 50.01 }), false);
  assert.equal(isCardExceptionEligible({ year: 2027, system: 'ac', acType: 'split', power: 10 }), false);
  assert.equal(isCardExceptionEligible({ year: 2031, system: 'ac', acType: 'self', power: 10 }), false);
  assert.equal(isCardExceptionEligible({ year: 2031, system: 'chiller', power: 12 }), false);
});

test('semiconductor exception follows both chiller power bands and dates', () => {
  assert.equal(isSemiconductorExceptionEligible({ year: 2027, system: 'chiller', power: 12, below50: false }), true);
  assert.equal(isSemiconductorExceptionEligible({ year: 2029, system: 'chiller', power: 12.01, below50: true }), true);
  assert.equal(
    isSemiconductorExceptionEligible({ year: 2029, system: 'chiller', power: 12.01, below50: false }),
    false
  );
  assert.equal(isSemiconductorExceptionEligible({ year: 2030, system: 'chiller', power: 12, below50: true }), false);
});

test('exception allowances stop at the qualifying GWP boundary and require label note', () => {
  const card = assessNewRF(
    { limit: 150, cardException: true },
    { id: 'X', name: 'Testgas', group: 'annex1', gwp: 150 }
  );
  assert.equal(card.label, 'bedingt zulässig');
  assert.match(card.reason, /Artikel 12/);
  const semi = assessNewRF(
    { limit: 750, power: 13, below50: true, semiconductorException: true },
    { id: 'X', name: 'Testgas', group: 'annex1', gwp: 750 }
  );
  assert.equal(semi.label, 'bedingt zulässig');
  assert.equal(
    assessNewRF(
      { limit: 750, power: 13, below50: false, semiconductorException: false },
      { id: 'X', name: 'Testgas', group: 'annex1', gwp: 750 }
    ).label,
    'nicht zulässig'
  );
});

/* ---------- Herkunft / Eingaben werden validiert (statt still als Frischware behandelt) ---------- */

test('assessServiceRF rejects unknown refrigerant origins and applications', () => {
  const gas = { id: 'R404A', group: 'annex1', gwp: 3922 };
  assert.throws(() => assessServiceRF('refrigeration', 2026, gas, 'fresh', false, false), RangeError);
  assert.throws(() => assessServiceRF('boiler', 2026, gas, 'virgin', false, false), RangeError);
});

test('service: "no refill" and natural refrigerants never trigger the GWP service bans', () => {
  const high = { id: 'R404A', group: 'annex1', gwp: 3922 };
  const none = assessServiceRF('refrigeration', 2035, high, 'none', false, false);
  assert.equal(none.legal, true);
  assert.equal(none.cls, 'ok');
  const co2 = assessServiceRF('refrigeration', 2035, { id: 'R744', group: 'natural', gwp: 1 }, 'virgin', false, false);
  assert.equal(co2.cls, 'ok');
  assert.match(co2.why, /Kein F-Gas/);
});

test('service: ac branch only bans Annex I gases (documented behaviour, see review P1)', () => {
  const customAnnex2 = { id: 'custom', group: 'annex2', gwp: 3000 };
  assert.equal(assessServiceRF('ac', 2026, customAnnex2, 'virgin', false, false).legal, true);
  assert.equal(assessServiceRF('refrigeration', 2026, customAnnex2, 'virgin', false, false).legal, false);
});

/* ---------- Anhang IV: Regelermittlung (vorher ungetestet im UI) ---------- */

const rule = (over = {}) =>
  getNewEquipmentRule({ year: 2026, system: 'refrigeration', refType: 'field', power: 0, ...over });
const summary = r => [r.limit, r.noFgas, r.tag];

test('Annex IV Nr. 5: stationary field-erected refrigeration steps from <2.500 to <150 in 2030', () => {
  assert.deepEqual(summary(rule({ year: 2025 })), [2500, false, 'GWP <2.500']);
  assert.deepEqual(summary(rule({ year: 2029 })), [2500, false, 'GWP <2.500']);
  assert.deepEqual(summary(rule({ year: 2030 })), [150, false, 'GWP <150']);
  const below50 = rule({ year: 2026, below50: true });
  assert.equal(below50.limit, null);
  assert.equal(below50.exception, true);
});

test('Annex IV Nr. 4: self-contained refrigeration is <150 from 2025', () => {
  assert.deepEqual(summary(rule({ refType: 'self', year: 2025 })), [150, false, 'GWP <150']);
});

test('Annex IV Nr. 6: central multipack uses the 40 kW boundary and cascade primary circuit', () => {
  const base = { refType: 'multipack', year: 2026 };
  assert.equal(rule({ ...base, power: 40 }).limit, 150);
  assert.equal(rule({ ...base, power: 40, cascade: true }).limit, 1500);
  assert.equal(rule({ ...base, power: 40 }).onlyAnnex1, true);
  const small = rule({ ...base, power: 39.9 });
  assert.equal(small.limit, 2500);
  assert.match(small.scope, /allgemeine Kälteregel/);
  assert.ok(small.note, 'der Rückfall auf die allgemeine Regel wird im Ergebnis erklärt (Review P4)');
});

test('Annex IV Nr. 7: chiller thresholds at 12 kW and the 2027 / 2032 steps', () => {
  const chiller = over => getNewEquipmentRule({ year: 2026, system: 'chiller', power: 10, ...over });
  assert.deepEqual(summary(chiller({ year: 2026 })), [2500, false, 'HFKW <2.500']);
  assert.deepEqual(summary(chiller({ year: 2027 })), [150, false, 'GWP <150']);
  assert.deepEqual(summary(chiller({ year: 2032 })), [null, true, 'kein F-Gas']);
  assert.deepEqual(summary(chiller({ year: 2027, power: 12.5 })), [750, false, 'GWP <750']);
  assert.deepEqual(summary(chiller({ year: 2040, power: 12.5 })), [750, false, 'GWP <750']);
});

test('Annex IV Nr. 8: self-contained AC bands (≤12, ≤50, >50 kW) with the 750 safety fallback', () => {
  const ac = over => getNewEquipmentRule({ year: 2027, system: 'ac', acType: 'self', power: 10, ...over });
  assert.deepEqual(summary(ac()), [150, false, 'GWP <150']);
  assert.equal(ac().fallback, 750);
  assert.deepEqual(summary(ac({ power: 30, year: 2026 })), [null, false, 'Keine spezifische neue GWP-Stufe']);
  assert.equal(ac({ power: 30 }).limit, 150);
  assert.equal(ac({ power: 80, year: 2029 }).limit, null);
  assert.equal(ac({ power: 80, year: 2030 }).limit, 150);
  assert.equal(ac({ year: 2032 }).noFgas, true);
});

test('Annex IV Nr. 9: split AC depends on kW band, air/water vs. air/air and mono-split', () => {
  const split = over =>
    getNewEquipmentRule({ year: 2027, system: 'ac', acType: 'split', power: 8, splitKind: 'airwater', ...over });
  assert.equal(split().limit, 150);
  assert.equal(split({ splitKind: 'airair' }).limit, null);
  assert.equal(split({ splitKind: 'airair', year: 2029 }).limit, 150);
  assert.equal(split({ year: 2035 }).noFgas, true);
  assert.equal(split({ power: 20, year: 2029 }).limit, 750);
  assert.equal(split({ power: 20, year: 2033 }).limit, 150);
  const mono = split({ year: 2025, splitKind: 'other', monoSplit: true });
  assert.deepEqual(summary(mono), [750, false, 'Mono-Split: GWP <750']);
  assert.equal(mono.onlyAnnex1, true);
});

test('exceptions are only attached when their eligibility conditions hold', () => {
  const chiller = over =>
    getNewEquipmentRule({ year: 2028, system: 'chiller', power: 10, card: true, semiconductor: true, ...over });
  assert.equal(chiller().cardException, true);
  assert.equal(chiller().semiconductorException, true);
  assert.equal(chiller({ year: 2031 }).cardException, false);
  assert.equal(chiller({ power: 20 }).cardException, false);
  assert.equal(chiller({ power: 20 }).semiconductorException, false);
  assert.equal(chiller({ power: 20, below50: true }).semiconductorException, true);
});

test('unknown technology is rejected', () => {
  assert.throws(() => getNewEquipmentRule({ year: 2026, system: 'sauna' }), RangeError);
});

/* ---------- Überblicksbewertung nutzt strukturierte Timeline statt Textparsing ---------- */

test('overview downgrades gases that a later, already fixed step excludes', () => {
  const r32 = { id: 'R32', name: 'R32', group: 'annex1', gwp: 675 };
  const r290 = { id: 'R290', name: 'R290', group: 'natural', gwp: 0.02 };
  const r454c = { id: 'R454C', name: 'R454C', group: 'annex1', gwp: 146 };
  const now = getNewEquipmentRule({ year: 2028, system: 'ac', acType: 'split', power: 20 });
  assert.equal(assessNewRF(now, r32).cls, 'ok');
  const later = assessNewRFOverview(now, r32);
  assert.equal(later.cls, 'warn');
  assert.match(later.reason, /GWP <150 ab 2033/);
  assert.equal(assessNewRFOverview(now, r290).cls, 'ok');
  const small = getNewEquipmentRule({ year: 2030, system: 'chiller', power: 10 });
  assert.match(assessNewRFOverview(small, r454c).reason, /nicht fluorierte/);
});

test('overview text does not depend on German display wording (no regex on labels)', () => {
  const rewritten = getNewEquipmentRule({ year: 2028, system: 'ac', acType: 'split', power: 20 });
  rewritten.timeline.forEach(entry => {
    entry.text = 'umformuliert';
  });
  const r32 = { id: 'R32', name: 'R32', group: 'annex1', gwp: 675 };
  assert.equal(assessNewRFOverview(rewritten, r32).cls, 'warn');
});

test('status vocabulary is limited to four terms', () => {
  const allowed = new Set(['zulässig', 'bedingt zulässig', 'nicht zulässig', 'gesondert prüfen', 'nicht gewählt']);
  const gases = [
    { id: 'a', name: 'A', group: 'annex1', gwp: 100 },
    { id: 'b', name: 'B', group: 'annex1', gwp: 3000 },
    { id: 'c', name: 'C', group: 'annex2', gwp: 1 },
    { id: 'd', name: 'D', group: 'natural', gwp: 1 }
  ];
  for (const year of [2025, 2027, 2030, 2033, 2036])
    for (const system of ['refrigeration', 'chiller', 'ac'])
      for (const safety of [false, true]) {
        const r = getNewEquipmentRule({ year, system, power: 30, safety, below50: safety });
        for (const g of gases) assert.ok(allowed.has(assessNewRF(r, g).label), `${year}/${system}/${g.id}`);
      }
});

/* ---------- Rechtsprüfung 2026/2702: Ausfuhrgenehmigung ändert Anhang IV Nr. 9a nicht ---------- */

const monoRule = (over = {}) =>
  getNewEquipmentRule({
    year: 2026,
    system: 'ac',
    acType: 'split',
    power: 5,
    splitKind: 'airair',
    monoSplit: true,
    ...over
  });
const r410a = { id: 'R410A', name: 'R410A', group: 'annex1', gwp: 2088 };

test('Nr. 9a remains binding from 2025 through and beyond the export derogation, with or without safety', () => {
  for (const year of [2025, 2026, 2027, 2029, 2033, 2035, 2045])
    for (const power of [5, 20])
      for (const splitKind of ['airair', 'airwater'])
        for (const safety of [false, true]) {
          const rule = monoRule({ year, power, splitKind, safety });
          const result = assessNewRF(rule, r410a);
          assert.equal(rule.monoSplitRestriction, true);
          assert.equal(result.cls, 'bad', `${year}/${power}/${splitKind}/${safety}`);
          assert.match(result.reason, /Nr\. 9a/);
          assert.equal(assessNewRFOverview(rule, r410a).cls, 'bad');
        }
  const earlier = monoRule({ year: 2024, safety: true });
  assert.equal(earlier.monoSplitRestriction, false);
  assert.equal(assessNewRF(earlier, r410a).cls, 'ok');
});

test('Nr. 9a GWP boundary is strict even when site safety is selected', () => {
  for (const safety of [false, true]) {
    const rule = monoRule({ safety });
    assert.equal(assessNewRF(rule, { ...r410a, gwp: 749.99 }).cls, 'ok');
    assert.equal(assessNewRF(rule, { ...r410a, gwp: 750 }).cls, 'bad');
    assert.equal(assessNewRF(rule, { ...r410a, gwp: 750.01 }).cls, 'bad');
  }
});

test('later Split safety exceptions remain available without weakening Nr. 9a', () => {
  const r32 = { id: 'R32', name: 'R32', group: 'annex1', gwp: 675 };
  assert.equal(assessNewRF(monoRule(), r32).cls, 'ok');
  for (const [year, splitKind, power] of [
    [2027, 'airwater', 5],
    [2029, 'airair', 5],
    [2033, 'airair', 20],
    [2035, 'airair', 5]
  ]) {
    assert.equal(assessNewRF(monoRule({ year, splitKind, power }), r32).cls, 'bad');
    assert.equal(assessNewRF(monoRule({ year, splitKind, power, safety: true }), r32).cls, 'warn');
  }
  assert.equal(assessNewRF(monoRule({ monoSplit: false }), r410a).cls, 'ok');
  assert.equal(assessNewRF(monoRule({ monoSplit: false, year: 2029, safety: true }), r410a).cls, 'warn');
});

test('Nr. 9a only applies to selected qualifying Split systems and Annex I gases', () => {
  for (const over of [
    { system: 'ac', acType: 'self' },
    { system: 'chiller' },
    { system: 'refrigeration' },
    { monoSplit: false }
  ]) {
    assert.equal(monoRule(over).monoSplitRestriction, false);
  }
  const annexII = { id: 'custom', name: 'Anhang II', group: 'annex2', gwp: 800 };
  const natural = { id: 'R290', name: 'R290', group: 'natural', gwp: 0.02 };
  const result = assessNewRF(monoRule({ safety: true }), annexII);
  assert.equal(result.cls, 'warn');
  assert.match(result.reason, /Anhang-I-F-Gase/);
  assert.equal(assessNewRF(monoRule({ safety: true }), natural).cls, 'ok');
});

test('export decision does not change R410A service, leak inspection or existing Chiller exceptions', () => {
  for (const year of [2026, 2027, 2032]) {
    assert.equal(assessServiceRF('ac', year, r410a, 'virgin', false, false).cls, 'ok');
  }
  const leak = getLeakInspectionPlan({ charge: 3, gwp: r410a.gwp, group: r410a.group });
  assert.equal(leak.belowThreshold, false);
  assert.equal(leak.interval, 12);
  for (const exception of ['card', 'semiconductor']) {
    const rule = getNewEquipmentRule({ year: 2027, system: 'chiller', power: 10, [exception]: true });
    assert.equal(rule.monoSplitRestriction, false);
    assert.equal(assessNewRF(rule, r410a).cls, 'warn');
  }
});

/* ---------- 1.2.2: Kältetrockner, Bauart der Split-Anlage, Hinweise auf befristete Ausnahmen ---------- */

const { default: legalSources } = await import('../data/legal-sources.json', { with: { type: 'json' } });
const r134a = { id: 'R134a', name: 'R134a', group: 'annex1', gwp: 1430 };

test('self-contained compressed-air dryers up to 50 kW are conditionally allowed with the CARD option', () => {
  for (const power of [10, 30]) {
    const base = { year: 2027, system: 'ac', acType: 'self', power };
    assert.equal(assessNewRF(getNewEquipmentRule(base), r134a).cls, 'bad');
    assert.equal(assessNewRF(getNewEquipmentRule({ ...base, card: true }), r134a).cls, 'warn');
  }
  const large = getNewEquipmentRule({ year: 2030, system: 'ac', acType: 'self', power: 60, card: true });
  assert.equal(assessNewRF(large, r134a).cls, 'bad');
});

test('split without a stated design is never shown as allowed when Nr. 9a could forbid it', () => {
  const open = monoRule({ monoSplit: null });
  assert.equal(open.monoSplitOpen, true);
  const result = assessNewRF(open, r410a);
  assert.equal(result.label, 'gesondert prüfen');
  assert.match(result.reason, /Nr\. 9a/);
  assert.equal(assessNewRFOverview(open, r410a).cls, 'warn');
  assert.equal(assessNewRF(open, { ...r410a, gwp: 749.99 }).cls, 'ok');
  assert.equal(assessNewRF(open, { ...r410a, group: 'annex2' }).cls, 'ok');
  // Ein bereits greifendes Verbot wird nicht abgeschwächt.
  assert.equal(assessNewRF(monoRule({ monoSplit: null, year: 2029 }), r410a).cls, 'bad');
  assert.equal(monoRule({ monoSplit: false }).monoSplitOpen, false);
  assert.equal(monoRule({ monoSplit: null, acType: 'self' }).monoSplitOpen, false);
});

test('exception hints follow device type, capacity band and dates of the regulations', () => {
  const ids = over =>
    findExceptionHints({ year: 2027, system: 'chiller', power: 10, ...over }, legalSources.exceptions)
      .map(hint => hint.exception.id)
      .sort();
  assert.deepEqual(ids(), ['machineTools', 'medicalChillers']);
  assert.deepEqual(ids({ year: 2029 }), ['machineTools']);
  assert.deepEqual(ids({ year: 2026 }), []);
  assert.deepEqual(ids({ year: 2031 }), []);
  assert.deepEqual(ids({ power: 12.01 }), []);
  const self = over => ids({ system: 'ac', acType: 'self', ...over });
  assert.deepEqual(self({ power: 10 }), ['indoorHeatPumps', 'laundry']);
  assert.deepEqual(self({ power: 20 }), ['laundry']);
  assert.deepEqual(self({ power: 20.01 }), ['indoorHeatPumps', 'laundry']);
  assert.deepEqual(self({ power: 50.01 }), []);
  assert.deepEqual(self({ power: 10, year: 2029 }), []);
  assert.deepEqual(self({ power: 11, year: 2030 }), ['laundry']);
  const split = splitKind => ids({ system: 'ac', acType: 'split', splitKind });
  assert.deepEqual(split('airwater'), ['indoorHeatPumps']);
  assert.deepEqual(split('airair'), []);
  const fridge = (year, refType = 'self') => ids({ system: 'refrigeration', refType, year, power: 0 });
  assert.deepEqual(fridge(2026), ['blood', 'cryogenic', 'foodService', 'laboratory']);
  assert.deepEqual(fridge(2027), ['cryogenic', 'laboratory']);
  assert.deepEqual(fridge(2027, 'field'), []);
});
