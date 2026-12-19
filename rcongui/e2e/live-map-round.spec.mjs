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

test("A delayed live sample keeps the field, camera and both external rails", async ({
  page,
}) => {
  const errors = collectRuntimeErrors(page);
  await page.setViewportSize({ width: 1500, height: 1000 });
  const main = await openDemoPage(page, "/views/live-map", {
    query: { ...vietnam, tacticalScenario: "stale-recovery" },
  });
  const status = main.getByTestId("live-map-status");
  const restrictions = main.getByTestId("live-restriction");
  const layout = () =>
    main.getByTestId("map-surface").evaluate((root) => {
      const svg = root.querySelector("svg[role=group]");
      const { top, left, width, height } = svg.getBoundingClientRect();
      return {
        top: top + scrollY,
        left,
        width,
        height,
        crop: svg.getAttribute("viewBox"),
        camera: root
          .querySelector('[data-testid="map-camera"]')
          .getAttribute("transform"),
        rails: root.querySelectorAll(
          '[data-testid="sector-rail"], [data-testid="player-rail"]'
        ).length,
      };
    });
  await expect(restrictions).toHaveCount(5);
  await main.getByRole("button", { name: "Vergrößern", exact: true }).click();
  const before = await layout();
  expect(before.rails).toBe(2);
  await expect(status).toContainText("Messung verzögert", { timeout: 20000 });
  expect(await layout()).toEqual(before);
  await expect(main.getByTestId("round-panel")).toBeVisible();
  await expect(restrictions).toHaveCount(0);
  await expect(status).toContainText("Live-Daten werden aktualisiert", {
    timeout: 15000,
  });
  await expect(restrictions).toHaveCount(5);
  expect(await layout()).toEqual(before);
  expect(errors).toEqual([]);
});

