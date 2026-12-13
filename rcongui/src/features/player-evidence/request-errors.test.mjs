import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evidenceErrorKey, createEvidenceError, evidenceErrorMessage, readEvidenceResponse, evidenceTransportError } from './request-errors.mjs';
import { playerEvidenceCopy } from '../../i18n/locales/player-evidence.js';

const generic = 'Die Anfrage konnte nicht abgeschlossen werden.';
const repository = new URL('../../../../', import.meta.url);
const backendFiles = ['rcon/player_evidence.py', 'evidence_policy.py', 'rconweb/api/player_evidence.py'];
const literalRaises = /raise\s+(?:ValueError|LookupError|RuntimeError|IncidentConflict|InvalidIncidentTransition|BrokerError)\(\s*(?:\d+\s*,\s*)?(['"])([^'"\n]+)\1/g;

test('controlled backend and upload-policy failures all have translated record messages', () => {
  const messages = new Set(backendFiles.flatMap(file => [...readFileSync(new URL(file, repository), 'utf8').matchAll(literalRaises)].map(match => match[2])));
  assert.ok(messages.size >= 25, 'The independent backend inventory must not become empty.');
  for (const message of messages) {
    const key = evidenceErrorKey({ error: message }, 400);
    assert.notEqual(key, generic, message);
    for (const language of ['de', 'en', 'fr']) {
      assert.equal(typeof playerEvidenceCopy[language][key], 'string', `${language}: ${message}`);
      assert.ok(playerEvidenceCopy[language][key].trim(), `${language}: ${message}`);
    }
  }
});

test('known field failures take precedence over a less specific HTTP status', () => {
  const key = evidenceErrorKey({ error: 'End must follow start', detail: 'Unknown category' }, 409);
  assert.equal(playerEvidenceCopy.en[key], 'The end must be after the start.');
  assert.equal(playerEvidenceCopy.fr[key], 'La fin doit être postérieure au début.');
  assert.equal(evidenceErrorKey({ detail: 'End must follow start' }, 400), key);
});

test('unknown and structured server details use a safe localized fallback', () => {
  const unavailable = evidenceErrorKey({}, 503);
  for (const payload of [undefined, null, [], {}, { error: null }, { error: ['database_password=secret'] }, { detail: [{ msg: 'customer-private-field' }] }, { error: { toString() { throw new Error('must not coerce'); } } }]) {
    assert.equal(evidenceErrorKey(payload, 503), unavailable);
  }
  assert.equal(evidenceErrorKey({ error: 'database_password=secret; customer=123' }, 500), generic);
});

test('prototype names cannot become visible message values', () => {
  for (const message of ['toString', '__proto__', 'constructor', 'hasOwnProperty']) {
    assert.equal(evidenceErrorKey({ error: message }, 500), generic, message);
    assert.equal(typeof evidenceErrorKey({ detail: message }, 403), 'string', message);
  }
});

test('status-only errors remain useful and translatable without exposing raw diagnostics', () => {
  for (const status of [401, 403, 404, 409, 413, 422, 429, 503, 507]) {
    const key = evidenceErrorKey({ detail: { internal: 'not for display' } }, status);
    assert.notEqual(key, generic, String(status));
    assert.ok(playerEvidenceCopy.en[key]);
    assert.ok(playerEvidenceCopy.fr[key]);
  }
});

test('case titles, names and original messages are outside the error translation boundary', () => {
  const data = Object.freeze({ case_details: Object.freeze({ title: 'Unknown category' }), reason: 'Permission required', actor: 'Player not found' });
  assert.equal(evidenceErrorKey(data, 500), generic);
  assert.deepEqual(data, { case_details: { title: 'Unknown category' }, reason: 'Permission required', actor: 'Player not found' });
});


const translate = language => key => playerEvidenceCopy[language][key];

test('cached errors retranslate after language changes without losing diagnostics or upload identity', () => {
  const cause = new Error('private database detail');
  const error = createEvidenceError(evidenceErrorKey({ error: 'End must follow start' }, 409), translate('fr'), { cause, status: 409, evidence_id: 'pending-upload' });
  assert.equal(error.message, 'La fin doit être postérieure au début.');
  assert.equal(evidenceErrorMessage(error, translate('en')), 'The end must be after the start.');
  assert.equal(evidenceErrorMessage(error, translate('fr')), error.message);
  assert.equal(error.cause, cause);
  assert.equal(error.status, 409);
  assert.equal(error.evidence_id, 'pending-upload');
  assert.equal(evidenceErrorMessage('Upload pausiert. Der Beleg bleibt zum Fortsetzen in der Akte.', translate('en')), playerEvidenceCopy.en['Upload pausiert. Der Beleg bleibt zum Fortsetzen in der Akte.']);
});

test('unknown cached diagnostics and forged keys cannot escape the safe message boundary', () => {
  for (const error of [new Error('secret=private'), { messageKey: 'secret=private' }, 'secret=private', { messageKey: '__proto__' }]) {
    assert.equal(evidenceErrorMessage(error, translate('fr')), translate('fr')(generic));
  }
  assert.equal(evidenceErrorMessage({ messageKey: 'secret=private', status: 403 }, translate('en')), translate('en')(evidenceErrorKey({}, 403)));
  const cause = new Error('secret=private');
  const error = createEvidenceError('secret=private', translate('fr'), { cause });
  assert.equal(error.messageKey, generic);
  assert.equal(error.cause, cause);
  assert.equal(error.message, translate('fr')(generic));
});

test('malformed response bodies retain diagnostics and use translated safe copy', async () => {
  const cause = new SyntaxError('HTML response with private upstream details');
  await assert.rejects(readEvidenceResponse({ status: 502, json: async () => { throw cause; } }, translate('fr')), error => {
    assert.equal(error.cause, cause);
    assert.equal(error.status, 502);
    assert.equal(error.message, translate('fr')('Die Serverantwort konnte nicht verarbeitet werden. Bitte lade erneut.'));
    assert.equal(evidenceErrorMessage(error, translate('en')), translate('en')('Die Serverantwort konnte nicht verarbeitet werden. Bitte lade erneut.'));
    return true;
  });
  for (const body of [null, 'upstream secret', 123]) {
    await assert.rejects(readEvidenceResponse({ ok: true, status: 200, json: async () => body }, translate('en')), error => {
      assert.equal(error.cause, body);
      assert.equal(error.messageKey, 'Die Serverantwort konnte nicht verarbeitet werden. Bitte lade erneut.');
      return true;
    });
  }
});

test('cancelling while reading the body remains an abort rather than a server failure', async () => {
  const abort = new DOMException('The operation was aborted.', 'AbortError');
  await assert.rejects(readEvidenceResponse({ json: async () => { throw abort; } }, translate('en')), error => error === abort);
  const controller = new AbortController(); controller.abort();
  const reason = new Error('cancelled body stream');
  await assert.rejects(readEvidenceResponse({ json: async () => { throw reason; } }, translate('en'), controller.signal), error => error === reason);
});

test('response failures preserve the pending upload ID and successful data remains unchanged', async () => {
  const failure = { failed: true, error: 'Unsupported file format', evidence_id: 'pending-original' };
  await assert.rejects(readEvidenceResponse({ ok: false, status: 422, json: async () => failure }, translate('fr')), error => {
    assert.equal(error.evidence_id, 'pending-original');
    assert.equal(error.status, 422);
    assert.equal(error.cause, failure.error);
    assert.equal(evidenceErrorMessage(error, translate('en')), translate('en')('Dieses Dateiformat wird nicht unterstützt.'));
    return true;
  });
  const data = Object.freeze({ title: 'Unknown category', actor: 'Player not found' });
  assert.equal(await readEvidenceResponse({ ok: true, json: async () => data }, translate('fr')), data);
  // Cases and log endpoints return lists, including a valid empty list.
  for (const list of [[], [data]]) {
    assert.equal(await readEvidenceResponse({ ok: true, status: 200, json: async () => list }, translate('fr')), list);
  }
});

test('successful case and log GET responses accept empty and populated JSON arrays', async () => {
  const cases = [{ id: 'case-1', case_details: { title: 'Unknown category' }, evidence: [] }];
  const logs = [{ id: 1, type: 'CHAT[Allies][Unit]', message: 'Player not found' }];
  for (const list of [[], cases, logs]) {
    const response = new Response(JSON.stringify(list), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const parsed = await readEvidenceResponse(response, translate('fr'));
    assert.deepEqual(parsed, list);
  }
});


test('CSRF security rejections preserve error identity, 403 status and actionable guidance after language switches', () => {
  const sharedCopy = language => (key, options = {}) => {
    assert.equal(options.ns, 'translation');
    assert.equal(options.keySeparator, '.');
    return `${options.lng || language}:${key}`;
  };
  for (const suffix of ['csrfSessionChanged', 'csrfRequestRejected']) {
    const key = `sharedOperations.http.${suffix}`;
    const cause = new Error('original security diagnostic');
    const error = Object.assign(new Error(`de:${key}`, {cause}), {name:'CsrfError', status:403});
    assert.equal(evidenceTransportError(error, translate('fr')),error);
    assert.equal(evidenceErrorMessage(error,sharedCopy('fr')),`fr:${key}`);
    assert.equal(evidenceErrorMessage(error,sharedCopy('en')),`en:${key}`);
    assert.equal(error.status,403);
    assert.equal(error.cause,cause);
    assert.equal(error.message,`de:${key}`);
  }
});

test('network wrapping preserves cancellation and does not change request failures into success', () => {
  const abort = Object.assign(new Error('cancelled'), {name:'AbortError'});
  assert.equal(evidenceTransportError(abort,translate('fr')),abort);
  const error = new Error('request aborted by caller');
  assert.equal(evidenceTransportError(error,translate('en'),{aborted:true}),error);
  const network = new TypeError('Failed to fetch');
  const wrapped = evidenceTransportError(network,translate('fr'));
  assert.equal(wrapped.cause,network);
  assert.equal(wrapped.message,translate('fr')('Die Verbindung wurde unterbrochen. Bitte prüfe deine Verbindung und lade erneut.'));
});
