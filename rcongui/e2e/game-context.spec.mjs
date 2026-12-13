import { expect, test } from "@playwright/test";
import { openDemoPage, VIEWPORTS } from "./helpers.mjs";

test.describe("game and server context", () => {
  test.use({ viewport: VIEWPORTS.desktop });

  test("normalizes the HLL Vietnam API identifier", async ({ page }) => {
    await openDemoPage(page, "/", { query: { demo_game: "hll_vietnam" } });

    await expect(
      page.getByTestId("global-server-switcher")
    ).toHaveAccessibleName(/HLL: Vietnam/);
  });

  test("distinguishes HLL and HLL Vietnam in a multi-server installation", async ({
    page,
  }) => {
    await openDemoPage(page, "/", {
      query: {
        demo_game: "hll",
        demo_multiserver: 1,
        demo_other_game: "hll_vietnam",
      },
    });

    await page.getByTestId("global-server-switcher").click();
    const menu = page.getByRole("menu", { name: "Server wechseln" });
    await expect(
      menu.getByRole("menuitem", { name: /Frontline #2.*HLL/ })
    ).toBeVisible();
    await expect(
      menu.getByRole("menuitem", { name: /Vietnam #3.*HLLV/ })
    ).toBeVisible();
  });

  test("keeps the local server available without peer discovery rights", async ({ page }) => {
    await openDemoPage(page, "/", {
      query: { demo_multiserver: 1, demo_profile_permissions: "can_view_connection_info" },
    });
    await page.getByTestId("global-server-switcher").click();
    const menu = page.getByRole("menu", { name: "Server wechseln" });
    await expect(menu.getByRole("menuitem", { name: /Frontline #2/ })).toBeVisible();
    await expect(menu.getByRole("menuitem")).toHaveCount(1);
  });

  test("does not invent a game label for an unknown identifier", async ({
    page,
  }) => {
    await openDemoPage(page, "/", { query: { demo_game: "future_game" } });

    await expect(page.getByText("HLL", { exact: true })).toHaveCount(0);
    await expect(page.getByText("HLL: Vietnam", { exact: true })).toHaveCount(
      0
    );
  });
});