test("Empty polls and pending rounds keep only the current layer's geometry", async ({
  page,
}) => {
  const errors = collectRuntimeErrors(page);
  const main = await openDemoPage(page, "/views/live-map", { query: hll });
  const status = main.getByTestId("live-map-status");
  const camera = main.getByTestId("map-camera");
  const canvas = main.getByTestId("map-surface").locator("svg[role=group]");
  const change = (params) =>
    page.evaluate((fields) => {
      const url = new URL(location.href);
      for (const [key, value] of Object.entries(fields))
        url.searchParams.set(key, value);
      history.replaceState(history.state, "", url);
    }, params);
  await expect(main.getByTestId("live-restriction")).toHaveCount(7);
  await main.getByRole("button", { name: "Vergrößern", exact: true }).click();
  const crop = await canvas.getAttribute("viewBox");
  const zoom = await camera.getAttribute("transform");
  for (const [scenario, text] of [
    ["empty-sample", "Messung verzögert"],
    ["round-pending", "Rundenbeginn"],
  ]) {
    await change({ tacticalScenario: scenario });
    await expect(status).toContainText(text);
    await expect(main.getByTestId("live-restriction")).toHaveCount(0);
    await expect(main.getByTestId("round-cap")).toHaveCount(0);
    await expect(main.getByTestId("sector-range")).toHaveCount(5);
    await expect(main.getByTestId("sector-players")).toHaveCount(5);
    await expect(main.getByTestId("round-hq")).toHaveCount(6);
    await expect(camera).toHaveAttribute("transform", zoom);
    await expect(canvas).toHaveAttribute("viewBox", crop);
  }
  await change({ tacticalScenario: "" });
  await expect(main.getByTestId("live-restriction")).toHaveCount(7);
  await expect(main.getByTestId("round-cap")).toHaveCount(5);
  await expect(camera).toHaveAttribute("transform", zoom);
  await change({
    ...vietnam,
    tacticalHllMap: "",
    tacticalScenario: "domination",
  });
  await expect(canvas).toHaveAttribute("viewBox", "0 285 1000 430");
  await expect(camera).toHaveAttribute("transform", /scale\(1\)/);
  await expect(main.getByTestId("round-hq")).toHaveCount(4);
  await expect(main.getByTestId("sector-range").first()).toHaveText("A–B");
  await expect(main.getByTestId("round-cap")).toHaveCount(0);
  await expect(main.getByTestId("live-restriction")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("Missing calibration keeps the rails without reporting false zeros", async ({
  page,
}) => {
  const main = await openDemoPage(page, "/views/live-map", {
    query: { ...hll, tacticalScenario: "uncalibrated" },
  });
  await expect(main.getByTestId("sector-range")).toHaveCount(5);
  const counts = main.getByTestId("sector-players");
  await expect(counts).toHaveCount(5);
  await expect(counts.first()).toHaveAccessibleName(/Keine Spielerpositionen/);
  await expect(counts.locator("[data-side]")).toHaveText(Array(10).fill("–"));
  await expect(main.getByTestId("player-map-marker")).toHaveCount(0);
});

for (const query of [hll, { ...vietnam, tacticalScenario: "domination" }]) {
  test(
    "External counts fit a narrow phone on " + query.demo_game,
    async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 800 });
      const main = await openDemoPage(page, "/views/live-map", { query });
      const cells = main.getByTestId("sector-players");
      await expect(cells).toHaveCount(5);
      await expect(main.getByTestId("sector-range")).toHaveCount(5);
      if (query.tacticalScenario === "domination") {
        await expect(main.getByTestId("round-cap")).toHaveCount(0);
        await expect(
          main.getByTestId("sector-range").first()
        ).toHaveAccessibleName("A–B");
      }
      const numbers = cells.locator("[data-side]");
      await expect(numbers).toHaveCount(10);
      const visible = await numbers.evaluateAll((items) =>
        items.every((el) => {
          const box = el.getBoundingClientRect();
          const cell = el.closest("[data-range]").getBoundingClientRect();
          return (
            box.width > 0 &&
            box.height > 0 &&
            box.top >= cell.top - 1 &&
            box.bottom <= cell.bottom + 1 &&
            box.left >= cell.left - 1 &&
            box.right <= cell.right + 1
          );
        })
      );
      expect(visible).toBe(true);
      await expectNoHorizontalPageOverflow(page);
    }
  );
}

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
        n === 2 ? /scale\(1\.0535\)/ : /scale\(3\)/
      );
      await main.getByRole("button", { name: "Ansicht zurücksetzen" }).click();
      const restricted = main.getByTestId("live-restriction");
      await expect(restricted).toHaveCount(hqs + 1);
      const protectedHQs = (owner) =>
        main.locator(`[data-testid="live-restriction"][data-hq-owner="${owner}"]`);
      for (const owner of ["axis", "allies"]) {
        await expect(protectedHQs(owner)).toHaveCount(hqs / 2);
        await expect(protectedHQs(owner).first().locator("rect")).toHaveCount(2);
      }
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
      for (const owner of ["axis", "allies"]) {
        await expect(protectedHQs(owner)).toHaveCount(hqs / 2);
      }
      const teamFilter = main.getByRole("combobox", { name: /^Team\b/ });
      await teamFilter.click();
      await page.getByRole("option", {name: hqs === 4 ? "Süd" : "Alliierte"}).click();
      await expect(protectedHQs("allies")).toHaveCount(hqs / 2);
      await expect(protectedHQs("axis")).toHaveCount(0);
      await teamFilter.click();
      await page.getByRole("option", {name: hqs === 4 ? "Nord" : "Achsenmächte"}).click();
      await expect(protectedHQs("axis")).toHaveCount(hqs / 2);
      await expect(protectedHQs("allies")).toHaveCount(0);
      await teamFilter.click();
      await page.getByRole("option", {name: "Alle", exact: true}).click();
      await expect(restricted).toHaveCount(hqs + 1);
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
    "External rails stay aligned with the sector lines on " + query.demo_game,
    async ({ page }) => {
      await page.setViewportSize({ width: 1550, height: 1010 });
      const main = await openDemoPage(page, "/views/live-map", { query });
      const surface = main.getByTestId("map-surface");
      const canvas = surface.locator("svg[role=group]");
      const panel = main.getByTestId("round-panel");
      const horizontal = n === 2;
      const checkRails = async () => {
        const result = await surface.evaluate((root, h) => {
          const map = root.querySelector("svg[role=group]");
          const svg = map.getBoundingClientRect();
          const axis = h ? "left" : "top",
            end = h ? "right" : "bottom";
          const rails = ["sector-rail", "player-rail"].map((id) =>
            root.querySelector('[data-testid="' + id + '"]')
          );
          const [a, b] = rails.map((r) => r.getBoundingClientRect());
          const outside = h
            ? a.bottom <= svg.top + 0.1 && b.top >= svg.bottom - 0.1
            : a.right <= svg.left + 0.1 && b.left >= svg.right - 0.1;
          const cuts = [
            ...map.querySelectorAll(
              '[data-testid="sector-boundary"] path:first-child'
            ),
          ]
            .map((p) => p.getBoundingClientRect()[axis])
            .filter((x) => x > svg[axis] + 0.05 && x < svg[end] - 0.05);
          const expected = [svg[axis], ...cuts, svg[end]];
          const errors = rails.flatMap((rail) => {
            const cells = [...rail.children].map((c) =>
              c.getBoundingClientRect()
            );
            if (cells.length + 1 !== expected.length) return [Infinity];
            return cells.flatMap((c, i) => [
              Math.abs(c[axis] - expected[i]),
              Math.abs(c[end] - expected[i + 1]),
            ]);
          });
          return { outside, error: Math.max(...errors), count: cuts.length };
        }, horizontal);
        expect(result.outside).toBe(true);
        expect(result.count).toBeGreaterThan(0);
        expect(result.error).toBeLessThan(1);
      };
      await expect(main.getByTestId("sector-boundary")).toHaveCount(4);
      await expect(main.getByTestId("live-sector-fill")).toHaveCount(5);
      await expect(
        main.getByTestId("live-map-grid").locator("[data-cell]")
      ).toHaveCount(100);
      await expect(main.getByTestId("outside-playable")).toBeAttached();
      await expect(main.getByTestId("round-cap").locator("text")).toHaveCount(
        0
      );
      await panel.getByLabel("Cap-Namen", { exact: true }).check();
      await expect(main.getByTestId("round-cap").locator("text")).toHaveCount(
        n
      );
      await checkRails();
      await main
        .getByRole("button", { name: "Vergrößern", exact: true })
        .click();
      await canvas.scrollIntoViewIfNeeded();
      await checkRails();
      const r = await canvas.boundingBox();
      const x = r.x + r.width / 2,
        y = r.y + r.height / 2;
      const camera = main.getByTestId("map-camera");
      const before = await camera.getAttribute("transform");
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 47, y + 39, { steps: 6 });
      await page.mouse.up();
      await expect(camera).not.toHaveAttribute("transform", before);
      await checkRails();
      await main
        .getByRole("button", { name: "Gesamtkarte", exact: true })
        .click();
      await checkRails();
      await panel.getByLabel("Sektorgrenzen", { exact: true }).uncheck();
      await expect(main.getByTestId("sector-boundary")).toHaveCount(0);
      await expect(main.getByTestId("playable-area")).toBeAttached();
      await expect(main.getByTestId("sector-range")).toHaveCount(5);
      await panel.getByLabel("Raster", { exact: true }).uncheck();
      await expect(main.getByTestId("live-map-grid")).toHaveCount(0);
      await expectNoHorizontalPageOverflow(page);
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
        const trackWidth =
          n === 2
            ? 0
            : (await main.getByTestId("sector-rail").boundingBox()).width +
              (await main.getByTestId("player-rail").boundingBox()).width;
        expect(width + trackWidth).toBeCloseTo(
          (await surface.boundingBox()).width - 2,
          0
        );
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
          .locator("[data-side]")
          .evaluateAll((nodes) =>
            nodes.reduce((sum, n) => sum + Number(n.textContent), 0)
          );
      await expect(counters).toHaveCount(5);
      await expect.poll(total).toBe(98);
      await checkFit(n === 2 ? 1000 / 430 : 0.63);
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
      await checkFit(n === 2 ? 1000 / 430 : 0.63);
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

