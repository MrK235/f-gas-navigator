import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildSparqlQuery, collectPendingActs } from '../scripts/check-legal-updates.mjs';

test('monitor query follows amendments, corrections and implementing acts for tracked F-Gas laws', () => {
  const query = buildSparqlQuery(['32024R0573', '32026R1975']);
  assert.match(query, /resource_legal_amends_resource_legal/);
  assert.match(query, /resource_legal_based_on_resource_legal/);
  assert.match(query, /resource_legal_corrects_resource_legal/);
  assert.match(query, /owl:sameAs/);
  assert.match(query, /resource_legal_id_celex/);
  assert.match(query, /32026R1975/);
});

test('monitor flags only new post-baseline CELEX entries and carries existing reviews forward', () => {
  const rows = [
    {
      actId: { value: 'http://publications.europa.eu/resource/celex/32027R0001' },
      date: { value: '2027-02-01' },
      title: { value: 'New refrigeration rule' }
    },
    {
      actId: { value: 'http://publications.europa.eu/resource/celex/32026R0009' },
      date: { value: '2026-11-30' },
      title: { value: 'Before monitor baseline' }
    },
    {
      actId: { value: 'http://publications.europa.eu/resource/celex/32026R1975' },
      date: { value: '2026-09-08' },
      title: { value: 'Known CARD exception' }
    }
  ];
  const monitor = { monitorFrom: '2026-12-08', reviewedDocuments: ['32026R1975'], pendingReview: [] };
  const result = collectPendingActs(rows, monitor);
  assert.deepEqual(
    result.map(item => item.celex),
    ['32027R0001']
  );
  assert.match(result[0].url, /CELEX:32027R0001/);
});

test('unresolved candidate remains visible when omitted by a later source response', () => {
  const prior = { celex: '32027R0001', title: 'Review me', date: '2027-02-01', url: 'https://eur-lex.europa.eu/' };
  assert.deepEqual(
    collectPendingActs([], { monitorFrom: '2026-12-08', reviewedDocuments: [], pendingReview: [prior] }),
    [prior]
  );
});

test('marking a candidate reviewed removes it from the in-app alert list', () => {
  const prior = { celex: '32027R0001', title: 'Reviewed', date: '2027-02-01', url: 'https://eur-lex.europa.eu/' };
  assert.deepEqual(
    collectPendingActs([], { monitorFrom: '2026-12-08', reviewedDocuments: ['32027R0001'], pendingReview: [prior] }),
    []
  );
});

test('corrigenda retain their CELEX suffix and remain separate from the base act', () => {
  const rows = [{ actId: { value: '32024R0573R(01)' }, date: { value: '2027-01-03' } }];
  const monitor = { monitorFrom: '2026-12-08', reviewedDocuments: ['32024R0573'], pendingReview: [] };
  assert.deepEqual(
    collectPendingActs(rows, monitor).map(item => item.celex),
    ['32024R0573R(01)']
  );
});

test('reviewed 2026/2702 is tracked for amendments without reopening the same finding', async () => {
  const monitor = JSON.parse(await readFile(new URL('../data/legal-monitor.json', import.meta.url), 'utf8'));
  const celex = '32026D2702';
  assert.ok(monitor.trackedDocuments.includes(celex));
  assert.ok(monitor.reviewedDocuments.includes(celex));
  assert.ok(!monitor.pendingReview.some(item => item.celex === celex));
  assert.match(buildSparqlQuery(monitor.trackedDocuments), /32026D2702/);
  const rows = [
    { actId: { value: celex }, date: { value: '2026-12-10' } },
    { actId: { value: '32026D2702R(01)' }, date: { value: '2026-12-19' } }
  ];
  const pending = collectPendingActs(rows, monitor);
  assert.ok(!pending.some(item => item.celex === celex));
  assert.ok(pending.some(item => item.celex === '32026D2702R(01)'));
});
