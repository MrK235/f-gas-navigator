import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const read = file => readFile(new URL(`../${file}`, import.meta.url), 'utf8');
const scripts = await Promise.all(['js/rules.js', 'js/legal-data.js', 'js/app.js'].map(read));

async function openApp(t, { standalone = false, hash = '' } = {}) {
  const html = await read(standalone ? 'MELZER f-gas-navigator-standalone.html' : 'index.html');
  const dom = new JSDOM(html, {
    url: `https://example.test/navigator/${hash}`,
    runScripts: 'outside-only',
    pretendToBeVisual: true
  });
  const { window } = dom;
  t.after(() => window.close());
  const { document } = window;
  const NativeDate = window.Date;
  let now = new NativeDate(2026, 11, 31, 23, 59).getTime();
  window.Date = class extends NativeDate {
    constructor(...args) {
      super(...(args.length ? args : [now]));
    }
    static now() {
      return now;
    }
  };
  window.scrollTo = () => {};
  window.HTMLElement.prototype.scrollIntoView = () => {};
  window.matchMedia = () => ({ matches: false, addEventListener() {} });
  const nativePrint = () => window.dispatchEvent(new window.Event('beforeprint'));
  let printCalls = 0;
  window.print = () => {
    printCalls++;
    nativePrint();
  };

  if (standalone) {
    for (const script of document.querySelectorAll('script')) window.eval(script.textContent);
  } else {
    for (const source of scripts) window.eval(source);
  }
  const $ = id => document.getElementById(id);
  const set = (id, value, commit = true) => {
    const field = $(id);
    field.value = value;
    field.dispatchEvent(new window.Event('input', { bubbles: true }));
    if (commit) field.dispatchEvent(new window.Event('change', { bubbles: true }));
  };
  return {
    $,
    set,
    route: name => $(`tab-${name}`).click(),
    click: (route, action) => $(`ws-${route}`).querySelector(`[data-action="${action}"]`).click(),
    nativePrint,
    printCalls: () => printCalls,
    nextYear: () => {
      now = new NativeDate(2027, 0, 1, 0, 1).getTime();
    },
    applyHash: hash => {
      window.history.replaceState(null, '', hash);
      window.dispatchEvent(new window.HashChangeEvent('hashchange'));
    },
    printResult: () => $('print-result').textContent,
    printInput: label =>
      [...$('print-inputs').rows].find(row => row.cells[0].textContent === label)?.cells[1].textContent
  };
}

