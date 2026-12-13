import assert from 'node:assert/strict';
import test from 'node:test';
import i18next from 'i18next';
import { translateOperatorMessage } from '../../i18n/operator-messages.js';
import { operatorMessagesDe, operatorMessagesEn } from '../../i18n/locales/operator-messages.js';
import { clientErrorContent } from './client-error-content.mjs';

async function translator(language = 'en') {
  const instance = i18next.createInstance();
  await instance.init({ lng: language, fallbackLng: false, resources: {
    en: {translation:{operatorMessages:operatorMessagesEn,errors:{requestFailed:'The request could not be processed.'}}},
    de: {translation:{operatorMessages:operatorMessagesDe}},
    fr: {translation:{errors:{requestFailed:'Impossible de traiter la demande.'}}},
  }, interpolation: {escapeValue:false} });
  return instance.t.bind(instance);
}

test('known operator messages remain useful primary feedback with unchanged diagnostics', async () => {
  const t = await translator();
  const raw = 'Squad Süd hat sich seit dem Vorschlag verändert';
  const error = Object.assign(new Error(raw), {name:'APIError', text:raw, command:'switch_player'});
  assert.deepEqual(clientErrorContent(error,t), {
    message:'Squad Süd has changed since the proposal', diagnostic:raw,
  });
  const composite = 'Spielerdaten sind unvollständig; Mindestspielerzahl ist nicht erreicht';
  assert.equal(clientErrorContent(new Error(composite),t).message, 'Player data is incomplete; The minimum player count has not been reached');
});

test('unknown and partially recognized server text use localized primary feedback only', async () => {
  const en = await translator(), fr = await translator('fr');
  for (const raw of ['Internal database exploded: trace-id=17', 'Spielerdaten sind unvollständig; my custom reason']) {
    const error = Object.assign(new Error(raw), {name:'APIError'});
    assert.deepEqual(clientErrorContent(error,en), {message:'The request could not be processed.',diagnostic:raw});
    assert.deepEqual(clientErrorContent(error,fr), {message:'Impossible de traiter la demande.',diagnostic:raw});
    assert.equal(error.message,raw);
  }
});

test('operator matching opts out of unknown raw text without changing existing consumers', async () => {
  const t = await translator();
  const raw = 'Custom player or server content';
  assert.equal(translateOperatorMessage(raw,t),raw);
  assert.equal(translateOperatorMessage(raw,t,{preserveUnknown:false}),null);
  assert.equal(translateOperatorMessage('freiwillig; Squad Leader',t,{preserveUnknown:false}), 'volunteer; Squad Leader');
  assert.equal(translateOperatorMessage('freiwillig; my own text',t,{preserveUnknown:false}),null);
});

test('recognized messages are retained even if their translated wording matches the source', async () => {
  const de = await translator('de');
  const raw = 'Spielerdaten sind unvollständig';
  assert.equal(clientErrorContent(new Error(raw),de).message,raw);
});
