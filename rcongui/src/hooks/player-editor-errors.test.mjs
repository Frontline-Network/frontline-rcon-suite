import test from 'node:test';
import assert from 'node:assert/strict';
import { playerEditorError } from './player-editor-errors.mjs';

const t = key => `fr:${key}`;
const fallback = 'playerEditor.account.failed';

test('controlled account and soldier failures have localized editor guidance', () => {
  for (const kind of ['account', 'soldier']) {
    assert.equal(playerEditorError(new Error(`Player 76561199402149536 was not found. The ${kind} could not be updated.`), t, fallback), 'fr:playerEditor.validation.playerMissing');
  }
  assert.equal(playerEditorError(new Error('Expected a language code'), t, fallback), 'fr:playerEditor.validation.languageMissing');
  assert.equal(playerEditorError(new Error('Conflicting language fields'), t, fallback), 'fr:playerEditor.validation.languageConflict');
});

test('localized authentication and permission messages are preserved', () => {
  for (const name of ['AuthError', 'PermissionError']) {
    const error = Object.assign(new Error('Message déjà traduit.'), { name });
    assert.equal(playerEditorError(error, t, fallback), error.message);
  }
});

test('transport errors have localized connection guidance without raw technical details', () => {
  const errors = [
    new TypeError('Failed to fetch'), new TypeError('Load failed'),
    new TypeError('NetworkError when attempting to fetch resource.'),
    Object.assign(new Error('Gateway Timeout'), {name:'CRCONServerDownError'}),
    Object.assign(new Error('ECONNRESET'), {name:'ConnectionError'}),
  ];
  for (const error of errors) assert.equal(playerEditorError(error, t, fallback), 'fr:sharedOperations.http.connectionProblem');
});

test('unknown exceptions use the current localized fallback and retain diagnostic causes', () => {
  const cause = new Error('private database details');
  const error = new Error('Unknown internal failure', {cause});
  assert.equal(playerEditorError(error, t, fallback), 'fr:playerEditor.account.failed');
  assert.equal(playerEditorError(error, key => `en:${key}`, fallback), 'en:playerEditor.account.failed');
  assert.equal(error.cause, cause);
  assert.equal(error.message, 'Unknown internal failure');
  for (const value of [undefined, null, '', 'toString', new TypeError('unrelated script bug')]) {
    assert.equal(playerEditorError(value, t, 'playerLanguages.loadFailed'), 'fr:playerLanguages.loadFailed');
  }
});


test('recognized authentication messages follow the current language without changing their meaning', () => {
  const translate = language => (key, options = {}) => `${options.lng || language}:${key}`;
  for (const [name, suffix] of [['AuthError', 'signInRequired'], ['AuthError', 'notAuthenticated'], ['AuthError', 'sessionExpired'], ['PermissionError', 'notAuthorized']]) {
    const key = `sharedOperations.http.${suffix}`;
    for (const source of ['en', 'de', 'fr']) {
      const error = Object.assign(new Error(`${source}:${key}`), {name});
      assert.equal(playerEditorError(error, translate('fr'), fallback), `fr:${key}`);
      assert.equal(playerEditorError(error, translate('en'), fallback), `en:${key}`);
      assert.equal(error.message, `${source}:${key}`);
    }
  }
});


test('CSRF errors retain security-specific guidance in the current language', () => {
  const translate = language => (key, options = {}) => `${options.lng || language}:${key}`;
  for (const suffix of ['csrfSessionChanged','csrfRequestRejected']) {
    const key = `sharedOperations.http.${suffix}`;
    const error = Object.assign(new Error(`de:${key}`),{name:'CsrfError',status:403});
    assert.equal(playerEditorError(error,translate('fr'),fallback),`fr:${key}`);
    assert.equal(playerEditorError(error,translate('en'),fallback),`en:${key}`);
    assert.equal(error.status,403);
  }
  const unknown = Object.assign(new Error('unexpected internal text'),{name:'CsrfError',status:403});
  assert.equal(playerEditorError(unknown,translate('fr'),fallback),'fr:sharedOperations.http.csrfSessionChanged');
});
