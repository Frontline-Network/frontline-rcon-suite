import test from 'node:test';
import assert from 'node:assert/strict';
import { playerMessageActionLabel, playerLanguageLabel } from './profile-labels.mjs';

const french = key => ({
  'actions.types.MESSAGE': 'Message', 'actions.types.PUNISH': 'Punition',
  'actions.types.KICK': 'Expulsion', 'actions.types.TEMPBAN': 'Bannissement temporaire',
  'actions.types.PERMABAN': 'Bannissement permanent', 'common.unknown': 'Inconnu',
  'playerLanguages.bilingual': 'Allemand / anglais',
  'playerLanguages.originalLanguage': 'Texte original inchangé',
}[key] || key);

test('all persisted delivery action codes have localized labels', () => {
  for (const [action, expected] of Object.entries({ message: 'Message', punish: 'Punition',
    kick: 'Expulsion', temp_ban: 'Bannissement temporaire', perma_ban: 'Bannissement permanent' })) {
    assert.equal(playerMessageActionLabel(action, french), expected);
  }
  assert.equal(playerMessageActionLabel('custom_extension', french), 'custom_extension');
  assert.equal(playerMessageActionLabel('toString', french), 'toString');
});

test('delivery metadata uses the interface language including bilingual and original text', () => {
  assert.equal(playerLanguageLabel('fr', 'fr', french), 'français');
  assert.equal(playerLanguageLabel('fr', 'en', french), 'French');
  assert.equal(playerLanguageLabel('de+en', 'fr', french), 'Allemand / anglais');
  assert.equal(playerLanguageLabel('legacy', 'fr', french), 'Texte original inchangé');
  assert.equal(playerLanguageLabel(null, 'fr', french), 'Inconnu');
  assert.equal(playerLanguageLabel('not_a_locale', 'fr', french), 'not_a_locale');
});
