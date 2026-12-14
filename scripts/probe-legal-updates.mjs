import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { fetchCellarRows, collectPendingActs } from './check-legal-updates.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const monitor = JSON.parse(await readFile(path.join(root, 'data/legal-monitor.json'), 'utf8'));
const rows = await fetchCellarRows(monitor.trackedDocuments);
const ids = new Set(rows.map(row => row.actId?.value));
const anchors = monitor.trackedDocuments.slice(1).filter(id => ids.has(id));
if (anchors.length === 0)
  throw new Error('Keiner der bekannten Ausnahmeakte wurde gefunden. Der Monitor könnte Rechtsänderungen übersehen.');
const pending = collectPendingActs(rows, monitor);
console.log(
  `CELLAR-Abfrage: ${rows.length} verknüpfte Akte, bekannte Anker ${anchors.join(', ')}, ${pending.length} neue Fundstellen.`
);
