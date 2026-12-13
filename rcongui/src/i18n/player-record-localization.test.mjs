import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createInstance } from 'i18next';
import de from './locales/de.js';
import en from './locales/en.js';
import { playerEvidenceCopy } from './locales/player-evidence.js';
import { logEventsDe, logEventsEn, logEventsFr } from './locales/log-events.js';
import { logEventLabel } from '../utils/log-event-label.js';
import { groupEvidenceByCase } from '../features/player-evidence/collection-data.mjs';
import { buildPlayerActivity } from '../features/player-evidence/activity-data.mjs';
import { bytes } from '../features/player-evidence/utils.mjs';

const languages = ['de', 'en', 'fr'];
const keys = Object.keys(playerEvidenceCopy.de).sort();
const variables = text => [...text.matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g)].map(match => match[1]).sort();
const get = (resource, key) => key.split('.').reduce((value, part) => value?.[part], resource);

test('the entire independent record catalog has matching nonempty keys and interpolation variables', () => {
  assert.deepEqual(Object.keys(playerEvidenceCopy).sort(), [...languages].sort());
  assert.ok(keys.length >= 350, 'This audit covers the full record catalog.');
  for (const language of languages) {
    assert.deepEqual(Object.keys(playerEvidenceCopy[language]).sort(), keys, language);
    for (const key of keys) {
      const translated = playerEvidenceCopy[language][key];
      assert.equal(typeof translated, 'string', `${language}: ${key}`);
      assert.ok(translated.trim(), `${language}: ${key}`);
      assert.deepEqual(variables(translated), variables(playerEvidenceCopy.de[key]), `${language}: ${key}`);
    }
  }
});

test('German source text cannot silently act as an English or French translation', () => {
  const legitimate = {
    en: new Set(['· Server', 'Screenshots', 'Videos', 'Links', 'VIP · Server {{value0}}', 'Screenshot', 'Video', 'Link', 'Chat', 'Teamkill', 'Kick', 'GB', 'MB']),
    fr: new Set(['Chat']),
  };
  for (const language of ['en', 'fr']) {
    for (const key of keys) {
      if (playerEvidenceCopy[language][key] === playerEvidenceCopy.de[key]) {
        assert.ok(legitimate[language].has(key), `${language} still uses German: ${key}`);
      }
    }
  }
});

test('dynamic filters and author labels interpolate correctly through the actual i18next engine', async () => {
  const i18n = createInstance();
  await i18n.init({ lng: 'fr', fallbackLng: 'en', resources: Object.fromEntries(languages.map(language => [language, { playerEvidence: playerEvidenceCopy[language] }])), interpolation: { escapeValue: false } });
  const translate = (key, values) => i18n.t(key, { ns: 'playerEvidence', keySeparator: false, nsSeparator: false, ...values });
  assert.equal(translate('{{shown}} von {{total}} Einträgen', { shown: 2, total: 10 }), '2 sur 10 entrées');
  assert.equal(translate('Von {{author}}', { author: 'Ab · Original gesichert' }), 'Par Ab · Original gesichert');
  await i18n.changeLanguage('en');
  assert.equal(translate('{{shown}} von {{total}} Einträgen', { shown: 2, total: 10 }), '2 of 10 entries');
  assert.equal(translate('Von {{author}}', { author: 'Ab · Original gesichert' }), 'By Ab · Original gesichert');
});

test('fallback group and activity labels translate while submitted content remains exact', () => {
  for (const language of ['en', 'fr']) {
    const translate = key => playerEvidenceCopy[language][key] ?? key;
    const entries = [{ id: 'named', caseId: 1, caseTitle: 'Offen' }, { id: 'missing', caseId: 2 }, { id: 'unassigned' }];
    const groups = groupEvidenceByCase(entries, translate);
    assert.equal(groups[0].title, 'Offen');
    assert.equal(groups[1].title, translate('Dokumentierter Vorfall'));
    assert.equal(groups[2].title, translate('Ohne Vorfallzuordnung'));
    const rows = buildPlayerActivity({ comments: [{ id: 1, content: 'Original gesichert', by: 'Spielername', creation_time: '2026-01-01T10:00:00Z' }] }, [{ id: 1, case_details: { title: 'Offen' }, events: [{ id: 1, event_type: 'case_note', payload: { text: 'Original gesichert' }, actor: 'Spielername', created_at: '2026-01-02T10:00:00Z' }] }], translate);
    assert.equal(rows[0].caseTitle, 'Offen');
    assert.ok(rows.every(row => row.content === 'Original gesichert' && row.author === 'Spielername'));
    assert.equal(entries[0].caseTitle, 'Offen');
  }
});

test('storage uses the selected number convention and its translated unit', () => {
  assert.equal(bytes(1_500_000_000, { locale: 'en-GB', unit: playerEvidenceCopy.en.GB }), '1.5 GB');
  assert.equal(bytes(1_500_000_000, { locale: 'fr-FR', unit: playerEvidenceCopy.fr.GB }), '1,5 Go');
  assert.equal(bytes(1_500_000_000), '1,5 GB');
});

