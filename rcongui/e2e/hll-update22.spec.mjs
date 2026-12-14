import { expect, test } from '@playwright/test';
import { collectRuntimeErrors, expectNoHorizontalPageOverflow, openDemoPage } from './helpers.mjs';
import layers from '../src/mirage/fixtures/hll-update22-layers.json' with { type: 'json' };

const query = { demo_hll_update22: '1' };

test('all Update 22 layers show their own artwork and intact IDs in rotation', async ({ page }) => {
  const errors = collectRuntimeErrors(page);
  await openDemoPage(page, '/settings/maps/rotation', { query });
  const catalog = page.getByTestId('rotation-map-catalog');
  await expect(catalog).toBeVisible();
  const backend = await page.evaluate(async () => (await (await fetch('/api/get_maps')).json()).result);
  expect(backend.map(layer => layer.id)).toEqual(layers.map(layer => layer.id));
  const search = page.getByRole('textbox').first();
  for (const layer of layers) {
    await search.fill(layer.id);
    const row = catalog.locator('.wardogs-map-list-row');
    await expect(row).toHaveCount(1);
    await expect(row).toContainText(layer.map.pretty_name);
    const image = row.locator('img');
    await expect(image).toHaveAttribute('src', new RegExp('/' + layer.image_name + '$'));
    if (layer.game_mode === 'skirmish') await expect(row.getByText('Skirmish', { exact: true })).toBeVisible();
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

test('Lake Balaton objectives use the large map and a vertical sector grid', async ({ page }) => {
  const errors = collectRuntimeErrors(page);
  await openDemoPage(page, '/settings/maps/objectives', { query });
  const map = page.getByTestId('objective-tactical-map');
  await expect(map.locator('img')).toHaveAttribute('src', '/tac-maps/lakebalaton.webp');
  await expect.poll(() => map.locator('img').evaluate(img => img.naturalWidth)).toBe(4340);
  await expect(map.getByRole('button')).toHaveCount(25);
  await expect(map.getByRole('button').nth(0)).toBeDisabled();
  await expect(map.getByRole('button').nth(1)).toBeEnabled();
  await expect(map.getByRole('button').nth(4)).toBeDisabled();
  expect(errors).toEqual([]);
});

test('Skirmish retains its German name and disables objective editing', async ({ page }) => {
  await openDemoPage(page, '/settings/maps/objectives', {
    query: { ...query, demo_map: 'lakebalaton_skirmish_day' },
  });
  await expect(page.getByText('Im Modus Skirmish können die Sektoren nicht geändert werden.')).toBeVisible();
  await expect(page.getByTestId('objective-tactical-map')).toHaveCount(0);
});

for (const [layer, layout, count] of [
  ['lakebalaton_warfare_dawn', 'lakebalaton', 6],
  ['lakebalaton_skirmish_day', 'lakebalaton-skirmish', 4],
]) {
  test(`live map uses the matching Lake Balaton HQ overlay for ${layer}`, async ({ page }) => {
    const errors = collectRuntimeErrors(page);
    await openDemoPage(page, '/views/live-map', { query: { tacticalHllMap: layer } });
    await expect(page.getByTestId('player-map-marker')).toHaveCount(100);
    await expect(page.getByTestId('live-map-grid').locator('text')).toHaveCount(20);
    const hq = `/live-maps/${layout}-hq.svg`;
    for (const src of [`/tac-maps/${layout}.webp`, hq]) {
      await expect(page.locator(`svg image[href="${src}"]`)).toHaveCount(1);
      await page.evaluate(async (url) => {
        const img = new Image();
        img.src = url;
        await img.decode();
      }, src);
    }
    expect((await (await page.request.get(hq)).text()).match(/data-hq=/g)).toHaveLength(count);
    await expectNoHorizontalPageOverflow(page);
    expect(errors).toEqual([]);
  });
}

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
