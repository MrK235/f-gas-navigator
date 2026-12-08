import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'MELZER f-gas-navigator-standalone.html');

export async function buildStandalone() {
  let html = await readFile(path.join(root, 'index.html'), 'utf8');
  const replaceRequired = (oldText, newText) => {
    if (!html.includes(oldText)) throw new Error(`Standalone-Vorlage fehlt: ${oldText}`);
    html = html.replace(oldText, newText);
  };
  for (const name of ['styles', 'pwa', 'monitor']) {
    const css = await readFile(path.join(root, 'css', `${name}.css`), 'utf8');
    replaceRequired(`<link rel="stylesheet" href="./css/${name}.css">`, `<style>\n${css}\n</style>`);
  }
  for (const name of ['theme-init', 'rules', 'app']) {
    const js = await readFile(path.join(root, 'js', `${name}.js`), 'utf8');
    replaceRequired(`<script${name === 'theme-init' ? '' : ' defer'} src="./js/${name}.js"></script>`, `<script>\n${js}\n</script>`);
  }
  const logo = (await readFile(path.join(root, 'assets', 'logo.png.b64'), 'utf8')).trim();
  replaceRequired('src="./assets/logo.png"', `src="data:image/png;base64,${logo}"`);
  html = html.replace(/<link rel="(?:manifest|apple-touch-icon|icon)"[^>]*>\r?\n/g, '');
  replaceRequired('<script defer src="./js/pwa.js"></script>', '');
  await writeFile(output, html, 'utf8');
  return output;
}

if (typeof process !== 'undefined' && process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  buildStandalone().then(file => console.log(file)).catch(error => { console.error(error); process.exitCode = 1; });
}

