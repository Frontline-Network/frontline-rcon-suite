import { test, expect } from "@playwright/test";
import {
  openDemoPage,
  expectNoHorizontalPageOverflow,
  collectRuntimeErrors,
} from "./helpers.mjs";
const hll = {
  demo_board: "1",
  demo_game: "hll",
  demo_hll_update22: "1",
  demo_map: "lakebalaton_warfare_day",
  tacticalHllMap: "lakebalaton_warfare_day",
};
const vietnam = {
  demo_board: "1",
  demo_game: "hll_vietnam",
  demo_map: "wdevg_warfare_day",
};
for (const [query, n, team, hqs] of [
  [hll, 5, "GER", 6],
  [vietnam, 2, "NVA", 4],
]) {
  test(
    "Live map layers and editor link on " + query.demo_game,
    async ({ page }) => {
      const errors = collectRuntimeErrors(page);
      await page.setViewportSize({ width: 1500, height: 1000 });
      const main = await openDemoPage(page, "/views/live-map", { query });
      const panel = main.getByTestId("round-panel");
      await expect(panel.getByText("Geofences aktiv")).toBeVisible();
      await expect(main.getByTestId("round-cap")).toHaveCount(n);
      await expect(main.getByTestId("round-sector")).toHaveCount(5);
      await expect(main.getByTestId("round-hq")).toHaveCount(hqs);
      await expect(main.getByTestId("player-map-marker")).toHaveCount(98);
      await panel.getByTestId("round-sector").first().click();
      await expect(main.getByTestId("map-camera")).toHaveAttribute(
        "transform",
        /scale\(3\)/
      );
      await panel.getByTestId("round-sector").nth(2).click();
      await expect(main.getByTestId("map-camera")).toHaveAttribute(
        "transform",
        n === 2 ? /scale\(2\.325\)/ : /scale\(3\)/
      );
      await main.getByRole("button", { name: "Ansicht zurücksetzen" }).click();
      const restricted = main.getByTestId("live-restriction");
      await expect(restricted).toHaveCount(hqs / 2 + 1);
      const first = await restricted
        .first()
        .locator("rect")
        .getAttribute(hqs === 4 ? "x" : "y");
      await panel
        .getByRole("button", { name: new RegExp("^" + team + " ") })
        .click();
      await expect(restricted.first().locator("rect")).not.toHaveAttribute(
        hqs === 4 ? "x" : "y",
        first
      );
      await panel.getByLabel("Zonen", { exact: true }).uncheck();
      await expect(restricted).toHaveCount(0);
      if (n === 2) {
        await panel.getByLabel("Mögliche Caps").check();
        await expect(main.getByTestId("possible-cap")).toHaveCount(6);
        await expect(main.getByTestId("round-cap")).toHaveCount(2);
      }
      await panel.getByRole("button", { name: "Zoneneintritte heute" }).click();
      await expect(main.getByTestId("daily-heat")).toHaveCount(4);
      await panel.getByRole("button", { name: "HQ-Kills heute" }).click();
      await expect(main.getByTestId("daily-heat")).toHaveCount(2);
      await expectNoHorizontalPageOverflow(page);
      await panel.getByRole("link", { name: "Regeln bearbeiten" }).click();
      await expect(
        main.getByRole("link", { name: "Live-Karte öffnen" })
      ).toBeVisible();
      await main.getByRole("button", { name: "Vorschau", exact: true }).click();
      await expect(
        main.getByLabel("Entwurf mit Live-Positionen prüfen")
      ).toHaveCount(0);
      await main.getByRole("link", { name: "Live-Karte öffnen" }).click();
      await expect(main.getByTestId("round-cap")).toHaveCount(n);
      expect(errors).toEqual([]);
    }
  );
}
for (const [language, query] of [
  ["fr", hll],
  ["en", vietnam],
])
  test("Round overview fits phone in " + language, async ({ page }) => {
    await page.setViewportSize({ width: 370, height: 860 });
    const main = await openDemoPage(page, "/views/live-map", {
      query,
      language,
    });
    await expect(main.getByTestId("round-score")).toBeVisible();
    await expect(main.getByTestId("round-overlay")).toBeVisible();
    await expectNoHorizontalPageOverflow(page);
  });
