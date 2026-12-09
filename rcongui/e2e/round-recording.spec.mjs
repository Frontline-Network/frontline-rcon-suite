import { expect, test } from "@playwright/test";
import { openDemoPage, collectRuntimeErrors } from "./helpers.mjs";

for (const [language, title] of [
  ["de", "Statistik wird verarbeitet"],
  ["en", "Statistics are being processed"],
  ["fr", "Statistiques en cours de traitement"],
]) {
  test(`incomplete round automatically becomes a finished scoreboard (${language})`, async ({ page }, testInfo) => {
    const errors = collectRuntimeErrors(page);
    await openDemoPage(page, "/stats/games/fln-demo-1", { language, query: { demo_scoreboard_recording: "processing" } });
    await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
    await expect(page.locator('[data-recording-state="complete"]')).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath(`processing-${language}.png`) });
    await expect(page.locator('[data-recording-state="complete"]')).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId("completed-game-player-action-trigger").first()).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.__CRCON_DEMO_SCOREBOARD_READS__)).toBe(2);
    await page.screenshot({ path: testInfo.outputPath(`complete-${language}.png`) });
    expect(errors).toEqual([]);
  });
}

test("empty finished round is shown as finished and is not polled forever", async ({ page }) => {
  await openDemoPage(page, "/stats/games/fln-demo-1", { query: { demo_scoreboard_recording: "empty" } });
  await expect(page.locator('[data-recording-state="complete"]')).toBeVisible();
  await expect(page.getByText("Statistik wird verarbeitet", { exact: true })).toHaveCount(0);
  // Wait beyond the processing poll interval: no second request is appropriate.
  await page.waitForTimeout(5500);
  expect(await page.evaluate(() => window.__CRCON_DEMO_SCOREBOARD_READS__)).toBe(1);
});

test("refresh reloads even a completed round", async ({ page }) => {
  await openDemoPage(page, "/stats/games/fln-demo-1", { query: { demo_scoreboard_recording: "ready" } });
  await expect(page.locator('[data-recording-state="complete"]')).toBeVisible();
  expect(await page.evaluate(() => window.__CRCON_DEMO_SCOREBOARD_READS__)).toBe(1);
  await page.getByRole("button", { name: "Aktualisieren", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.__CRCON_DEMO_SCOREBOARD_READS__)).toBe(2);
});
