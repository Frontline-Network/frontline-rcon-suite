import { expect, test } from '@playwright/test';
import { collectRuntimeErrors, expectNoHorizontalPageOverflow, openDemoPage } from './helpers.mjs';
const profile = '/records/players/76561198000000001';
test('account language saves directly from the overview and refreshes immediately', async ({ page }) => {
  const errors = collectRuntimeErrors(page);
  await openDemoPage(page, profile, { query: { demo_player_evidence: 1 } });
  const overview = page.getByTestId('player-overview');
  await expect(overview.getByRole('heading', { name: 'Spieler & Konto', exact: true })).toBeVisible();
  await expect(overview.getByRole('heading', { name: 'Moderationsstatus', exact: true })).toBeVisible();
  await overview.getByRole('button', { name: 'Spielersprache ändern', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('combobox', { name: 'Spielersprache', exact: true }).fill('Französisch');
  await page.getByRole('option', { name: /Französisch/ }).click();
  await dialog.getByRole('button', { name: 'Aktualisieren', exact: true }).click();
  await expect(overview.getByText('Französisch', { exact: true })).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await page.getByRole('tab', { name: 'Identität', exact: true }).click();
  await expect(page.getByTestId('player-identity').getByRole('combobox', { name: 'Spielersprache', exact: true })).toHaveValue('Französisch');
  expect(errors).toEqual([]);
});
test('logs have a direct selected tab with the existing table', async ({ page }) => {
  const errors = collectRuntimeErrors(page);
  await openDemoPage(page, profile, { query: { demo_player_evidence: 1 } });
  await page.getByRole('tab', { name: 'Protokolle', exact: true }).click();
  await expect(page).toHaveURL(/\/logs(?:\?|$)/);
  await expect(page.getByRole('tab', { name: 'Protokolle', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('table')).toBeVisible();
  await expectNoHorizontalPageOverflow(page);
  expect(errors).toEqual([]);
});
test('read-only viewers have no account-edit entry point', async ({ page }) => {
  await openDemoPage(page, profile, { query: { demo_player_evidence: 'read', demo_role: 'viewer' } });
  await expect(page.getByTestId('player-overview')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Spielersprache ändern', exact: true })).toHaveCount(0);
});
for (const width of [320, 768, 1440]) test(`overview and logs fit ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 1000 });
  await openDemoPage(page, profile, { query: { demo_player_evidence: 1 } });
  await expectNoHorizontalPageOverflow(page);
  if (width < 900) {
    await page.getByRole('button', { name: 'Protokolle', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Bereiche der Spielerakte · Protokolle' })).toBeVisible();
  } else {
    await page.getByRole('tab', { name: 'Protokolle', exact: true }).click();
    await expect(page.getByRole('tab', { name: 'Protokolle', exact: true })).toHaveAttribute('aria-selected', 'true');
  }
  await expectNoHorizontalPageOverflow(page);
});
