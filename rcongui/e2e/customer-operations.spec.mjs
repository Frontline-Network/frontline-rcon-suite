import { expect, test } from '@playwright/test';
import { collectRuntimeErrors, expectNoHorizontalPageOverflow, openDemoPage } from './helpers.mjs';

const labels = {
  de: ['System', 'Betriebszustand', 'Beweisspeicher', 'Betriebsbereit'],
  en: ['System', 'Service status', 'Evidence storage', 'Operational'],
  fr: ['Système', 'État du service', 'Stockage des preuves', 'Opérationnel'],
};

for (const language of ['de', 'en', 'fr']) {
  test(`customer administrator sees service status and storage without host resources (${language})`, async ({ page }) => {
    const errors = collectRuntimeErrors(page);
    const resources = [];
    page.on('request', request => { if (new URL(request.url()).pathname.endsWith('/get_system_usage')) resources.push(request.url()); });
    await openDemoPage(page, '/records/players', { language, query: { demo_host_resources: 'customer', demo_player_evidence: 'read', demo_evidence_quota: 'extra' } });
    await page.locator(`button[aria-label="${labels[language][0]}"]:not([data-workspace-id])`).click();
    const customer = page.getByTestId('customer-operations');
    await expect(customer).toContainText(labels[language][1]);
    await expect(customer).toContainText(labels[language][3]);
    await expect(customer.getByRole('region', { name: labels[language][2] })).toContainText(language === 'fr' ? '6 Go' : '6 GB');
    await expect(page.getByTestId('sidebar-rcon-memory')).toHaveCount(0);
    await expect(page.getByRole('progressbar', { name: /^(CPU|SSD)$/ })).toHaveCount(0);
    expect(resources).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test('operator keeps CPU, RAM, SSD and resource details', async ({ page }) => {
  await openDemoPage(page, '/records/players');
  await page.locator('button[aria-label="System"]:not([data-workspace-id]):visible').click();
  await expect(page.getByRole('progressbar', { name: 'CPU', exact: true })).toBeVisible();
  await expect(page.getByRole('progressbar', { name: 'SSD', exact: true })).toBeVisible();
  await page.getByTestId('sidebar-rcon-memory').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByTestId('customer-operations')).toHaveCount(0);
});

test('disabled evidence and degraded service have explicit states on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openDemoPage(page, '/records/players', { query: { demo_host_resources: 'customer', demo_instance_state: 'degraded' } });
  await page.getByRole('button', { name: 'Mehr', exact: true }).click();
  const menu = page.getByTestId('wardogs-navigation-panel');
  await menu.getByRole('button', { name: 'System', exact: true })
    .and(page.locator(':not([aria-expanded])')).click();
  await expect(page.getByTestId('customer-operations')).toContainText('Eingeschränkt');
  await expect(page.getByTestId('customer-operations')).toContainText('Noch nicht aktiviert');
  await expectNoHorizontalPageOverflow(page);
});

test('missing evidence permission is not shown as zero usage', async ({ page }) => {
  await openDemoPage(page, '/records/players', { query: { demo_host_resources: 'customer', demo_player_evidence: 'denied' } });
  await page.locator('button[aria-label="System"]:not([data-workspace-id])').click();
  await expect(page.getByTestId('customer-operations')).toContainText('Keine Leseberechtigung');
  await expect(page.getByTestId('customer-operations')).not.toContainText('0 GB');
});
