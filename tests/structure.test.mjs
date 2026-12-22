import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { sync } from '../scripts/sync.mjs';
import { renderStandalone } from '../scripts/build-standalone.mjs';

const read = file => readFile(new URL(`../${file}`, import.meta.url), 'utf8');
const lf = text => text.replace(/\r\n/g, '\n');

test('browser JavaScript files parse without a transpiler', async () => {
  for (const file of [
    'js/rules.js',
    'js/legal-data.js',
    'js/app.js',
    'js/pwa.js',
    'js/theme-init.js',
    'service-worker.js'
  ]) {
    const source = (await read(file)).replace(/^import\s+[^;]+;\s*/, '');
    assert.doesNotThrow(() => new Function(source), file);
  }
});

test('app shell loads external modular assets and contains no embedded logo payload', async () => {
  const html = await read('index.html');
  assert.match(html, /\.\/css\/styles\.css/);
  assert.match(html, /\.\/js\/app\.js/);
  assert.match(html, /\.\/js\/rules\.js/);
  assert.doesNotMatch(html, /type="module"/);
  assert.ok(html.indexOf('./js/rules.js') < html.indexOf('./js/legal-data.js'));
  assert.ok(html.indexOf('./js/legal-data.js') < html.indexOf('./js/app.js'));
  assert.match(html, /\.\/assets\/logo\.png/);
  assert.doesNotMatch(html, /data:image\/png;base64,/);
});

test('the logo is committed as a real, small PNG (no base64 detour)', async () => {
  const buffer = await readFile(new URL('../assets/logo.png', import.meta.url));
  assert.equal(buffer.subarray(1, 4).toString(), 'PNG');
  assert.ok(buffer.length < 30 * 1024, `logo.png ist ${buffer.length} Bytes`);
  await assert.rejects(access(new URL('../assets/logo.png.b64', import.meta.url)));
});

test('release metadata is in sync: version, Logikstand, legal register, service-worker cache name', async () => {
  const stale = await sync({ check: true });
  assert.deepEqual(stale, [], `Bitte "npm run sync" ausführen: ${stale.join(', ')}`);
  const pkg = JSON.parse(await read('package.json'));
  assert.match(await read('service-worker.js'), new RegExp(`const VERSION = '${pkg.version.replace(/\./g, '\\.')}'`));
  await import('../js/rules.js');
  await import('../js/legal-data.js');
  assert.equal(globalThis.FGasRules.RULES_VERSION, pkg.version);
  assert.equal(globalThis.FGasLegal.appVersion, pkg.version);
  // Skripte und Styles tragen die Version in der URL, damit nie Dateien verschiedener Versionen gemischt werden.
  const assets = [...(await read('index.html')).matchAll(/"\.\/(?:css|js)\/[^"]+"/g)].map(m => m[0]);
  assert.equal(assets.length, 7);
  for (const asset of assets) assert.ok(asset.endsWith(`?v=${pkg.version}"`), asset);
});

test('standalone HTML is up to date and self-contained', async () => {
  const html = await read('MELZER f-gas-navigator-standalone.html');
  assert.equal(
    lf(html),
    lf(await renderStandalone()),
    'Standalone-Datei ist veraltet – "npm run build:standalone" ausführen'
  );
  assert.match(html, /globalThis\.FGasRules/);
  assert.match(html, /globalThis\.FGasLegal/);
  assert.match(html, /data:image\/png;base64,/);
  assert.doesNotMatch(html, /<script[^>]+src=/);
  assert.doesNotMatch(html, /<link rel="stylesheet"/);
  assert.doesNotMatch(html, /type="module"/);
  assert.doesNotMatch(html, /\?v=\d/);
});

test('every legal link of the app comes from the register', async () => {
  const app = await read('js/app.js');
  assert.doesNotMatch(app, /https?:\/\/eur-lex/, 'EUR-Lex-URLs gehören in data/legal-sources.json');
  const { default: register } = await import('../data/legal-sources.json', { with: { type: 'json' } });
  for (const key of [
    'leakArt5',
    'leakArt6',
    'serviceArt13a',
    'serviceArt13b',
    'annexIVRefrigeration',
    'annexIVChiller',
    'annexIVAcSelf',
    'annexIVAcSplit',
    'exportArt22'
  ]) {
    assert.ok(register.references[key].page > 0, key);
  }
});

test('UI markup: every control has a label, tabs/fieldsets are semantic, numeric fields allow decimals', async () => {
  const html = await read('index.html');
  for (const id of ['l-group', 's-group', 'n-group'])
    assert.match(html, new RegExp(`<label[^>]*for="${id}"`), `${id} ohne Label`);
  assert.doesNotMatch(html, /role="radiogroup"/);
  assert.match(html, /role="tablist"/);
  assert.doesNotMatch(html, /aria-pressed/);
  assert.doesNotMatch(html, /style="/, 'Inline-Styles gehören ins CSS');
  for (const id of ['l-charge', 'l-gwp', 's-gwp', 'n-gwp', 'n-power']) {
    assert.match(html, new RegExp(`id="${id}"[^>]*step="any"`, 's'), `${id} braucht step="any"`);
  }
  assert.match(html, /id="live-status"[^>]*role="status"/);
  assert.match(html, /class="toast"[^>]*role="status"/);
});

test('CSS: selects have a chevron, minimum font size is 12px, checkbox rule is scoped', async () => {
  const css = await read('css/styles.css');
  assert.match(css, /select\s*\{[^}]*background-image:\s*var\(--chevron\)/s);
  const sizes = [...css.matchAll(/font-size:\s*([\d.]+)px/g)].map(m => Number(m[1]));
  assert.ok(Math.min(...sizes) >= 12, `kleinste Schrift: ${Math.min(...sizes)}px`);
  assert.match(css, /input:not\(\[type='checkbox'\]\):not\(\[type='radio'\]\)/);
});

test('2026/2702 is a Split legal reference, not a calculator exception', async () => {
  const { default: register } = await import('../data/legal-sources.json', { with: { type: 'json' } });
  const decision = register.references.exportHeatPumps20262702;
  assert.equal(decision.celex, '32026D2702');
  assert.equal(decision.scope, 'exportOnly');
  assert.match(decision.href, /32026D2702/);
  assert.match(decision.note, /ASM Commercial Broker LLC und Sernico GmbH/);
  assert.match(decision.note, /Ab 10\.06\.2027/);
  assert.match(decision.note, /Keine allgemeine Ausnahme vom Inverkehrbringungsverbot/);
  assert.ok(!register.exceptions.some(item => item.celex === decision.celex));
  const app = await read('js/app.js');
  assert.match(app, /legalRef\('annexIVAcSplit'\), legalRef\('exportArt22'\), legalRef\('exportHeatPumps20262702'\)/);
  assert.match(app, /isSplit[\s\S]*LEGAL\.references\.exportHeatPumps20262702\.note/);
  assert.doesNotMatch(app, /exceptionRef\('exportHeatPumps20262702'/);
  const html = await read('index.html');
  assert.match(html, /für Nr\. 9a gibt es keine Sicherheitsausnahme/);
});
