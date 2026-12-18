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
        n === 2 ? /scale\(1\.1625\)/ : /scale\(3\)/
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
  test(
    "Map framing, layer counts and filters on " + query.demo_game,
    async ({ page }) => {
      await page.setViewportSize({ width: 1920, height: 1080 });
      const main = await openDemoPage(page, "/views/live-map", { query });
      const surface = main.getByTestId("map-surface");
      const canvas = surface.locator("svg[viewBox][role=group]");
      const counters = main.getByTestId("sector-players");
      const checkFit = async (aspect) => {
        const { width, height } = await canvas.boundingBox();
        expect(width / height).toBeCloseTo(aspect, 2);
        expect(width).toBeCloseTo((await surface.boundingBox()).width - 2, 0);
        const bounds = await canvas.evaluate((node) => {
          const { top, left, bottom, right } = node.getBoundingClientRect();
          return [
            ...node.querySelectorAll(
              '[data-testid="round-hq"], [data-testid="round-cap"], [data-testid="player-map-marker"]'
            ),
          ].every((m) => {
            const r = m.getBoundingClientRect();
            return (
              r.x + r.width / 2 >= left &&
              r.x + r.width / 2 <= right &&
              r.y + r.height / 2 >= top &&
              r.y + r.height / 2 <= bottom
            );
          });
        });
        expect(bounds).toBe(true);
      };
      const total = async () =>
        counters
          .locator("text")
          .evaluateAll((nodes) =>
            nodes.reduce((sum, n) => sum + Number(n.textContent), 0)
          );
      await expect(counters).toHaveCount(5);
      await expect.poll(total).toBe(98);
      await checkFit(n === 2 ? 2 : 0.72);
      await main
        .getByRole("button", { name: "Vergrößern", exact: true })
        .click();
      await main
        .getByRole("button", { name: "Gesamtkarte", exact: true })
        .click();
      await expect(canvas).toHaveAttribute("viewBox", "0 0 1000 1000");
      await expect(main.getByTestId("map-camera")).toHaveAttribute(
        "transform",
        /scale\(1\)/
      );
      await checkFit(1);
      await main
        .getByRole("button", { name: "Spielfeld", exact: true })
        .click();
      await page.setViewportSize({ width: 1440, height: 900 });
      await checkFit(n === 2 ? 2 : 0.72);
      await main
        .getByLabel("Spieler suchen", { exact: true })
        .fill("Demo Spieler 01");
      await expect.poll(total).toBe(1);
      await main
        .getByTestId("round-panel")
        .getByLabel("Spieler", { exact: true })
        .uncheck();
      await expect(counters).toHaveCount(0);
      await expectNoHorizontalPageOverflow(page);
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