test('French shared record resources are present in the final composed catalog', async () => {
  // Load the shipped composition, including the reviewed overrides and lazy JSON,
  // rather than mistaking the untranslated draft for the final French resource.
  const { createServer } = await import('vite');
  const server = await createServer({ root: fileURLToPath(new URL('../../', import.meta.url)), configFile: false, server: { middlewareMode: true, hmr: false }, logLevel: 'silent' });
  try {
    const fr = (await server.ssrLoadModule('/src/i18n/locales/fr.js')).default;
    for (const prefix of ['playerEditor.soldier', 'playerEditor.validation', 'playerIdentity', 'records.playerDetails', 'actions.types', 'logEvents']) {
      const reference = get(en, prefix);
      for (const [name, value] of Object.entries(reference)) {
        const path = `${prefix}.${name}`;
        assert.equal(typeof get(fr, path), typeof value, path);
        if (typeof value === 'string') {
          assert.ok(get(fr, path).trim(), path);
          assert.deepEqual(variables(get(fr, path)), variables(value), path);
        }
      }
    }
    assert.equal(fr.playerIdentity.links, 'Liens');
    assert.equal(fr.playerIdentity.steamId, 'ID Steam');
    assert.equal(fr.playerEditor.account.discordId, 'ID Discord');
    assert.equal(fr.playerLanguages.language, 'Langue du joueur');
    for (const key of ['common.openOptions', 'common.closeOptions', 'common.clearSelection', 'common.noResults', 'playerLanguages.bilingual']) {
      assert.equal(typeof get(fr, key), 'string', key);
      assert.notEqual(get(fr, key), get(de, key), key);
    }
  } finally { await server.close(); }
});

test('all literal record copy and dynamic status/event enums have registered translations', async () => {
  const { parse } = await import('@babel/parser');
  const roots = [new URL('../features/player-evidence/', import.meta.url), new URL('../pages/records/players/[playerId]/', import.meta.url)];
  const paths = directory => readdirSync(directory, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? paths(new URL(entry.name + '/', directory)) : /\.(?:jsx?|mjs)$/.test(entry.name) && !entry.name.includes('.test.') ? [new URL(entry.name, directory)] : []);
  const required = new Map();
  const add = (value, source) => { if (typeof value === 'string') required.set(value, source); };
  function walk(node, source) {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'CallExpression' && ['copy', 'createEvidenceError'].includes(node.callee?.name) && node.arguments[0]?.type === 'StringLiteral') add(node.arguments[0].value, source);
    if (node.type === 'CallExpression' && node.callee?.name === 'evidenceLabels' && node.arguments[0]?.type === 'ObjectExpression') {
      for (const property of node.arguments[0].properties) if (property.value?.type === 'StringLiteral') add(property.value.value, source);
    }
    if (node.type === 'VariableDeclarator' && ['statuses', 'categories', 'actionLabels', 'caseEventLabels'].includes(node.id?.name) && node.init?.type === 'ObjectExpression') {
      for (const property of node.init.properties) if (property.value?.type === 'StringLiteral') add(property.value.value, source);
    }
    for (const [key, value] of Object.entries(node)) {
      if (key === 'loc') continue;
      if (Array.isArray(value)) value.forEach(child => walk(child, source));
      else if (value && typeof value === 'object') walk(value, source);
    }
  }
  for (const file of roots.flatMap(paths)) walk(parse(readFileSync(file, 'utf8'), { sourceType: 'module', plugins: ['jsx'] }), file.pathname);
  assert.ok(required.size > 200, 'Audit must traverse actual record UI source.');
  const missing = [];
  for (const [key, source] of required) {
    for (const language of languages) if (!Object.hasOwn(playerEvidenceCopy[language], key)) missing.push(`${language}: ${key} (${source})`);
  }
  assert.deepEqual(missing, [], 'Every literal and dynamic UI label must have a reviewed translation.');
});



test('all known protocol event types have complete English and French display labels', async () => {
  const { parse } = await import('@babel/parser');
  const source = parse(readFileSync(new URL('../utils/lib.js', import.meta.url), 'utf8'), { sourceType: 'module', plugins: ['jsx'] });
  const declaration = source.program.body.flatMap(node => node.declaration?.declarations || []).find(node => node.id?.name === 'logActions');
  assert.ok(declaration, 'Read authoritative application event types.');
  const codes = declaration.init.properties.map(property => property.key.name || property.key.value).sort();
  assert.ok(codes.length >= 30);
  for (const [language, catalog] of [['de', logEventsDe], ['en', logEventsEn], ['fr', logEventsFr]]) {
    assert.deepEqual(Object.keys(catalog).sort(), codes, language);
    for (const code of codes) {
      assert.equal(typeof catalog[code], 'string', `${language}: ${code}`);
      assert.ok(catalog[code].trim(), `${language}: ${code}`);
      assert.deepEqual(variables(catalog[code]), [], `${language}: ${code}`);
    }
  }
  const i18n = createInstance();
  await i18n.init({ lng: 'fr', fallbackLng: 'en', resources: { en: { translation: { logEvents: logEventsEn } }, fr: { translation: { logEvents: logEventsFr } } } });
  assert.equal(logEventLabel('TEAM KILL', i18n.t.bind(i18n)), 'Tir allié');
  // ADMIN IDLE describes the kick reason, not the administrator's presence.
  assert.equal(logEventLabel('ADMIN IDLE', i18n.t.bind(i18n)), 'Expulsion pour inactivité');
  assert.equal(logEventLabel('CHAT[Allies][Unit]', i18n.t.bind(i18n)), 'Discussion d’escouade des Alliés');
  assert.equal(logEventLabel('NEW PROTOCOL EVENT', i18n.t.bind(i18n)), 'NEW PROTOCOL EVENT');
  await i18n.changeLanguage('en');
  assert.equal(logEventLabel('TEAM KILL', i18n.t.bind(i18n)), 'Teamkill');
  assert.equal(logEventLabel('ADMIN IDLE', i18n.t.bind(i18n)), 'Kick for inactivity');
});
