import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPlayerActivity, filterPlayerActivity } from './activity-data.mjs';

test('source IDs remain separate and repeated copies of the same stored record are deduplicated', () => {
  const action = { id: 1, action_type: 'KICK', time: '2026-12-08T10:00:00Z' };
  const event = { id: 1, event_type: 'case_created', created_at: '2026-12-08T12:00:00Z' };
  const rows = buildPlayerActivity({ received_actions: [action, { ...action }], comments: [
    { id: 1, content: 'Notiz', creation_time: '2026-12-08T11:00:00Z' },
  ] }, [{ id: 'case-a', events: [event, { ...event }] }]);
  assert.equal(rows.length, 3);
  assert.deepEqual(new Set(rows.map(row => row.key)), new Set(['action:1', 'comment:1', 'event:1']));
});

test('campaign and VIP messages remain informational messages rather than moderation actions', () => {
  const rows = buildPlayerActivity({ received_actions: [
    { id: 1, action_type: 'MESSAGE', by: 'Campaign: welcome', reason: 'Willkommen' },
    { id: 2, action_type: 'MESSAGE', by: 'VIP lifecycle: expiry', reason: 'VIP läuft aus' },
    { id: 3, action_type: 'MESSAGE', by: 'VIP lifecycle test: expiry', reason: 'Test' },
    { id: 4, action_type: 'MESSAGE', by: 'Admin', reason: 'Bitte melden' },
    { id: 5, action_type: 'PUNISH', by: 'Admin', reason: 'Begründung' },
  ] });
  assert.equal(rows.filter(row => row.informational).length, 3);
  assert.ok(rows.filter(row => row.informational).every(row => row.kind === 'messages' && row.source === 'Automatische Information'));
  assert.equal(filterPlayerActivity(rows, { kind: 'actions' }).length, 1);
  assert.equal(filterPlayerActivity(rows, { kind: 'messages' }).length, 4);
});

test('stored UTC action and note times sort together with offset-aware case times and invalid times stay last', () => {
  const rows = buildPlayerActivity({ received_actions: [
    { id: 1, action_type: 'KICK', time: '2026-12-08 10:00:00' },
    { id: 2, action_type: 'PUNISH', time: 'bad timestamp' },
  ], comments: [{ id: 1, creation_time: '2026-12-08T10:30:00Z', content: 'Notiz' }] }, [
    { id: 'case-a', events: [{ id: 7, event_type: 'resolved', created_at: '2026-12-08T12:00:00+02:00' }] },
  ]);
  assert.equal(rows[0].key, 'comment:1');
  assert.equal(rows[1].timestamp, Date.parse('2026-12-08T10:00:00Z'));
  assert.equal(rows[2].timestamp, Date.parse('2026-12-08T10:00:00Z'));
  assert.equal(rows.at(-1).key, 'action:2');
});

test('linking an existing action adds a case audit entry without replaying the action receipt', () => {
  const action = { id: 10, action_type: 'KICK', by: 'Admin A', reason: 'Grund', time: '2026-12-08T10:00:00Z' };
  const rows = buildPlayerActivity({ received_actions: [action] }, [{ id: 'case-a', case_details: { title: 'Vorfall A' }, events: [
    { id: 20, event_type: 'case_action_linked', actor: 'Admin B', created_at: '2026-12-08T11:00:00Z', payload: { action } },
  ] }]);
  assert.equal(rows.length, 2);
  assert.equal(rows.filter(row => row.kind === 'actions').length, 1);
  assert.equal(rows[0].title, 'Maßnahme dem Vorfall zugeordnet');
  assert.equal(rows[0].author, 'Admin B');
  assert.equal(rows[0].caseId, 'case-a');
});

test('search combines source, author, text and case title without discarding distinct id-less notes', () => {
  const rows = buildPlayerActivity({ comments: [{ content: 'Gleicher Text' }, { content: 'Gleicher Text' }] }, [{
    id: 'case-a', case_details: { title: 'Namensmeldung' }, events: [{ id: 3, event_type: 'case_note', actor: 'Moderator', payload: { text: 'Original geprüft' } }],
  }]);
  assert.equal(rows.length, 3);
  assert.equal(new Set(rows.map(row => row.key)).size, 3);
  assert.equal(filterPlayerActivity(rows, { kind: 'cases', search: 'namensmeldung' }).length, 1);
  assert.equal(filterPlayerActivity(rows, { search: 'moderator' }).length, 1);
  assert.equal(filterPlayerActivity(rows, { search: 'Original geprüft' }).length, 1);
  assert.equal(filterPlayerActivity(rows, { search: 'Spielernotiz' }).length, 2);
  assert.deepEqual(buildPlayerActivity(null, null), []);
});
