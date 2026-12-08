import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/rules.js';
const { assessNewRF, assessServiceRF, getLeakInspectionPlan, isCardExceptionEligible, isSemiconductorExceptionEligible } = globalThis.FGasRules;

test('Article 5 Annex I thresholds use strict lower bands and prescribed intervals', () => {
  assert.deepEqual([4.999, 5, 50, 500].map(tco2e => {
    const result = getLeakInspectionPlan({ charge: tco2e, gwp: 1000, group: 'annex1' });
    return [result.belowThreshold, result.interval, result.mandatoryDetection];
  }), [[true, 12, false], [false, 12, false], [false, 6, false], [false, 3, true]]);
});

test('leak detection doubles intervals and does not remove the 500 tCO2e requirement', () => {
  const result = getLeakInspectionPlan({ charge: 500, gwp: 1000, group: 'annex1', detection: true });
  assert.equal(result.interval, 6);
  assert.equal(result.mandatoryDetection, true);
});

test('Annex II group 1 uses kilogram thresholds', () => {
  assert.deepEqual([0.999, 1, 10, 100].map(charge => {
    const result = getLeakInspectionPlan({ charge, group: 'annex2' });
    return [result.belowThreshold, result.interval, result.mandatoryDetection];
  }), [[true, 12, false], [false, 12, false], [false, 6, false], [false, 3, true]]);
});

test('hermetic and residential exemptions apply only below their stated limits', () => {
  assert.equal(getLeakInspectionPlan({ charge: 9.99, gwp: 1000, group: 'annex1', hermetic: true }).exempt, true);
  assert.equal(getLeakInspectionPlan({ charge: 10, gwp: 1000, group: 'annex1', hermetic: true }).exempt, false);
  assert.equal(getLeakInspectionPlan({ charge: 2.99, gwp: 10000, group: 'annex1', hermetic: true, residential: true }).exempt, true);
  assert.equal(getLeakInspectionPlan({ charge: 3, gwp: 10000, group: 'annex1', hermetic: true, residential: true }).exempt, false);
  assert.equal(getLeakInspectionPlan({ charge: 1.99, group: 'annex2', hermetic: true }).exempt, true);
  assert.equal(getLeakInspectionPlan({ charge: 2, group: 'annex2', hermetic: true }).exempt, false);
});

test('Article 13 service dates distinguish fresh, reclaimed and recycled refrigerant', () => {
  const high = { id: 'R404A', group: 'annex1', gwp: 2500 };
  assert.equal(assessServiceRF('refrigeration', 2025, high, 'fresh', false, false).legal, false);
  assert.equal(assessServiceRF('refrigeration', 2029, high, 'reclaimed', false, false).conditional, true);
  assert.equal(assessServiceRF('refrigeration', 2030, high, 'recycled', false, false).legal, false);
  assert.equal(assessServiceRF('ac', 2031, high, 'reclaimed', false, false).conditional, true);
  assert.equal(assessServiceRF('ac', 2032, high, 'reclaimed', false, false).legal, false);
});

test('the 2032 GWP 750 service restriction applies to stationary refrigeration only', () => {
  const refrigerant = { id: 'R448A', group: 'annex1', gwp: 750 };
  assert.equal(assessServiceRF('refrigeration', 2032, refrigerant, 'fresh', false, false).legal, false);
  assert.equal(assessServiceRF('refrigeration', 2032, refrigerant, 'reclaimed', false, false).conditional, true);
  assert.equal(assessServiceRF('chiller', 2032, refrigerant, 'fresh', false, false).legal, true);
  assert.equal(assessServiceRF('refrigeration', 2032, refrigerant, 'fresh', false, true).conditional, true);
});

test('CARD exception eligibility is limited to chillers up to 12 kW in 2027–2030', () => {
  assert.equal(isCardExceptionEligible({ year: 2027, system: 'chiller', power: 12 }), true);
  assert.equal(isCardExceptionEligible({ year: 2030, system: 'chiller', power: 12.01 }), false);
  assert.equal(isCardExceptionEligible({ year: 2027, system: 'ac', power: 10 }), false);
  assert.equal(isCardExceptionEligible({ year: 2031, system: 'chiller', power: 12 }), false);
});

test('semiconductor exception follows both chiller power bands and dates', () => {
  assert.equal(isSemiconductorExceptionEligible({ year: 2027, system: 'chiller', power: 12, below50: false }), true);
  assert.equal(isSemiconductorExceptionEligible({ year: 2029, system: 'chiller', power: 12.01, below50: true }), true);
  assert.equal(isSemiconductorExceptionEligible({ year: 2029, system: 'chiller', power: 12.01, below50: false }), false);
  assert.equal(isSemiconductorExceptionEligible({ year: 2030, system: 'chiller', power: 12, below50: true }), false);
});

test('exception allowances stop at the qualifying GWP boundary and require label note', () => {
  const card = assessNewRF({ limit: 150, cardException: true }, { id: 'X', name: 'Testgas', group: 'annex1', gwp: 150 });
  assert.equal(card.label, 'bedingt zulässig');
  assert.match(card.reason, /Artikel 12/);
  const semi = assessNewRF({ limit: 750, power: 13, below50: true, semiconductorException: true }, { id: 'X', name: 'Testgas', group: 'annex1', gwp: 750 });
  assert.equal(semi.label, 'bedingt zulässig');
  assert.equal(assessNewRF({ limit: 750, power: 13, below50: false, semiconductorException: false }, { id: 'X', name: 'Testgas', group: 'annex1', gwp: 750 }).label, 'nicht zulässig');
});

