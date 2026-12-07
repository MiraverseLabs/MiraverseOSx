import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
registerHooks({ resolve(name, context, next) { try { return next(name, context); } catch (error) {
  if (error.code !== 'ERR_MODULE_NOT_FOUND' || !name.startsWith('.')) throw error;
  return next(`${name}.ts`, context);
} } });
const { createWorldBackup, parseWorldBackup } = await import('../src/backend/worldBackup.ts');
const { applyWorldEntries } = await import('../src/backend/worldRecords.ts');
const { readWorldEntries } = await import('../src/backend/worldSync.ts');
const { restoreWorldEntries } = await import('../src/backend/worldConnection.ts');
function memory(initial = {}) {
  const data = new Map(Object.entries(initial));
  return { data, get length() { return data.size; }, key: i => [...data.keys()][i] ?? null,
    getItem: key => data.get(key) ?? null, setItem: (key, raw) => data.set(key, raw), removeItem: key => data.delete(key) };
}
const records = {
  DGAOS_WORKSTATION_STATE_V3: '{"cases":[{"id":"case-A"}]}',
  trace_records_v2: '[{"id":"exhibit","caseId":"case-A"}]', trace_drafts_v2: '{"draft":{"caseId":"case-A"}}',
  trace_transmissions_v2: '{"report":{"dgaCaseId":"case-A"}}', trace_case_library_v1: '{}',
  trace_open_lab_notes: 'Unfinished notes - not JSON', trace_open_lab_logs: '[]',
  'trace_exam_draft_EX-1': '{"draft":"unsubmitted"}', 'DGAOS_SUGGESTION_STATE_case-A': '{"dismissed":["one"]}',
  'miraverse-issued-document-snapshots-v1': '[{"id":"issued"}]',
  'miraverse-medical-v1': '{"state":{"prescriptions":[{"productId":"rx-aura-tonic","dosesRemaining":1}]},"version":0}',
  'miraverse-postal-v1': '{"state":{"shipments":[{"id":"parcel-1"}],"collectedItems":["Keepsake"]},"version":0}',
};
test('portable backups round-trip agency, TRACE, draft, issued-document, medical, postal and per-case records', () => {
  const storage = memory({ ...records, password: 'do not export', unrelated: '{}' });
  const backup = createWorldBackup(storage);
  assert.deepEqual(parseWorldBackup(JSON.stringify(backup)), records);
  const target = memory({ 'trace_exam_draft_stale': '{}', password: 'keep' });
  applyWorldEntries(target, backup.entries);
  assert.deepEqual(readWorldEntries(target), records);
  assert.equal(target.getItem('trace_exam_draft_stale'), null);
  assert.equal(target.getItem('password'), 'keep');
});
test('restoring an older world clears newer medical and postal progress', () => {
  const target = memory({
    'miraverse-medical-v1': records['miraverse-medical-v1'],
    'miraverse-postal-v1': records['miraverse-postal-v1'],
  });
  applyWorldEntries(target, { 'miraverse-os-progress': '{"state":{"gameplay":{}},"version":1}' });
  assert.equal(target.getItem('miraverse-medical-v1'), null);
  assert.equal(target.getItem('miraverse-postal-v1'), null);
});
test('unknown keys and invalid record shapes are rejected before any restore writes', () => {
  const storage = memory(records);
  assert.throws(() => applyWorldEntries(storage, { ...records, credentials: '{}' }), /invalid records/);
  assert.deepEqual(readWorldEntries(storage), records);
  assert.throws(() => parseWorldBackup(JSON.stringify({ format: 'miraverse-world-backup', version: 1, entries: { trace_records_v2: '{}' } })), /not a supported/);
  assert.throws(() => parseWorldBackup('{"format":"miraverse-world-backup","version":99,"entries":{}}'), /not a supported/);
});
test('restore preserves the displaced device world and rolls back a failed write', async () => {
  const storage = memory(records); globalThis.localStorage = storage;
  let failOnce = true;
  const original = storage.setItem;
  storage.setItem = (key, value) => { if (key === 'trace_records_v2' && failOnce) { failOnce = false; throw new Error('Storage full'); } original(key, value); };
  await assert.rejects(restoreWorldEntries({ trace_records_v2: '[]' }), /Storage full/);
  assert.deepEqual(readWorldEntries(storage), records);
  const raw = [...storage.data.entries()].find(([key]) => key.startsWith('miraverse-world-backup-'))[1];
  assert.deepEqual(parseWorldBackup(raw), records);
});
test('explicit restore preserves malformed raw device records and can restore a good world', async () => {
  const damaged = '{"state":{"prescriptions":["broken"]';
  const storage = memory({ ...records, 'miraverse-medical-v1': damaged }); globalThis.localStorage = storage;
  await restoreWorldEntries({ 'miraverse-os-progress': '{"state":{"gameplay":{"player":{"name":"Restored"}}},"version":1}' });
  assert.equal(storage.getItem('miraverse-medical-v1'), null);
  assert.equal(storage.getItem('miraverse-os-progress'), '{"state":{"gameplay":{"player":{"name":"Restored"}}},"version":1}');
  const raw = [...storage.data.entries()].find(([key]) => key.startsWith('miraverse-world-backup-'))[1];
  const saved = JSON.parse(raw);
  assert.equal(saved.damagedRecords['miraverse-medical-v1'], damaged);
  assert.equal(saved.entries['miraverse-postal-v1'], records['miraverse-postal-v1']);
});
test('failed restore rolls malformed local bytes back exactly', async () => {
  const damaged = '{"state":{"collectedItems":["lost"]';
  const previous = '{"state":{"gameplay":{"player":{"name":"Previous"}}},"version":1}';
  const storage = memory({ 'miraverse-medical-v1': damaged, 'miraverse-os-progress': previous }); globalThis.localStorage = storage;
  const original = storage.setItem;
  let failOnce = true;
  storage.setItem = (key, value) => { if (key === 'trace_records_v2' && failOnce) { failOnce = false; throw new Error('Storage full'); } original(key, value); };
  await assert.rejects(restoreWorldEntries({ trace_records_v2: '[]' }), /Storage full/);
  assert.equal(storage.getItem('miraverse-medical-v1'), damaged);
  assert.equal(storage.getItem('miraverse-os-progress'), previous);
});
test('multi-realm MAID counters, home state, and DGA board records sync cleanly', () => {
  const extra = {
    'miraverse-maid-counter-FR': '12',
    'miraverse-maid-counter-VR': '4',
    'miraverse-home-ambiance': '"starlight"',
    'miraverse-home-memos': '[{"id":"m1","title":"Note","body":"Text"}]',
    'miraverse-home-personalization-v1': '{"palette":"indigo"}',
    'miraverse-issued-documents': '[{"id":"doc-1"}]',
    'dgaos.investigation.boards.v1': '{"INC-1":{"positions":{},"hypotheses":[],"notes":[]}}',
    'dgaos.workstation.session.v1': '{"windows":[]}',
  };
  const storage = memory({ ...extra, 'miraverse-maid-counter-XX': '99' });
  assert.deepEqual(readWorldEntries(storage), extra);
  assert.throws(() => applyWorldEntries(storage, { 'miraverse-maid-counter-FR': '-1' }), /invalid records/);
});
