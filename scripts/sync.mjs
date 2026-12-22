// Single source of truth for release metadata:
//   package.json            -> app version
//   data/legal-sources.json -> legal register, "Logikstand" date
// Generated / patched files: js/legal-data.js, js/rules.js, index.html, service-worker.js
// Usage: node scripts/sync.mjs [--check]
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = file => readFile(path.join(root, file), 'utf8');

export const formatDate = iso => iso.split('-').reverse().join('.');

export function renderLegalData(sources, version) {
  const { legalBasis, references, exceptions } = sources;
  const data = { appVersion: version, legalBasis, references, exceptions };
  return (
    `// GENERATED from data/legal-sources.json by scripts/sync.mjs – do not edit by hand.\n` +
    `globalThis.FGasLegal = Object.freeze(${JSON.stringify(data, null, 2)});\n`
  );
}

function replaceOnce(text, pattern, replacement, label) {
  if (!pattern.test(text)) throw new Error(`sync: Muster nicht gefunden (${label})`);
  return text.replace(pattern, replacement);
}

export function patchIndex(html, version, logicDate) {
  html = replaceOnce(html, /(<meta name="app-version" content=")[^"]*(")/, `$1${version}$2`, 'meta app-version');
  html = replaceOnce(html, /(<span id="app-version-label">)[^<]*(<\/span>)/, `$1${version}$2`, 'app-version-label');
  html = replaceOnce(html, /(<span id="logic-date">)[^<]*(<\/span>)/, `$1${formatDate(logicDate)}$2`, 'logic-date');
  html = html.replace(/("\.\/(?:css|js)\/[\w-]+\.(?:css|js))(?:\?v=[^"]*)?"/g, `$1?v=${version}"`);
  return html;
}

export function patchServiceWorker(source, version) {
  return replaceOnce(source, /(const VERSION = ')[^']*(')/, `$1${version}$2`, 'VERSION');
}

export function patchRules(source, version) {
  return replaceOnce(source, /(const RULES_VERSION = ')[^']*(')/, `$1${version}$2`, 'RULES_VERSION');
}

export async function computeTargets() {
  const pkg = JSON.parse(await read('package.json'));
  const sources = JSON.parse(await read('data/legal-sources.json'));
  const version = pkg.version;
  const logicDate = sources.legalBasis.reviewedAt;
  return {
    'js/legal-data.js': renderLegalData(sources, version),
    'js/rules.js': patchRules(await read('js/rules.js'), version),
    'index.html': patchIndex(await read('index.html'), version, logicDate),
    'service-worker.js': patchServiceWorker(await read('service-worker.js'), version)
  };
}

export async function sync({ check = false } = {}) {
  const targets = await computeTargets();
  const stale = [];
  for (const [file, content] of Object.entries(targets)) {
    let current = '';
    try {
      current = await read(file);
    } catch {
      /* missing file counts as stale */
    }
    if (current === content) continue;
    stale.push(file);
    if (!check) await writeFile(path.join(root, file), content, 'utf8');
  }
  return stale;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check');
  sync({ check })
    .then(stale => {
      if (check && stale.length) {
        console.error(`Nicht synchron: ${stale.join(', ')} – bitte "npm run sync" ausführen.`);
        process.exitCode = 1;
      } else console.log(stale.length ? `Aktualisiert: ${stale.join(', ')}` : 'Alles synchron.');
    })
    .catch(error => {
      console.error(error);
      process.exitCode = 1;
    });
}
