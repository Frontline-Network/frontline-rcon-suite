import { expect, test } from '@playwright/test';
import { collectRuntimeErrors, expectNoHorizontalPageOverflow, openDemoPage } from './helpers.mjs';

const profile = '/records/players/76561198000000001';

test('purchased capacity can be refreshed immediately while the previous quota is still cached', async ({ page }) => {
  await openDemoPage(page, `${profile}/evidence`, { query: { demo_player_evidence: '1', demo_evidence_quota: 'after-purchase' } });
  const storage = page.getByRole('region', { name: 'Beweisspeicher', exact: true });
  await expect(storage).toContainText(' / 1 GB');
  await page.evaluate(() => { window.__demo_evidence_purchase_completed = true; });
  await storage.getByRole('button', { name: 'Speicherstand aktualisieren' }).click();
  await expect(storage).toContainText(' / 6 GB');
});

test('shared evidence quota shows included and purchased space and the hosting purchase destination', async ({ page }) => {
  const errors = collectRuntimeErrors(page);
  await openDemoPage(page, `${profile}/evidence`, { query: { demo_player_evidence: '1', demo_evidence_quota: 'extra' } });
  const storage = page.getByRole('region', { name: 'Beweisspeicher', exact: true });
  await expect(storage).toBeVisible();
  await expect(storage).toContainText('Inklusive:');
  await expect(storage).toContainText('Zugekauft:');
  const quota = await page.evaluate(async () => (await fetch('/api/player-evidence/v1/quota')).json());
  expect(quota.quota).toBe(6_000_000_000);
  await expect(storage.getByRole('link', { name: 'Speicher auf fln.gg erweitern' })).toHaveAttribute('href', 'https://fln.gg/mein-konto/game-hosting/');
  await page.setViewportSize({ width: 320, height: 812 });
  await expectNoHorizontalPageOverflow(page);
  expect(errors).toEqual([]);
});

test('expired or exhausted quota preserves evidence and notes while preventing a new oversized upload', async ({ page }) => {
  const errors = collectRuntimeErrors(page);
  await openDemoPage(page, `${profile}/cases`, { query: { demo_player_evidence: '1', demo_evidence_quota: 'full' } });
  await expect(page.getByRole('region', { name: 'Beweisspeicher', exact: true })).toContainText('Das Speicherkontingent ist ausgeschöpft.');
  await expect(page.getByRole('link', { name: 'Speicher auf fln.gg erweitern' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Notiz hinzufügen', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Notiz', exact: true }).fill('Notizen bleiben bei vollem Speicher möglich.');
  await dialog.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(page.getByText('Notizen bleiben bei vollem Speicher möglich.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Beleg hinzufügen', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Screenshot oder Video', exact: true }).click();
  await dialog.locator('input[type="file"]').setInputFiles({ name: 'quota.png', mimeType: 'image/png', buffer: Buffer.from('synthetic') });
  await expect(dialog).toContainText('Die Datei überschreitet den freien Beweisspeicher.');
  await expect(dialog.getByRole('button', { name: 'Beleg sichern', exact: true })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Schließen', exact: true }).click();
  await page.getByRole('tab', { name: 'Beweise', exact: true }).click();
  await expect(page.getByText('Demo: Referenzaufnahme', { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});
