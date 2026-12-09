import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatRecordedNameDate } from './identity-data.mjs';

test('naive SQL name observations retain the recorded calendar time across display zones', () => {
  for (const timeZone of ['UTC', 'Europe/Berlin', 'America/Los_Angeles']) {
    assert.equal(formatRecordedNameDate('2026-12-08 21:57:00.123456', { timeZone }),
      '08.12.2026, 21:57 · Zeitzone unbekannt');
  }
});

test('ambiguous and nonexistent DST wall times remain unaltered rather than becoming inferred instants', () => {
  assert.equal(formatRecordedNameDate('2024-10-27 02:30:00'), '27.10.2024, 02:30 · Zeitzone unbekannt');
  assert.equal(formatRecordedNameDate('2024-03-31T02:30:00'), '31.03.2024, 02:30 · Zeitzone unbekannt');
});

test('explicit offsets display their actual instant in the selected timezone', () => {
  assert.equal(formatRecordedNameDate('2026-12-08T21:57:00+02:00', { timeZone: 'UTC' }), '08.12.2026, 19:57');
  assert.equal(formatRecordedNameDate('2026-12-08 19:57:00.123456+00:00', { timeZone: 'Europe/Berlin' }), '08.12.2026, 20:57');
  assert.equal(formatRecordedNameDate('2026-12-08T21:57:00+0200', { timeZone: 'UTC' }), '08.12.2026, 19:57');
});

test('valid Date objects and UTC text are known instants without an unknown-zone label', () => {
  assert.equal(formatRecordedNameDate(new Date('2026-12-08T19:57:00Z'), { timeZone: 'UTC' }), '08.12.2026, 19:57');
  assert.equal(formatRecordedNameDate('2026-12-08T19:57:00Z', { timeZone: 'UTC' }), '08.12.2026, 19:57');
});

test('invalid input and impossible calendar values are not silently rolled into another observation', () => {
  for (const value of [null, undefined, '', 'not a timestamp', new Date(NaN), 0,
    '2026-02-30 21:57:00', '2026-02-30T21:57:00Z', '2026-12-08 25:00:00',
    '2026-12-08 21:60:00', '2026-12-08T21:57:00+25:00']) {
    assert.equal(formatRecordedNameDate(value), '–');
  }
});
