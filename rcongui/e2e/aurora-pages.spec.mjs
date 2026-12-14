import { test, expect } from "@playwright/test";
import { openDemoPage, expectNoHorizontalPageOverflow } from "./helpers.mjs";

test.use({
  storageState: { cookies: [], origins: [] },
  hasTouch: true,
  isMobile: true,
  viewport: { width: 320, height: 670 },
});

async function expectPageFits(page, main) {
  await expectNoHorizontalPageOverflow(page);
  await expect
    .poll(() => main.evaluate((node) => node.scrollWidth - node.clientWidth))
    .toBeLessThanOrEqual(1);
  const more = page.getByRole("button", { name: "Mehr", exact: true });
  await expect(more).toBeInViewport();
  await expect(main.locator("[data-banner]")).toBeVisible();
}

for (const path of [
  "/",
  "/incidents",
  "/views/team",
  "/views/live-map",
  "/records/players",
  "/records/blacklists",
  "/records/game-logs",
  "/records/vips",
  "/stats/live-sessions",
  "/stats/games",
  "/settings/general",
  "/settings/templates/reason",
  "/settings/maps/rotation",
  "/settings/automods/level",
  "/settings/integrations",
  "/settings/integrations/chat",
  "/apps",
  "/documentation",
]) {
  test(`Aurora mobile navigation and resizing on ${path}`, async ({ page }) => {
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const main = await openDemoPage(page, path);
    await expect(main.getByRole("heading").first()).toBeVisible();
    if (path === "/settings/templates/reason") {
      const categories = main.getByRole("button", { name: /Kategorien/ });
      await categories.tap();
      await page
        .getByRole("dialog")
        .getByRole("button", { name: /Willkommen/i })
        .tap();
      await expect(page).toHaveURL(/templates\/welcome/);
    }
    if (path === "/stats/live-sessions") {
      const row = main.getByRole("button", { name: /FLN_Raven/ }).first();
      await row.tap();
      const session = page.getByRole("dialog");
      await expect(session).toContainText("FLN_Raven");
      await session.getByRole("button", { name: "Schließen" }).tap();
      await main.getByRole("button", { name: "Tabelle", exact: true }).tap();
      await expect(main.getByRole("table").first()).toBeVisible();
      await main.getByRole("button", { name: "Listenansicht" }).tap();
      await expect(row).toBeVisible();
    }
    if (path === "/settings/integrations/chat") {
      await expect(
        main.getByTestId("integration-module-chat")
      ).toBeInViewport();
      await expect(main.getByTestId("integration-inline-editor")).toBeVisible();
    }
    if (path === "/records/game-logs") {
      await expect(main.locator("#game-log-page-size-label")).toBeVisible();
    }
    await expectPageFits(page, main);
    if (
      ["/views/team", "/views/live-map", "/records/blacklists"].includes(path)
    ) {
      const filter = main.getByRole("button", { name: /^Filter( · \d+)?$/ });
      await expect(filter).toHaveAttribute("aria-expanded", "false");
      await filter.tap();
      await expect(filter).toHaveAttribute("aria-expanded", "true");
      await expectPageFits(page, main);
      await filter.tap();
    }
    await page.setViewportSize({ width: 844, height: 390 });
    await expectPageFits(page, main);
    await page.getByRole("button", { name: "Mehr", exact: true }).tap();
    await expect(page.getByTestId("wardogs-navigation-panel")).toBeVisible();
    await page.getByRole("button", { name: "Schließen", exact: true }).tap();
    await expect(page.getByTestId("wardogs-navigation-panel")).toBeHidden();
    expect(errors).toEqual([]);
  });
}
