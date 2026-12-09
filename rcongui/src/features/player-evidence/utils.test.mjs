import { test } from 'node:test';
import assert from 'node:assert/strict';
import { youtubeId, lastPlayed, filterEvidence, utcTime } from './utils.mjs';

test('only known YouTube hosts and valid video IDs can be embedded', () => {
  assert.equal(youtubeId('https://youtu.be/Abcdefgh_12?t=30'), 'Abcdefgh_12');
  assert.equal(youtubeId('https://youtube.com/watch?v=Abcdefgh_12'), 'Abcdefgh_12');
  assert.equal(youtubeId('https://youtube.com.evil.example/watch?v=Abcdefgh_12'), null);
  assert.equal(youtubeId('javascript:alert(1)'), null);
  assert.equal(youtubeId('http://youtube.com/watch?v=Abcdefgh_12'), null);
});

test('administrative changes to last_seen never become last played', () => {
  assert.equal(lastPlayed({names:[{last_seen:'2030-01-01'}],sessions:[{start:'2026-11-15T20:24:00Z'},{start:'2026-10-01T10:00:00Z'}]}), '2026-11-15T20:24:00.000Z');
  assert.equal(lastPlayed({names:[{last_seen:'2030-01-01'}],sessions:[]}), null);
  assert.equal(utcTime('2026-12-08 16:47:00'), Date.parse('2026-12-08T16:47:00Z'));
});

test('evidence filters combine case title, type, author and inclusive dates', () => {
  const rows = [{kind:'image',caseTitle:'Teamkill',created_by:'Admin',created_at:'2026-11-15T20:00:00Z',details:{title:'Spawn'}}];
  assert.equal(filterEvidence(rows,{search:'teamkill',type:'image',author:'admin',from:'2026-11-15',till:'2026-11-15'}).length,1);
  assert.equal(filterEvidence(rows,{type:'video'}).length,0);
});

const evidence = (id, created_at) => ({ id, kind: 'image', created_by: 'Admin', created_at, details: { title: 'Beleg' } });
function inBerlin(run) {
  const previous = process.env.TZ;
  process.env.TZ = 'Europe/Berlin';
  try { return run(); }
  finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
}

test('date filters include the whole displayed local day with exact midnight boundaries', () => inBerlin(() => {
  const rows = [
    evidence('before', '2026-12-07T22:59:59.999Z'),
    evidence('first', '2026-12-07T23:00:00Z'),
    evidence('sql-utc', '2026-12-07 23:30:00'),
    evidence('last', '2026-12-08T22:59:59.999Z'),
    evidence('next', '2026-12-08T23:00:00Z'),
  ];
  assert.deepEqual(filterEvidence(rows, { from: '2026-12-08', till: '2026-12-08' }).map(row => row.id), ['first', 'sql-utc', 'last']);
}));

test('the spring DST day ends at the next local midnight after 23 hours', () => inBerlin(() => {
  const rows = [
    evidence('before', '2026-03-28T22:59:59.999Z'),
    evidence('first', '2026-03-28T23:00:00Z'),
    evidence('last', '2026-03-29T21:59:59.999Z'),
    evidence('next', '2026-03-29T22:00:00Z'),
  ];
  assert.deepEqual(filterEvidence(rows, { from: '2026-03-29', till: '2026-03-29' }).map(row => row.id), ['first', 'last']);
}));

test('the autumn DST day includes both repeated hours and the full 25-hour local day', () => inBerlin(() => {
  const rows = [
    evidence('before', '2026-10-24T21:59:59.999Z'),
    evidence('first', '2026-10-24T22:00:00Z'),
    evidence('first-0230', '2026-10-25T00:30:00Z'),
    evidence('second-0230', '2026-10-25T01:30:00Z'),
    evidence('last', '2026-10-25T22:59:59.999Z'),
    evidence('next', '2026-10-25T23:00:00Z'),
  ];
  assert.deepEqual(filterEvidence(rows, { from: '2026-10-25', till: '2026-10-25' }).map(row => row.id), ['first', 'first-0230', 'second-0230', 'last']);
}));
