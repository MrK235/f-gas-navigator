import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const CELLAR_ENDPOINT = 'https://publications.europa.eu/webapi/rdf/sparql';
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MONITOR_FILE = path.join(REPO_ROOT, 'data', 'legal-monitor.json');

export function buildSparqlQuery(trackedDocuments) {
  const values = trackedDocuments.map(id => `<http://publications.europa.eu/resource/celex/${id}>`).join(' ');
  return `PREFIX cdm: <http://publications.europa.eu/ontology/cdm#>
PREFIX owl: <http://www.w3.org/2002/07/owl#>
SELECT DISTINCT ?actId ?date ?title WHERE {
  VALUES ?relation { cdm:resource_legal_amends_resource_legal cdm:resource_legal_based_on_resource_legal cdm:resource_legal_corrects_resource_legal }
  VALUES ?trackedCelex { ${values} }
  ?trackedWork owl:sameAs ?trackedCelex .
  ?act ?relation ?trackedWork ; cdm:resource_legal_id_celex ?actId .
  OPTIONAL { ?act cdm:work_date_document ?date . }
  OPTIONAL {
    ?expression cdm:expression_belongs_to_work ?act ;
                cdm:expression_uses_language <http://publications.europa.eu/resource/authority/language/ENG> ;
                cdm:expression_title ?title .
  }
} LIMIT 500`;
}

/**
 * Jeder verknüpfte Akt ohne dokumentierte Entscheidung in `reviewedDocuments` wird gemeldet.
 * Bewusst ohne Datumsfilter: Das Aktdatum liegt vor der Veröffentlichung, ein Stichtag würde Akte dauerhaft ausblenden.
 */
export function collectPendingActs(bindings, monitor) {
  const reviewed = new Set((monitor.reviewedDocuments ?? []).map(item => item.celex));
  const existing = new Map(
    (monitor.pendingReview ?? []).filter(item => !reviewed.has(item.celex)).map(item => [item.celex, item])
  );
  for (const row of bindings) {
    const rawId = row.actId?.value ?? '';
    const celex = rawId.match(/\d{5}[A-Z]\d{4}(?:R\(\d{2}\))?/)?.[0] ?? '';
    const date = row.date?.value?.slice(0, 10) ?? '';
    if (!celex || reviewed.has(celex)) continue;
    existing.set(celex, {
      celex,
      title: row.title?.value ?? `EU-Rechtsakt ${celex}`,
      date: date || null,
      url: `https://eur-lex.europa.eu/legal-content/DE/TXT/?uri=CELEX:${encodeURIComponent(celex)}`
    });
  }
  return [...existing.values()].sort(
    (a, b) => (b.date ?? '').localeCompare(a.date ?? '') || a.celex.localeCompare(b.celex)
  );
}

export async function fetchCellarRows(trackedDocuments) {
  const query = buildSparqlQuery(trackedDocuments);
  const response = await fetch(CELLAR_ENDPOINT, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
      accept: 'application/sparql-results+json'
    },
    body: new URLSearchParams({ query }),
    signal: AbortSignal.timeout(45000)
  });
  if (!response.ok) throw new Error(`CELLAR-Abfrage fehlgeschlagen: HTTP ${response.status}`);
  const json = await response.json();
  if (!Array.isArray(json?.results?.bindings)) throw new Error('CELLAR lieferte kein SPARQL-JSON mit Ergebnissen.');
  if (json.results.bindings.length === 0)
    throw new Error('CELLAR lieferte keine verknüpften Rechtsakte; Abfrage und Metadaten müssen geprüft werden.');
  if (json.results.bindings.length >= 500)
    throw new Error('CELLAR-Ergebnis erreicht das Limit 500; die Abfrage könnte Fundstellen abschneiden.');
  return json.results.bindings;
}

export async function runMonitor({ now = new Date() } = {}) {
  const monitor = JSON.parse(await readFile(MONITOR_FILE, 'utf8'));
  const checkedAt = now.toISOString();
  const bindings = await fetchCellarRows(monitor.trackedDocuments);
  monitor.lastCheckedAt = checkedAt;
  monitor.lastSuccessfulCheckAt = checkedAt;
  monitor.pendingReview = collectPendingActs(bindings, monitor);
  await writeFile(MONITOR_FILE, `${JSON.stringify(monitor, null, 2)}\n`, 'utf8');
  console.log(`EUR-Lex geprüft: ${bindings.length} Fundstellen, ${monitor.pendingReview.length} zur Prüfung.`);
}

if (
  typeof process !== 'undefined' &&
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  runMonitor().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}
