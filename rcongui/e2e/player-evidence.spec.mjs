import { expect, test } from '@playwright/test';
import { collectRuntimeErrors, expectNoHorizontalPageOverflow, openDemoPage } from './helpers.mjs';

const profile = '/records/players/76561198000000001';
async function open(page, mode, section = '') {
  return openDemoPage(page, `${profile}${section}`, { query: mode ? { demo_player_evidence: mode } : {} });
}
async function api(page, path, payload) {
  return page.evaluate(async ({ path, payload }) => {
    const response = await fetch(`/api/player-evidence/v1/${path}`, payload === undefined ? {} : {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    });
    return { status: response.status, data: await response.json() };
  }, { path, payload });
}

test('player evidence stays disabled by default and denied users keep the existing profile', async ({ page }) => {
  const errors = collectRuntimeErrors(page);
  for (const mode of [undefined, 'denied']) {
    await open(page, mode);
    await expect(page.getByRole('tab', { name: 'Erhaltene Maßnahmen', exact: true })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Beweise', exact: true })).toHaveCount(0);
    expect((await api(page, 'capabilities')).data.enabled).toBe(false);
    expect((await api(page, 'cases?player_id=76561198000000001')).status).toBe(mode ? 403 : 404);
  }
  // Deliberate denied requests can produce browser resource errors.
  expect(errors.filter(e => !e.includes('Failed to load resource'))).toEqual([]);
});

test('enabled player evidence can create a permanent case and retain its note', async ({ page }) => {
  const errors = collectRuntimeErrors(page);
  await open(page, '1', '/cases');
  await expect(page.getByRole('tab', { name: 'Vorfälle', exact: true })).toBeVisible();
  await expect(page.getByText('Beispiel: Auffälliger Spielername', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Vorfall anlegen', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Titel', exact: true }).fill('Integrationsprüfung');
  await dialog.getByRole('textbox', { name: 'Beschreibung', exact: true }).fill('Synthetischer Prüffall ohne Spielerdaten');
  await dialog.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText('Integrationsprüfung', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Notiz hinzufügen', exact: true }).click();
  await dialog.getByRole('textbox', { name: 'Notiz', exact: true }).fill('Geprüft im kombinierten Kandidaten');
  await dialog.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(page.getByText('Geprüft im kombinierten Kandidaten', { exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Beweise', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'Beweise', exact: true })).toHaveAttribute('aria-selected', 'true');
  expect((await api(page, 'cases?player_id=76561198000000001')).status).toBe(200);
  await expect(page.getByRole('button', { name: 'Beleg öffnen: Demo: Referenzaufnahme', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('read-only evidence hides write controls and rejects direct mutations', async ({ page }) => {
  await open(page, 'read', '/cases');
  await expect(page.getByRole('tab', { name: 'Vorfälle', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Vorfall anlegen', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Notiz hinzufügen', exact: true })).toHaveCount(0);
  const cases = (await api(page, 'cases?player_id=76561198000000001')).data;
  expect(cases).toHaveLength(1);
  const response = await api(page, `cases/${cases[0].id}`, { operation: 'note', text: 'denied', revision: cases[0].revision });
  expect(response.status).toBe(403);
  const after = (await api(page, `cases/${cases[0].id}`)).data;
  expect(after.revision).toBe(cases[0].revision);
});

test('enabled evidence sections fit a narrow mobile viewport', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 812 });
  const errors = collectRuntimeErrors(page);
  for (const section of ['', '/cases', '/evidence', '/activity', '/history', '/identity']) {
    await open(page, '1', section);
    await page.getByRole('button', { name: /^Bereiche der Spielerakte ·/ }).click();
    const sheet = page.getByRole('dialog', { name: 'Bereiche der Spielerakte' });
    await expect(sheet.getByRole('button', { name: 'Vorfälle', exact: true })).toBeVisible();
    await sheet.getByRole('button', { name: 'Schließen' }).click();
    await expectNoHorizontalPageOverflow(page);
  }
  expect(errors).toEqual([]);
});
