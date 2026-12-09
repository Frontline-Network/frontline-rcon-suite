import test from 'node:test';
import assert from 'node:assert/strict';
import { groupEvidenceByCase } from './collection-data.mjs';

test('groups by exact case ID even when titles match and sorts by actual UTC instants', () => {
  const entries = [
    { id: 'a', caseId: 'one', caseTitle: 'Gleicher Titel', created_at: '2026-12-08T11:00:00Z' },
    { id: 'b', caseId: 'two', caseTitle: 'Gleicher Titel', created_at: '2026-12-08T14:00:00+01:00' },
    { id: 'c', caseId: 'one', caseTitle: 'Gleicher Titel', created_at: '2026-12-08 12:00:00' },
  ];
  const groups = groupEvidenceByCase(entries);
  assert.deepEqual(groups.map(group => group.caseId), ['two', 'one']);
  assert.deepEqual(groups[1].items.map(item => item.id), ['c', 'a']);
  assert.deepEqual(entries.map(item => item.id), ['a', 'b', 'c']);
});

test('pending and deleted receipts remain visible; invalid dates stay last and ties retain source order', () => {
  const entries = [
    { id: 'bad', caseId: 'one', created_at: 'invalid', state: 'deleted' },
    { id: 'pending', caseId: 'one', created_at: '2026-12-08T12:00:00Z', state: 'pending' },
    { id: 'ready', caseId: 'one', created_at: '2026-12-08T12:00:00Z', state: 'ready' },
  ];
  assert.deepEqual(groupEvidenceByCase(entries)[0].items.map(item => item.id), ['pending', 'ready', 'bad']);
  assert.equal(entries[0].state, 'deleted');
});

test('missing case IDs do not invent a link or merge with a valid zero ID', () => {
  const groups = groupEvidenceByCase([{ id: 'unassigned' }, { id: 'zero', caseId: 0 }]);
  assert.equal(groups[0].caseId, null);
  assert.equal(groups[0].title, 'Ohne Vorfallzuordnung');
  assert.equal(groups[1].caseId, 0);
  assert.deepEqual(groupEvidenceByCase(), []);
});
