import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const standaloneOutput = path.join(root, 'MELZER f-gas-navigator-standalone.html');

/** Erzeugt die Einzeldatei als String (ohne zu schreiben, damit Tests sie vergleichen können). */
export async function renderStandalone() {
  // Versionsangaben an den Dateinamen (?v=…) sind nur für die Web-Fassung nötig.
  let html = (await readFile(path.join(root, 'index.html'), 'utf8')).replace(/\?v=[^"]*"/g, '"');
  const replaceRequired = (oldText, newText) => {
    if (!html.includes(oldText)) throw new Error(`Standalone-Vorlage fehlt: ${oldText}`);
    html = html.replaceAll(oldText, () => newText);
  };
  for (const name of ['styles', 'pwa']) {
    const css = await readFile(path.join(root, 'css', `${name}.css`), 'utf8');
    replaceRequired(`<link rel="stylesheet" href="./css/${name}.css" />`, `<style>\n${css}\n</style>`);
  }
  for (const name of ['theme-init', 'rules', 'legal-data', 'app']) {
    const js = await readFile(path.join(root, 'js', `${name}.js`), 'utf8');
    replaceRequired(
      `<script${name === 'theme-init' ? '' : ' defer'} src="./js/${name}.js"></script>`,
      `<script>\n${js}\n</script>`
    );
  }
  const logo = (await readFile(path.join(root, 'assets', 'logo.png'))).toString('base64');
  replaceRequired('src="./assets/logo.png"', `src="data:image/png;base64,${logo}"`);
  html = html.replace(/[ \t]*<link rel="(?:manifest|apple-touch-icon|icon)"[^>]*>\r?\n/g, '');
  replaceRequired('<script defer src="./js/pwa.js"></script>', '');
  return html;
}

export async function buildStandalone() {
  await writeFile(standaloneOutput, await renderStandalone(), 'utf8');
  return standaloneOutput;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  buildStandalone()
    .then(file => console.log(file))
    .catch(error => {
      console.error(error);
      process.exitCode = 1;
    });
}
