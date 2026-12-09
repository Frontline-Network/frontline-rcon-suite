import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterPlayerActivity } from './activity-data.mjs';
import { filterRecordedSessions } from './overview-data.mjs';
test('moderation filters combine source, action, actor, text and inclusive time limits', () => {
  const rows = [
    { kind: 'actions', actionType: 'PUNISH', author: 'Admin Alpha', content: 'squad rule', timestamp: Date.parse('2026-01-04T10:00Z') },
    { kind: 'actions', actionType: 'KICK', author: 'Admin Beta', content: 'squad rule', timestamp: Date.parse('2026-01-03T10:00Z') },
    { kind: 'messages', author: 'Admin Alpha', content: 'squad rule', timestamp: NaN }];
  assert.equal(filterPlayerActivity(rows, { kind:'actions', actionType:'PUNISH', author:'alpha', search:'SQUAD', from:'2026-01-04T10:00Z', till:'2026-01-04T10:00Z' }).length, 1);
  assert.equal(filterPlayerActivity(rows, { author:'beta', actionType:'PUNISH' }).length, 0);
  assert.equal(filterPlayerActivity(rows, { from:'2026-01-01T00:00Z' }).length, 2);
});
test('session filtering preserves unknown wall time and never invents an end', () => {
  const records = [{ start:'2026-01-04 10:00:00', end:null }, { start:'2026-01-03 10:00:00', end:'2026-01-03 11:00:00' }];
  assert.deepEqual(filterRecordedSessions(records, { from:'2026-01-04T00:00' }), [records[0]]);
  assert.deepEqual(filterRecordedSessions(records, { till:'2026-01-03T11:00' }), [records[1]]);
  assert.deepEqual(filterRecordedSessions(records), records);
});
