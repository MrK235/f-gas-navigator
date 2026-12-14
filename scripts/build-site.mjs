// Stellt genau die auslieferbaren Dateien in ./_site zusammen (ohne .github, tests, scripts …).
import { cp, mkdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { buildStandalone } from './build-standalone.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, '_site');
const entries = [
  'index.html',
  'manifest.webmanifest',
  'service-worker.js',
  'css',
  'js',
  'assets',
  'icons',
  'data/legal-sources.json'
];

await rm(out, { recursive: true, force: true });
await buildStandalone();
for (const entry of entries) {
  const target = path.join(out, entry);
  await mkdir(path.dirname(target), { recursive: true });
  await cp(path.join(root, entry), target, { recursive: true });
}
await cp(
  path.join(root, 'MELZER f-gas-navigator-standalone.html'),
  path.join(out, 'MELZER f-gas-navigator-standalone.html')
);
console.log(`Site erzeugt: ${out}`);