for (const standalone of [false, true]) {
  const mode = standalone ? 'Standalone' : 'PWA shell';

  test(`${mode}: PDF button rejects invalid values, native print omits stale result, valid recovery`, async t => {
    const app = await openApp(t, { standalone });
    const { $, set, click, printResult, printInput, nativePrint, printCalls } = app;
    click('leak', 'pdf');
    assert.equal(printCalls(), 1);
    assert.equal(printInput('Füllmenge'), '10 kg');
    assert.match(printResult(), /alle 12 Monate/);
    assert.match(printResult(), /13,96/);
    assert.ok([...$('print-result').querySelectorAll('details')].every(d => d.open));
    assert.ok([...$('leak-result').querySelectorAll('details')].every(d => !d.open));

    for (const invalid of ['-1', '']) {
      set('l-charge', invalid, false);
      assert.ok($('leak-result').classList.contains('is-stale'));
      click('leak', 'pdf');
      assert.equal(printCalls(), 1);
      assert.equal($('l-charge').getAttribute('aria-invalid'), 'true');
      nativePrint();
      assert.match(printResult(), /Keine Bewertung möglich/);
      assert.doesNotMatch(printResult(), /13,96|alle 12 Monate/);
      assert.equal(printInput('Füllmenge'), `${invalid} kg`);
      assert.match($('leak-result').textContent, /alle 12 Monate/);
    }

    // No input event: beforeprint must recompute from the actual current fields.
    $('l-charge').value = '50';
    nativePrint();
    assert.equal(printInput('Füllmenge'), '50 kg');
    assert.match(printResult(), /69,8/);
    assert.match(printResult(), /alle 6 Monate/);
    set('l-charge', '50');
    click('leak', 'pdf');
    assert.equal(printCalls(), 2);
    assert.doesNotMatch(printResult(), /Keine Bewertung möglich/);
  });

  test(`${mode}: both mixture metrics, required intervals and unknown custom cases in screen and print`, async t => {
    const app = await openApp(t, { standalone });
    const { $, set, click, printResult, nativePrint, applyHash } = app;
    for (const [hash, interval, mass] of [
      ['#leak?rf=R455A&charge=1.4&det=no', 12, '1,057'],
      ['#leak?rf=R513A&charge=2&det=yes', 24, '1,12'],
      ['#leak?rf=R449A&charge=55.9&det=no', 6, '14,1427'],
      ['#leak?rf=R455A&charge=135&det=no', 3, '101,925']
    ]) {
      applyHash(hash);
      click('leak', 'pdf');
      for (const result of [$('leak-result').textContent, printResult()]) {
        assert.match(result, new RegExp(`alle ${interval} Monate`));
        assert.match(result, /Bewertungsmenge Anhang I/);
        assert.match(result, /Bewertungsmenge Anhang II Gruppe 1/);
        assert.ok(result.includes(mass));
      }
    }
    assert.match(printResult(), /Leckage-Erkennungssystem vorgeschrieben/);
    applyHash('#leak?rf=custom&charge=1.4&grp=annex1&gwp=146');
    nativePrint();
    assert.match(printResult(), /Keine Bewertung möglich/);
    assert.doesNotMatch(printResult(), /Keine regelmäßige Pflicht/);
    assert.match($('leak-result').textContent, /Zusammensetzung ungeklärt/);
    applyHash('#leak?rf=R999&charge=1');
    assert.match($('leak-result').textContent, /Keine Bewertung möglich/);
    applyHash('#leak?rf=custom&charge=5&grp=annex1pure&gwp=1000');
    nativePrint();
    assert.match(printResult(), /alle 12 Monate/);
    set('l-charge', '4.999999999');
    nativePrint();
    assert.match(printResult(), /Keine regelmäßige Pflicht/);
    assert.match(printResult(), /< 5/);
    set('l-charge', '5');
    nativePrint();
    assert.match(printResult(), /≥ 5/);
    assert.match(printResult(), /alle 12 Monate/);
  });

  test(`${mode}: invalid Service year and Neuanlage power cannot print an earlier evaluation`, async t => {
    const app = await openApp(t, { standalone });
    app.route('service');
    app.click('service', 'pdf');
    assert.equal(app.printCalls(), 1);
    app.set('s-year', '2046');
    app.click('service', 'pdf');
    assert.equal(app.printCalls(), 1);
    app.nativePrint();
    assert.match(app.printResult(), /Keine Bewertung möglich/);
    assert.match(app.printResult(), /ganzzahliges Jahr/);
    app.route('new');
    app.set('n-system', 'chiller');
    app.set('n-power', '0');
    app.click('new', 'pdf');
    assert.equal(app.printCalls(), 1);
    app.nativePrint();
    assert.match(app.printResult(), /Keine Bewertung möglich/);
    assert.match(app.printResult(), /größer als 0 kW/);
  });

  test(`${mode}: year reset is local to active route and uses new calendar year without reload`, async t => {
    const app = await openApp(t, { standalone });
    const { $, route, set, click, nextYear, applyHash } = app;
    assert.equal($('s-year').value, '2026');
    assert.equal($('n-year').value, '2026');
    route('service');
    set('s-year', '2032');
    route('new');
    set('n-year', '2035');
    route('leak');
    click('leak', 'reset');
    assert.equal($('s-year').value, '2032');
    assert.equal($('n-year').value, '2035');
    nextYear();
    route('new');
    click('new', 'reset');
    assert.equal($('n-year').value, '2027');
    assert.equal($('s-year').value, '2032');

    // Old links without an explicit year use today's year; explicit years remain pinned.
    applyHash('#service?rf=R449A');
    assert.equal($('s-year').value, '2027');
    applyHash('#service?rf=R449A&year=2026');
    assert.equal($('s-year').value, '2026');
    app.nativePrint();
    assert.equal(app.printInput('Jahr der Maßnahme'), '2026');
    assert.match(app.printResult(), /2026/);
    click('service', 'reset');
    assert.equal($('s-year').value, '2027');
  });
}

test('print stylesheet suppresses live workspaces and exposes dedicated print output', async () => {
  const css = await read('css/styles.css');
  const print = css.slice(css.indexOf('@media print'));
  assert.match(print, /\.workspace\s*\{\s*display:\s*none\s*!important/);
  assert.match(print, /\.print-only\s*\{\s*display:\s*block/);
  assert.match(await read('index.html'), /<section class="print-only" id="print-top"[\s\S]*?id="print-result"/);
});
