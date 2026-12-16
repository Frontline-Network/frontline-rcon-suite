import { test, expect } from "@playwright/test";
import { openDemoPage, expectNoHorizontalPageOverflow, VIEWPORTS } from "./helpers.mjs";

test.use({ hasTouch: true, storageState: { cookies: [], origins: [] } });
const storageKey = "crcon.demo.appearance.admin";

for (const [preset, accent] of [
  ["frontline-gold", "#c59a4a"],
  ["tactical-blue", "#5c9ed6"],
  ["custom", "#72d197"],
  ["wardogs", "#dda44e"],
]) {
  test(`${preset} shares the phone layout and retains its desktop palette and navigation`, async ({ page }) => {
    const saved = { preset, mode: "dark", customAccent: "#72d197", wardogsStyle: "amber" };
    await page.addInitScript(({ key, value }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(value));
    }, { key: storageKey, value: saved });
    const root = page.locator("html");
    const desktop = page.getByTestId(preset === "wardogs" ? "wardogs-toolbar" : "desktop-command-rail");
    const nav = page.getByRole("navigation", { name: "Mobile Hauptnavigation" });
    const checkPreset = async () => {
      await expect(root).toHaveAttribute("data-theme-preset", preset);
      await expect.poll(() => root.evaluate(el =>
        getComputedStyle(el).getPropertyValue("--template-palette-primary-main").trim().toLowerCase()
      )).toBe(accent);
      expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)), storageKey)).toEqual(saved);
    };
    await page.setViewportSize(VIEWPORTS.desktop);
    await openDemoPage(page, "/views/live", { query: { demo_game: "hll_vietnam", demo_map: "wdevg_warfare_day" } });
    await expect(desktop).toBeVisible();
    await checkPreset();

    await page.setViewportSize(VIEWPORTS.mobile);
    await expect(nav.getByRole("button")).toHaveCount(5);
    await expect(page.locator('main img[src="/backgrounds/aurora-khe-sanh.jpg"]')).toBeVisible();
    await checkPreset();
    await page.getByRole("button", { name: "Details zu FLN_Bravo öffnen" }).tap();
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByRole("button", { name: "Nachricht schreiben" })).toBeVisible();
    await sheet.getByRole("button", { name: "Schließen" }).tap();
    await nav.getByRole("button", { name: "Mehr" }).tap();
    await expect(page.getByTestId("wardogs-navigation-panel")).toBeVisible();
    await page.getByRole("button", { name: "Schließen", exact: true }).tap();
    await expectNoHorizontalPageOverflow(page);

    await page.setViewportSize(VIEWPORTS.desktop);
    await expect(desktop).toBeVisible();
    await expect(nav).toHaveCount(0);
    await checkPreset();
    await page.reload();
    await expect(desktop).toBeVisible();
    await checkPreset();
  });
}
