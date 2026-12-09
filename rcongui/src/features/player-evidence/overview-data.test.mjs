import { test } from 'node:test';
import assert from 'node:assert/strict';
import { overviewSessions, lastSessionLabel } from './overview-data.mjs';

test('explicit UTC and offset starts sort by actual instant with elapsed duration', () => {
  const rows = overviewSessions({ sessions: [
    { id: 1, start: '2026-12-08T16:00:00+02:00', end: '2026-12-08T17:30:00+02:00' },
    { id: 2, start: '2026-12-08T15:00:00Z', end: '2026-12-08T15:45:00Z' },
  ] });
  assert.deepEqual(rows.map(row => row.id), [2, 1]);
  assert.equal(rows[0].started.toISOString(), '2026-12-08T15:00:00.000Z');
  assert.equal(rows[0].durationSeconds, 2700);
  assert.equal(rows[0].ambiguousTimezone, false);
  assert.equal(rows[0].startLabel, rows[0].started.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }));
  assert.doesNotMatch(lastSessionLabel(rows[0]), /unbekannt/);
});

test('legacy server SQL wall time is preserved without an invented timezone or DST duration', () => {
  const [row] = overviewSessions({ sessions: [{
    start: '2024-10-27 02:30:00.123456', end: '2024-10-27 03:30:00.123456',
  }] });
  assert.equal(row.started, null);
  assert.equal(row.ended, null);
  assert.equal(row.ambiguousTimezone, true);
  assert.equal(row.durationSeconds, null);
  assert.equal(row.startLabel, '02:30');
  assert.equal(row.endLabel, '03:30');
  assert.match(lastSessionLabel(row), /27\.10\.2024, 02:30 · Zeitzone unbekannt/);
});

test('server JSON timestamps with an offset and SQL microseconds remain precise instants', () => {
  const [row] = overviewSessions({ sessions: [{
    start: '2026-12-08 15:00:00.123456+00:00', end: '2026-12-08T15:01:00.123456Z',
  }] });
  assert.equal(row.started.toISOString(), '2026-12-08T15:00:00.123Z');
  assert.equal(row.durationSeconds, 60);
  assert.equal(row.ambiguousTimezone, false);
});

test('event microseconds override contradictory legacy or offset timestamps', () => {
  const start = Date.parse('2026-12-08T15:00:00Z');
  const [row] = overviewSessions({ sessions: [{
    start: '2026-12-08 18:00:00', end: '2026-12-08T19:00:00+02:00',
    start_event_us: String(start * 1000), end_event_us: (start + 90_000) * 1000,
  }] });
  assert.equal(row.started.toISOString(), '2026-12-08T15:00:00.000Z');
  assert.equal(row.ended.toISOString(), '2026-12-08T15:01:30.000Z');
  assert.equal(row.durationSeconds, 90);
  assert.equal(row.ambiguousTimezone, false);
});

test('a missing end cannot imply online status or a duration', () => {
  const [row] = overviewSessions({ sessions: [{ start: '2026-12-08T15:00:00Z', end: null }] });
  assert.equal(row.ended, null);
  assert.equal(row.endLabel, null);
  assert.equal(row.durationSeconds, null);
});

test('invalid starts are excluded and invalid or backwards ends have no duration', () => {
  const rows = overviewSessions({ sessions: [
    { start: '2026-02-30T15:00:00Z' },
    { start: '2026-12-08 25:00:00' },
    { start: 'not a timestamp' },
    { start: null, created: '2026-12-09T15:00:00Z' },
    { id: 'invalid-end', start: '2026-12-08T15:00:00Z', end: '2026-02-30T15:00:00Z' },
    { id: 'backwards-end', start: '2026-12-08T14:00:00Z', end: '2026-12-08T13:00:00Z' },
  ] });
  assert.equal(rows.length, 2);
  assert.equal(rows[0].endLabel, null);
  assert.equal(rows[0].ended, null);
  assert.ok(rows.every(row => row.durationSeconds === null));
});

test('mixed legacy and absolute starts retain API order rather than inventing a chronology', () => {
  const rows = overviewSessions({ sessions: [
    { id: 'recorded-first', start: '2026-12-08 16:00:00' },
    { id: 'absolute', start: '2026-12-08T16:30:00Z' },
    { id: 'recorded-third', start: '2026-12-08 17:00:00' },
  ] });
  assert.deepEqual(rows.map(row => row.id), ['recorded-first', 'absolute', 'recorded-third']);
});

test('cross-day legacy ends include their recorded date and explicit DST offsets give real duration', () => {
  const [legacy] = overviewSessions({ sessions: [{ start: '2026-12-08 23:30:00', end: '2026-12-09 00:30:00' }] });
  assert.match(legacy.endLabel, /09\.12\.2026, 00:30/);
  const [absolute] = overviewSessions({ sessions: [{ start: '2024-10-27T02:30:00+02:00', end: '2024-10-27T02:30:00+01:00' }] });
  assert.equal(absolute.durationSeconds, 3600);
});

test('empty profiles and administrative timestamps do not create a last played session', () => {
  assert.deepEqual(overviewSessions(null), []);
  assert.deepEqual(overviewSessions({ names: [{ last_seen: '2030-01-01' }], sessions: [] }), []);
  assert.equal(lastSessionLabel(undefined), 'Nicht aufgezeichnet');
});
