import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('browser JavaScript files parse without a transpiler', async () => {
  for (const file of ['../js/rules.js', '../js/app.js', '../js/pwa.js', '../js/theme-init.js']) {
    let source = await readFile(new URL(file, import.meta.url), 'utf8');
    source = source.replace(/^import\s+[^;]+;\s*/, '');
    assert.doesNotThrow(() => new Function(source), file);
  }
});

test('app shell loads external modular assets and contains no embedded logo payload', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /\.\/css\/styles\.css/);
  assert.match(html, /\.\/js\/app\.js/);
  assert.match(html, /\.\/js\/rules\.js/);
  assert.doesNotMatch(html, /type="module"/);
  assert.ok(html.indexOf('./js/rules.js') < html.indexOf('./js/app.js'));
  assert.match(html, /\.\/assets\/logo\.png/);
  assert.doesNotMatch(html, /data:image\/png;base64,/);
});

test('standalone HTML contains its scripts, styles and logo for file access', async () => {
  const html = await readFile(new URL('../MELZER f-gas-navigator-standalone.html', import.meta.url), 'utf8');
  assert.match(html, /globalThis\.FGasRules/);
  assert.match(html, /function calcLeak\(\)/);
  assert.match(html, /data:image\/png;base64,/);
  assert.doesNotMatch(html, /<script[^>]+src=/);
  assert.doesNotMatch(html, /<link rel="stylesheet"/);
  assert.doesNotMatch(html, /type="module"/);
});

