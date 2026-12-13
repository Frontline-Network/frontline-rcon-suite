import { readFileSync } from 'node:fs';
import { balanceActionPreflight } from '../../pages/views/team/balance-action-guard.mjs';
import { liveViewsDe, liveViewsEn } from '../../i18n/locales/live-views.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import i18next from 'i18next';
import { translateOperatorMessage } from '../../i18n/operator-messages.js';
import { operatorMessagesDe, operatorMessagesEn } from '../../i18n/locales/operator-messages.js';
import { clientErrorContent } from './client-error-content.mjs';

const liveViewsFr = JSON.parse(readFileSync(new URL('../../i18n/locales/fr-draft.json', import.meta.url), 'utf8')).liveViews;

async function translator(language = 'en') {
  const instance = i18next.createInstance();
  await instance.init({ lng: language, fallbackLng: false, resources: {
    en: {translation:{liveViews:liveViewsEn,operatorMessages:operatorMessagesEn,errors:{requestFailed:'The request could not be processed.'}}},
    de: {translation:{liveViews:liveViewsDe,operatorMessages:operatorMessagesDe}},
    fr: {translation:{liveViews:liveViewsFr,errors:{requestFailed:'Impossible de traiter la demande.'}}},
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


test('changed player selections retain visible localized safety feedback without reading live data', async () => {
  const de = await translator('de');
  let reads = 0;
  const guard = balanceActionPreflight({recommendation:{kind:'move'},recipientIds:['reviewed'],
    readTeams:() => {reads += 1;},readSettings:() => {reads += 1;},t:de});
  let rejection;
  try { await guard([{player_id:'changed'}]); } catch (error) { rejection = error; }
  assert.ok(rejection instanceof Error);
  assert.equal(rejection.clientMessageKey,'liveViews.balance.selectionChanged');
  assert.equal(reads,0);
  for (const [language,catalog] of [['de',liveViewsDe],['en',liveViewsEn],['fr',liveViewsFr]]) {
    const result = clientErrorContent(rejection,await translator(language));
    assert.equal(result.message,catalog.balance.selectionChanged);
    assert.equal(result.diagnostic,liveViewsDe.balance.selectionChanged);
  }
});

test('stale balance proposal rejection stays actionable in DE EN FR after a language switch', async () => {
  const guard = balanceActionPreflight({
    recommendation:{kind:'move',player:{player_id:'gone'}},recipientIds:['gone'],
    readTeams:async () => ({allies:{squads:{}},axis:{squads:{}},fail_count:1}),
    readSettings:async () => ({}),t:await translator('de'),
  });
  let rejection;
  try { await guard([{player_id:'gone'}]); } catch (error) { rejection = error; }
  assert.ok(rejection instanceof Error);
  assert.equal(rejection.clientMessageKey,'liveViews.balance.suggestionInvalid');
  for (const [language,catalog] of [['de',liveViewsDe],['en',liveViewsEn],['fr',liveViewsFr]]) {
    assert.equal(clientErrorContent(rejection,await translator(language)).message,catalog.balance.suggestionInvalid);
  }
  assert.match(clientErrorContent(rejection,await translator('de')).message,/Es wurde kein Wechsel ausgeführt/);
  assert.match(clientErrorContent(rejection,await translator('en')).message,/No switch was executed/);
  assert.match(clientErrorContent(rejection,await translator('fr')).message,/Aucun transfert n’a été effectué/);
  assert.equal(rejection.message,liveViewsDe.balance.suggestionInvalid);
});

test('unrecognized frontend metadata cannot bypass the safe technical fallback', async () => {
  const raw = 'Unrecognized internal technical error';
  const fr = await translator('fr');
  for (const clientMessageKey of ['untrusted.key', '__proto__', 'constructor', 'liveViews.balance.suggestionInvalid.extra', {key:'liveViews.balance.suggestionInvalid'}]) {
    const error = Object.assign(new Error(raw),{clientMessageKey});
    assert.deepEqual(clientErrorContent(error,fr),{
      message:'Impossible de traiter la demande.',diagnostic:raw,
    });
    assert.equal(error.message,raw);
  }
});
