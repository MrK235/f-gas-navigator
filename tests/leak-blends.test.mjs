import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/rules.js';
const { getLeakAssessment: assess } = globalThis.FGasRules;
const plan = (id, charge, extra = {}) => assess({ refrigerant: { id }, charge, ...extra });

test('all supported mixtures: independent Annex I tonnes and Annex II kilograms at 100 kg', () => {
  // Independent hand calculations from UBA 12/2026 mass fractions + Annex I GWP.
  const expectations = {
    R404A: [392.16, 0],
    R410A: [208.75, 0],
    R448A: [138.58, 27],
    R449A: [139.6035, 25.3],
    R450A: [60.06, 58],
    R513A: [62.92, 56],
    R515B: [28.658, 91.1],
    R454B: [46.5075, 31.1],
    R454C: [14.5125, 78.5],
    R455A: [14.5125, 75.5]
  };
  for (const [id, [t, kg]] of Object.entries(expectations)) {
    const p = plan(id, 100);
    assert.equal(p.known, true, id);
    assert.equal(p.annex1T, t, id);
    assert.equal(p.annex2Kg, kg, id);
    assert.equal(p.fluorinatedKg, id === 'R455A' ? 97 : 100, id);
  }
});

test('UBA fixture R455A and R513A require inspections despite low Annex I quantity', () => {
  for (const [id, charge, t, kg] of [
    ['R455A', 1.4, 0.203175, 1.057],
    ['R513A', 2, 1.2584, 1.12]
  ]) {
    const p = plan(id, charge);
    assert.equal(p.annex1T, t);
    assert.equal(p.annex2Kg, kg);
    assert.equal(p.required, true);
    assert.equal(p.interval, 12);
    assert.equal(plan(id, charge, { detection: true }).interval, 24);
  }
  assert.equal(plan('R455A', 1.32).required, false);
  assert.equal(plan('R513A', 1.78).required, false);
});
test('shortest required interval governs, and either group triggers Art. 6', () => {
  assert.equal(plan('R455A', 15).interval, 6);
  assert.equal(plan('R455A', 135).interval, 3);
  assert.equal(plan('R455A', 135).mandatoryDetection, true);
  assert.equal(plan('R455A', 135, { detection: true }).interval, 6);
  assert.equal(plan('R449A', 38).interval, 6); // 53.05 t Annex I; 9.614 kg Annex II
  assert.equal(plan('R449A', 360).mandatoryDetection, true); // Annex I reaches 500 before Annex II reaches 100
  assert.equal(plan('R449A', 360).interval, 3);
  assert.equal(plan('R449A', 55.9).interval, 6);
  assert.equal(plan('R449A', 55.9, { detection: true }).interval, 12);
});
test('pure fluorinated gases and natural refrigerants; strict boundary comparisons', () => {
  for (const id of ['R1234yf', 'R1234ze', 'R1233zd']) {
    assert.equal(plan(id, 0.999999999).required, false);
    assert.equal(plan(id, 1).interval, 12);
    assert.equal(plan(id, 9.999999999).interval, 12);
    assert.equal(plan(id, 10).interval, 6);
    assert.equal(plan(id, 99.999999999).mandatoryDetection, false);
    assert.equal(plan(id, 100).interval, 3);
    assert.equal(plan(id, 100).mandatoryDetection, true);
  }
  for (const id of ['R744', 'R290', 'R717']) {
    const p = plan(id, 1000);
    assert.equal(p.known, true);
    assert.equal(p.required, false);
    assert.equal(p.plans.length, 0);
  }
  const custom = charge => assess({ charge, refrigerant: { id: 'custom', group: 'annex1pure', gwp: 1000 } });
  assert.equal(custom(4.999999999).required, false);
  assert.equal(custom(5).interval, 12);
  assert.equal(custom(49.999999999).interval, 12);
  assert.equal(custom(50).interval, 6);
  assert.equal(custom(499.999999999).mandatoryDetection, false);
  assert.equal(custom(500).interval, 3);
  assert.equal(custom(500).mandatoryDetection, true);
});
test('hermetic exceptions are checked for each group, residential exception uses total F-gas mass', () => {
  const h = { hermetic: true };
  assert.equal(plan('R455A', 2.64, h).required, false);
  assert.equal(plan('R455A', 2.65, h).interval, 12);
  assert.equal(plan('R449A', 7.15, h).required, false);
  assert.equal(plan('R449A', 7.17, h).interval, 12);
  assert.equal(plan('R1234yf', 1.999999999, h).required, false);
  assert.equal(plan('R1234yf', 2, h).interval, 12);
  assert.equal(plan('R513A', 3.6, h).interval, 12);
  // R455A includes 3 % CO2, which is not an F-gas for the residential exception.
  const res = { hermetic: true, residential: true };
  assert.equal(plan('R455A', 3.05, res).required, false);
  assert.equal(plan('R455A', 3.1, res).interval, 12);
  assert.equal(plan('R1234yf', 2.999999999, res).required, false);
  assert.equal(plan('R1234yf', 3, res).interval, 12);
  assert.equal(plan('R1234yf', 2.5, { residential: true }).interval, 12);
});
test('unknown or legacy custom mixture is not evaluated as exempt', () => {
  assert.equal(plan('R999', 3).known, false);
  assert.equal(plan('toString', 3).known, false);
  assert.equal(assess({ charge: 1, refrigerant: { id: 'custom', group: 'annex1', gwp: 150 } }).known, false);
  assert.equal(assess({ charge: 1, refrigerant: { id: 'custom', group: 'annex1pure', gwp: 0 } }).known, false);
  assert.equal(assess({ charge: 1, refrigerant: { id: 'custom', group: 'annex2' } }).interval, 12);
  assert.equal(plan('R455A', -1).known, false);
  assert.equal(plan('R455A', Infinity).known, false);
});
