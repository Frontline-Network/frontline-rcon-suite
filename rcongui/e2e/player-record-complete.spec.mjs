import { test, expect } from '@playwright/test';
import { openDemoPage, collectRuntimeErrors, expectNoHorizontalPageOverflow } from './helpers.mjs';
const id = '76561198000000001';
const root = `/records/players/${id}`;
const fixture = { demo_profile_parity: 1, demo_player_evidence: 1 };
async function open(page, section = '', query = {}) { return openDemoPage(page, root + section, { query: { ...fixture, ...query } }); }
async function source(page, name) {
  await page.getByRole('combobox', { name: /^Quelle/ }).click();
  await page.getByRole('option', { name, exact: true }).click();
}
const timeline = page => page.getByRole('list', { name: 'Chronologischer Moderationsverlauf', exact: true });
async function get(page, command) { return page.evaluate(async command => (await (await fetch('/api/' + command)).json()).result, command); }

test('new record retains seven areas and restores complete overview information', async ({ page }) => {
  const errors = collectRuntimeErrors(page);
  await open(page);
  await expect(page.getByRole('tab')).toHaveCount(7);
  const overview = page.getByTestId('player-overview');
  await expect(overview.getByText('Synthetic note alpha', { exact: true })).toBeVisible();
  await expect(overview.getByRole('button', { name: 'Markierung hinzufügen', exact: true })).toBeVisible();
  await expect(overview.getByRole('region', { name: 'VIP-Status', exact: true })).toContainText('Server Nr. 3');
  await expect(overview.getByRole('region', { name: 'Beobachtungsliste', exact: true })).toContainText('Admin Observer');
  await expect(overview.getByRole('region', { name: 'Beobachtungsliste', exact: true })).toContainText('7');
  await expect(overview.getByText(/^Letzte Namenserfassung:/)).toBeVisible();
  await expect(overview.getByText('Französisch', { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('moderation view preserves source, action type, text, author and time filters', async ({ page }) => {
  await open(page, '/activity');
  await source(page, 'Maßnahmen');
  await expect(timeline(page).locator('li')).toHaveCount(2);
  await page.getByRole('combobox', { name: /^Art der Maßnahme/ }).click();
  await page.getByRole('option', { name: /Bestraf|Punish/ }).click();
  await expect(timeline(page)).toContainText('Synthetic discipline alpha');
  await expect(timeline(page)).not.toContainText('Synthetic discipline beta');
  await page.getByRole('textbox', { name: 'Autor', exact: true }).fill('Beta');
  await expect(page.getByRole('heading', { name: 'Keine passenden Einträge', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Filter zurücksetzen', exact: true }).click();
  await source(page, 'Nachrichten');
  await expect(timeline(page).locator('li')).toHaveCount(1);
  await page.getByRole('textbox', { name: 'Verlauf suchen', exact: true }).fill('guidance');
  await expect(timeline(page)).toContainText('Synthetic guidance message');
  await page.getByLabel('Startdatum', { exact: true }).fill('2026-01-03T00:00');
  await expect(page.getByRole('heading', { name: 'Keine passenden Einträge', exact: true })).toBeVisible();
});

test('player notes load from their API, save in the new view and refresh the overview', async ({ page }) => {
  const errors = collectRuntimeErrors(page);
  await open(page, '/activity', { source: 'notes' });
  await expect(timeline(page)).toContainText('Synthetic note alpha');
  await page.getByRole('button', { name: 'Kommentar hinzufügen', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Neuer Kommentar', exact: true }).fill('New complete-record regression note');
  await dialog.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(timeline(page)).toContainText('New complete-record regression note');
  await page.getByRole('tab', { name: 'Übersicht', exact: true }).click();
  await expect(page.getByTestId('player-overview')).toContainText('New complete-record regression note');
  expect(errors).toEqual([]);
});

test('identity retains searchable aliases, identifiers and account data', async ({ page }) => {
  await open(page, '/identity');
  const identity = page.getByTestId('player-identity');
  await identity.getByRole('textbox', { name: 'Namen suchen', exact: true }).fill('Former');
  await expect(identity.getByText('Former_Raven', { exact: true })).toBeVisible();
  await expect(identity.getByText('Zuletzt erfasst:', { exact: false }).filter({ hasText: '05.01' })).toHaveCount(0);
  await identity.getByRole('textbox', { name: 'Namen suchen', exact: true }).fill('missing');
  await expect(identity.getByText('Keine passenden Einträge', { exact: true })).toBeVisible();
  await expect(identity.getByText('123456789012345678', { exact: true })).toBeVisible();
  await expect(identity.getByRole('combobox', { name: 'Spielersprache', exact: true })).toHaveValue('Französisch');
});

test('account form keeps all fields and shares bilingual language with the record', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Spielersprache ändern', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('textbox', { name: 'Kontoname', exact: true })).toHaveValue('FLN_Raven');
  await expect(dialog.getByRole('textbox', { name: 'Discord-ID', exact: true })).toHaveValue('123456789012345678');
  await dialog.getByRole('textbox', { name: 'Kontoname', exact: true }).fill('Unified_Raven');
  await dialog.getByRole('checkbox', { name: 'Mitglied', exact: true }).check();
  await dialog.getByRole('textbox', { name: 'Discord-ID', exact: true }).fill('223456789012345678');
  await dialog.getByRole('combobox', { name: 'Land', exact: true }).fill('Polen');
  await page.getByRole('option', { name: /Polen/ }).click();
  await dialog.getByRole('combobox', { name: 'Spielersprache', exact: true }).fill('Deutsch / Englisch');
  await page.getByRole('option', { name: 'Deutsch / Englisch', exact: true }).click();
  await dialog.getByRole('button', { name: 'Aktualisieren', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('player-overview').getByText('Deutsch / Englisch', { exact: true })).toBeVisible();
  expect((await get(page, 'get_player_language?player_id=' + id)).language).toBe('de+en');
  expect((await get(page, 'get_player_profile?player_id=' + id)).account).toMatchObject({ country: 'PL', is_member: true, discord_id: '223456789012345678' });
  await page.getByRole('tab', { name: 'Identität', exact: true }).click();
  await expect(page.getByTestId('player-identity').getByRole('combobox', { name: 'Spielersprache', exact: true })).toHaveValue('Deutsch / Englisch');
  await page.getByRole('button', { name: 'Kontodaten bearbeiten', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('combobox', { name: 'Spielersprache', exact: true })).toHaveValue('Deutsch / Englisch');
  await page.getByRole('dialog').getByRole('textbox', { name: 'Kontoname', exact: true }).fill('Metadata_Only');
  await page.getByRole('dialog').getByRole('button', { name: 'Aktualisieren', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect((await get(page, 'get_player_language?player_id=' + id)).language).toBe('de+en');
  await page.getByRole('button', { name: 'Kontodaten bearbeiten', exact: true }).click();
  await page.getByRole('dialog').getByRole('combobox', { name: 'Spielersprache', exact: true }).fill('Französisch');
  await page.getByRole('option', { name: 'Französisch', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Aktualisieren', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect((await get(page, 'get_player_language?player_id=' + id)).language).toBe('fr');
});

test('soldier editor can save a missing EOS ID when every other field is locked', async ({ page }) => {
  await open(page, '/identity');
  await page.getByRole('button', { name: 'Soldatendaten ergänzen', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('textbox', { name: 'Spielername', exact: true })).toBeDisabled();
  await dialog.getByRole('textbox', { name: /EOS/ }).fill('00020000000000000000000000000999');
  await expect(dialog.getByRole('button', { name: 'Speichern', exact: true })).toBeEnabled();
  await dialog.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect((await get(page, 'get_player_profile?player_id=' + id)).soldier.eos_id).toBe('00020000000000000000000000000999');
});

test('game history retains session count, date ranges, filtered duration and unknown timestamps', async ({ page }) => {
  await open(page, '/history');
  const list = page.getByRole('list', { name: 'Aufgezeichnete Spielsitzungen', exact: true });
  await expect(list.locator('li')).toHaveCount(3);
  await page.getByRole('spinbutton', { name: 'Anzahl Sitzungen', exact: true }).fill('1');
  await expect(list.locator('li')).toHaveCount(1);
  await page.getByRole('spinbutton', { name: 'Anzahl Sitzungen', exact: true }).fill('3');
  await expect(list.locator('li')).toHaveCount(3);
  await page.getByLabel('Startdatum', { exact: true }).fill('2026-01-04T00:00');
  await expect(list.locator('li')).toHaveCount(1);
  await expect(page.getByTestId('filtered-session-duration')).toContainText('1 Std.');
  await page.getByRole('button', { name: 'Filter zurücksetzen', exact: true }).click();
  await expect(list).toContainText('Zeitzone unbekannt');
});

for (const online of [true, false]) test(`all previous player actions remain available (${online ? 'online' : 'offline'})`, async ({ page }) => {
  const player = online ? id : '76561198000000999';
  const menus = [];
  for (const enabled of [false, true]) {
    await openDemoPage(page, `/records/players/${player}`, { query: { demo_profile_parity: 1, ...(enabled ? { demo_player_evidence: 1 } : {}) } });
    await page.getByRole('button', { name: 'Spieleraktionen', exact: true }).click();
    await expect(page.getByRole('menu').getByRole('menuitem', { name: 'Profil ansehen', exact: true })).toBeVisible();
    // Completing the legacy profile load can replace its menu anchor after
    // the first item becomes visible. allTextContents() itself does not retry.
    // Capture a complete baseline, reopening a replaced menu when necessary.
    let actions;
    await expect.poll(async () => {
      const menu = page.getByRole('menu');
      if (!await menu.isVisible()) {
        await page.getByRole('button', { name: 'Spieleraktionen', exact: true }).click();
      }
      actions = await menu.getByRole('menuitem').allTextContents();
      return actions.length;
    }).toBeGreaterThan(10);
    menus.push(actions);
  }
  expect(menus[1]).toEqual(menus[0]);
  expect(menus[1].length).toBeGreaterThan(10);
});

test('read-only record keeps information while hiding every edit entry point', async ({ page }) => {
  await open(page, '/identity', { demo_player_evidence: 'read', demo_role: 'viewer' });
  await expect(page.getByRole('button', { name: 'Kontodaten bearbeiten', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Soldatendaten ergänzen', exact: true })).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: 'Spielersprache', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Sprache speichern', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Spieleraktionen', exact: true }).click();
  await expect(page.getByRole('menuitem', { name: /Kontodaten bearbeiten|Soldatendaten/ })).toHaveCount(0);
});

for (const width of [320, 768, 1440]) test(`all extended record areas remain usable at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 1000 });
  const errors = collectRuntimeErrors(page);
  for (const section of ['', '/activity', '/history', '/identity', '/logs', '/cases', '/evidence']) {
    await open(page, section);
    await expectNoHorizontalPageOverflow(page);
    if ([320, 1440].includes(width) && ['', '/identity'].includes(section)) await page.screenshot({ path: test.info().outputPath(section ? 'complete-identity.png' : 'complete-overview.png'), fullPage: true });
  }
  expect(errors).toEqual([]);
});


test('partial account rights do not grant soldier, notes or game actions', async ({ page }) => {
  await open(page, '/identity', { demo_profile_permissions: 'can_view_player_profile,can_edit_player_account' });
  await expect(page.getByRole('button', { name: 'Kontodaten bearbeiten', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Soldatendaten ergänzen', exact: true })).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: 'Spielersprache', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Spieleraktionen', exact: true }).click();
  const menu = page.getByRole('menu');
  await expect(menu.getByRole('menuitem', { name: 'Konto bearbeiten', exact: true })).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: /Bestraf|Kicken|Sperren|Soldatendaten/ })).toHaveCount(0);
});

test('old note bookmarks still load and save through the real note route contract', async ({ page }) => {
  const errors = collectRuntimeErrors(page);
  await open(page, '/comments');
  await expect(page.getByText('Synthetic note alpha', { exact: true })).toBeVisible();
  await page.getByRole('textbox', { name: 'Neuer Kommentar', exact: true }).fill('Legacy bookmark regression note');
  await page.getByRole('button', { name: 'Kommentar hinzufügen', exact: true }).click();
  await expect(page.getByText('Legacy bookmark regression note', { exact: true })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Neuer Kommentar', exact: true })).toHaveValue('');
  expect(errors).toEqual([]);
});

test('logs preserve all filter controls, pagination, sorting and exported originals', async ({ page }) => {
  const { readFile } = await import('node:fs/promises');
  await open(page, '/logs');
  const table = page.locator('table');
  await expect(table.locator('tbody tr')).toHaveCount(65);
  await page.getByRole('combobox', { name: 'Einträge pro Seite', exact: true }).first().click();
  await page.getByRole('option', { name: '50 anzeigen', exact: true }).click();
  await expect(table.locator('tbody tr')).toHaveCount(50);
  await page.getByRole('button', { name: 'Nächste Seite', exact: true }).first().click();
  await expect(page.getByText('Seite 2 von 2', { exact: true }).first()).toBeVisible();
  await page.getByRole('combobox', { name: 'Aktion', exact: true }).fill('KILL');
  await page.getByRole('option', { name: /KILL/ }).first().click();
  await page.getByRole('checkbox', { name: 'Exakt', exact: true }).check();
  await page.getByRole('spinbutton', { name: 'Limit', exact: true }).fill('8');
  await page.getByRole('combobox', { name: 'Server', exact: true }).click();
  await page.getByRole('option').filter({ hasText: /#2/ }).first().click();
  await page.getByRole('combobox', { name: /^Sortierung/ }).click();
  await page.getByRole('option', { name: 'Älteste zuerst', exact: true }).click();
  await page.getByLabel('Von', { exact: true }).fill('2026/01/01 00:00');
  await page.getByLabel('Bis', { exact: true }).fill('2026/01/03 23:59');
  await page.getByRole('button', { name: /Anwenden|Filtern|Suchen/ }).click();
  await expect(page).toHaveURL(/action=KILL/);
  await expect(table.locator('tbody tr')).toHaveCount(8);
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Protokolle herunterladen', exact: true }).click();
  const download = await downloadPromise;
  const content = await readFile(await download.path(), 'utf8');
  const lines = content.trim().split('\n');
  expect(lines).toHaveLength(8);
  expect(lines.every(line => line.includes('KILL') && line.includes('Synthetic parity event'))).toBe(true);
  await page.getByRole('button', { name: 'Zurücksetzen', exact: true }).click();
  await expect(page.getByRole('spinbutton', { name: 'Limit', exact: true })).toHaveValue('250');
  await expect(page.getByRole('checkbox', { name: 'Exakt', exact: true })).not.toBeChecked();
});


test('external research links stay directly available from the shared profile header', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Links', exact: true }).click();
  const menu = page.getByRole('menu');
  for (const [name, url] of [
    ['HLL Records', `https://hllrecords.com/profiles/${id}`],
    ['HeLO-System', `https://helo-system.de/statistics/players/${id}`],
    ['HLLoR', `https://hellor.pro/player/${id}`],
  ]) {
    await expect(menu.getByRole('menuitem').filter({ hasText: name })).toHaveAttribute('href', url);
  }
});
