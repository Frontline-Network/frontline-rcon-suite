import { expect, test } from '@playwright/test';
import { collectRuntimeErrors, openDemoPage } from './helpers.mjs';

const profile = '/records/players/76561198000000001/cases';
for (const language of [
  { code: 'en', tabs: ['Overview', 'Incidents', 'Evidence', 'Moderation history', 'Game history', 'Identity'], create: 'Create incident', title: 'Title', category: 'Category', other: 'Other', save: 'Save', cancel: 'Cancel', open: 'Open' },
  { code: 'fr', tabs: ['Aperçu', 'Incidents', 'Preuves', 'Historique de modération', 'Historique de jeu', 'Identité'], create: 'Créer un incident', title: 'Titre', category: 'Catégorie', other: 'Autre', save: 'Enregistrer', cancel: 'Annuler', open: 'Ouvert' },
]) {
  test(`player evidence is localized in ${language.code}`, async ({ page }) => {
    const errors = collectRuntimeErrors(page);
    await openDemoPage(page, profile, { language: language.code, query: { demo_player_evidence: 1 } });
    for (const name of language.tabs) await expect(page.getByRole('tab', { name, exact: true })).toBeVisible();
    await expect(page.getByText(language.open, { exact: true })).toBeVisible();
    await page.getByRole('button', { name: language.create, exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('textbox', { name: language.title, exact: true })).toBeVisible();
    await expect(dialog.getByRole('combobox', { name: `${language.category} ${language.other}`, exact: true })).toHaveText(language.other);
    await expect(dialog.getByRole('button', { name: language.save, exact: true })).toBeVisible();
    await dialog.getByRole('button', { name: language.cancel, exact: true }).click();
    expect(errors).toEqual([]);
  });
}

test('changing language updates existing case labels without reloading or translating evidence content', async ({ page }) => {
  await openDemoPage(page, profile, { query: { demo_player_evidence: 1 } });
  await expect(page.getByText('Offen', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Sprache', exact: true }).click();
  await page.getByRole('menuitem', { name: 'English', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'Incidents', exact: true })).toBeVisible();
  await expect(page.getByText('Open', { exact: true })).toBeVisible();
  await expect(page.getByText('Beispiel: Auffälliger Spielername', { exact: true }).first()).toBeVisible();
});