test("Vạn Tường keeps all six HQs protected at 1:4 with no known objective", async ({page}) => {
  await page.setViewportSize({width: 1600, height: 1100});
  const main = await openDemoPage(page, "/views/live-map", {
    query: {...vietnam, demo_map: "wdeva_warfare_day", tacticalScenario: "hq-unknown"},
  });
  await expect(main.getByText(/Letztes Ziel unbekannt.*bleiben gesperrt/)).toBeVisible();
  await expect(main.getByTestId("inactive-hq")).toHaveCount(0);
  for (const side of ["allies", "axis"]) {
    const owner = '[data-hq-owner="' + side + '"]';
    await expect(main.locator('[data-testid="live-restriction"]' + owner)).toHaveCount(3);
    await expect(main.locator('[data-testid="hq-protection-status"]' + owner)
      .filter({hasText: "Geschützt"})).toHaveCount(3);
  }
});

test("US HQ 2 on Khe Sanh remains identifiable when the last objective opens", async ({page}) => {
  await page.setViewportSize({width: 1600, height: 1100});
  const main = await openDemoPage(page, "/views/live-map", {
    query: {...vietnam, tacticalScenario: "hq-release"},
  });
  const us = main.getByRole("img", {name:"US HQ 2", exact:true});
  const nva = main.getByRole("img", {name:"NVA HQ 2", exact:true});
  const open = main.getByTestId("inactive-hq");
  await expect(open).toHaveCount(1);
  await expect(open).toHaveAttribute("data-hq-owner","allies");
  const usColor = await us.locator("circle").last().getAttribute("fill");
  const nvaColor = await nva.locator("circle").last().getAttribute("fill");
  expect(usColor).not.toBe(nvaColor);
  const outline = open.locator("rect");
  await expect(outline).toHaveAttribute("fill","none");
  await expect(outline).toHaveAttribute("stroke",usColor);
  await expect(outline).toHaveAttribute("stroke-dasharray","5 4");
  const active = main.locator('[data-testid="live-restriction"][data-hq-owner="axis"]');
  await expect(active).toHaveCount(2);
  await expect(active.last().locator("rect").last()).toHaveAttribute("fill",nvaColor);
  await expect(open.locator("text")).toHaveText("Freigegeben");
  await expect(main.getByTestId("hq-protection-status").filter({hasText:"US HQ 2 · Freigegeben"})).toBeVisible();
  await page.screenshot({path:"test-results/khe-sanh-1-4-protection.png"});
  await main.getByRole("combobox",{name:/^Team\b/}).click();
  await page.getByRole("option",{name:"Süd"}).click();
  await expect(active).toHaveCount(0);
  await expect(open).toHaveCount(1);
  await expect(main.getByTestId("hq-protection-status")).toHaveCount(2);
});
