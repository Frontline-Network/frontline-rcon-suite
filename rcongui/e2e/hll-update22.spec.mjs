import { expect, test } from '@playwright/test';
import { collectRuntimeErrors, expectNoHorizontalPageOverflow, openDemoPage } from './helpers.mjs';
import layers from '../src/mirage/fixtures/hll-update22-layers.json' with { type: 'json' };

const query = { demo_hll_update22: '1' };

test('all announced HLL layers are searchable and selectable in the rotation with intact IDs and loaded placeholders', async ({ page }) => {
  const errors = collectRuntimeErrors(page);
  await openDemoPage(page, '/settings/maps/rotation', { query });
  const catalog = page.getByTestId('rotation-map-catalog');
  const backend = await page.evaluate(async () => (await (await fetch('/api/get_maps')).json()).result);
  expect(backend.map(layer => layer.id)).toEqual(layers.map(layer => layer.id));
  const search = page.getByRole('textbox').first();
  for (const layer of layers) {
    await search.fill(layer.id);
    const row = catalog.locator('.wardogs-map-list-row');
    await expect(row).toHaveCount(1);
    await expect(row).toContainText(layer.map.pretty_name);
    const image = row.locator('img');
    await expect.poll(() => image.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
  }
  await search.fill('KHA_L_1943_Conquest_Day');
  await catalog.getByRole('button', { name: /hinzufügen/ }).click();
  await expect(page.getByTestId('rotation-map-draft').locator('article')).toHaveCount(4);
  await expect(page.getByTestId('rotation-map-draft')).toContainText('Kharkov');
  expect(errors).toEqual([]);
});

test('Lake Balaton offensive and Conquest variants can enter the vote pool on a narrow screen', async ({ page }) => {
  const errors = collectRuntimeErrors(page);
  await openDemoPage(page, '/settings/maps/votemap/whitelist', { query });
  const available = page.getByTestId('votemap-available-maps');
  const search = available.getByRole('textbox', { name: 'Karten durchsuchen' });
  for (const id of ['lakebalaton_offensiverus_dawn', 'lakebalaton_offensiveger_dusk', 'lakebalaton_conquest_day']) {
    await search.fill(id);
    await available.getByRole('button', { name: 'Lake Balaton zum Kartenpool hinzufügen' }).click();
  }
  await expect(page.getByTestId('votemap-selected-pool')).toContainText('Eroberung (Conquest)');
  await expect(page.getByTestId('config-save-button')).toBeEnabled();
  await page.setViewportSize({ width: 320, height: 812 });
  await expectNoHorizontalPageOverflow(page);
  expect(errors).toEqual([]);
});

test('unconfirmed Lake Balaton objective geometry stays safely unavailable without broken artwork', async ({ page }) => {
  const errors = collectRuntimeErrors(page);
  await openDemoPage(page, '/settings/maps/objectives', { query });
  await expect(page.getByText('Die Kartenausrichtung und Taktikkarte sind für diese neue Karte noch nicht bestätigt.', { exact: false })).toBeVisible();
  await expect(page.getByTestId('objective-tactical-map')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Anwenden|Bestätigen/ })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('confirmed existing map geometry retains the objective picker', async ({ page }) => {
  const errors = collectRuntimeErrors(page);
  await openDemoPage(page, '/settings/maps/objectives');
  await expect(page.getByTestId('objective-tactical-map')).toBeVisible();
  await expect(page.getByTestId('objectives-workbench')).toBeVisible();
  expect(errors).toEqual([]);
});

for (const [language, label] of [['en', 'Conquest'], ['fr', 'Conquête']]) {
  test(`HLL Conquest is translated in the ${language} map catalog`, async ({ page }) => {
    const errors = collectRuntimeErrors(page);
    await openDemoPage(page, '/settings/maps/rotation', { query, language });
    await page.getByRole('textbox').first().fill('lakebalaton_conquest_day');
    await expect(page.getByTestId('rotation-map-catalog').getByText(label, { exact: true })).toBeVisible();
    expect(errors).toEqual([]);
  });
}
