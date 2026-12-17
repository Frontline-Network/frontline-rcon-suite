import { expect, test } from "@playwright/test";
import {
  collectRuntimeErrors,
  expectNoHorizontalPageOverflow,
  openDemoPage,
} from "./helpers.mjs";

for (const [game, map, caps, guns, hqs] of [
  ["hll", "carentan", 15, 6, 6],
  ["hll_vietnam", "wdev_g", 8, 0, 4],
]) {
  test(`Warfare geofences on ${map} show map-specific markers and save protected HQs safely`, async ({
    page,
  }) => {
    const errors = collectRuntimeErrors(page);
    const main = await openDemoPage(page, "/settings/maps/geofences", {
      query: { demo_game: game },
    });
    const field = main.getByTestId("geofence-map");
    const image = field.locator("img").first();
    await expect
      .poll(() => image.evaluate((img) => img.naturalWidth))
      .toBeGreaterThan(0);
    if (map === "wdev_g")
      await expect(image).toHaveAttribute("src", "/live-maps/wdev_g.webp");
    await expect(field.getByTestId("capture-point")).toHaveCount(caps);
    await expect(field.getByTestId("artillery-spawn")).toHaveCount(guns);
    const add = main.getByRole("button", { name: "Alle HQs anlegen" });
    await add.click();
    await expect(add).toHaveCount(0);
    const save = main.getByRole("button", { name: "Speichern", exact: true });
    await save.click();
    const key = "crcon.demo.geofences." + (game === "hll" ? "hll" : "hllv");
    const saved = () =>
      page.evaluate((k) => JSON.parse(sessionStorage.getItem(k)), key);
    await expect.poll(saved).not.toBeNull();
    const config = await saved();
    expect(config).toMatchObject({ enabled: false, dry_run: true });
    expect(Object.keys(config.maps)).toEqual([map]);
    expect(config.maps[map]).toHaveLength(hqs);
    for (const zone of config.maps[map]) {
      expect(zone).toMatchObject({ buffer_m: 25, punish_hq_kills: false });
      expect(zone.rectangles).toHaveLength(1);
    }
    await expect(save).toBeDisabled();
    await page.reload();
    await expect(field).toBeVisible();
    await expect(add).toHaveCount(0);
    await expectNoHorizontalPageOverflow(page);
    expect(errors).toEqual([]);
  });

  test(`Staged access for ${game} previews both teams, preserves HQs and saves the map scope`, async ({
    page,
  }) => {
    const errors = collectRuntimeErrors(page);
    if (game !== "hll") await page.setViewportSize({ width: 390, height: 844 });
    const main = await openDemoPage(page, "/settings/maps/geofences", {
      query: { demo_game: game },
    });
    const legend = main.getByTestId("geofence-legend");
    await expect(legend).toContainText("Legende");
    await expect(
      main.getByTestId("map-viewport").getByTestId("geofence-legend")
    ).toHaveCount(0);
    await main.getByRole("button", { name: "Vergrößern", exact: true }).click();
    await legend.scrollIntoViewIfNeeded();
    await expect(legend).toBeInViewport({ ratio: 1 });
    await main.getByRole("button", { name: "Alle HQs anlegen" }).click();
    const open = main.getByTestId("sector-preset");
    await open.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByTestId("sector-legend")).toContainText("Neutral");
    await expect(dialog.getByTestId("sector-map")).toHaveAccessibleName(
      /E–F Neutral/
    );
    await expect(dialog.getByTestId("sector-band")).toHaveCount(5);
    const us = dialog.getByTestId("sector-allies");
    const enemy = dialog.getByTestId("sector-axis");
    await expect(us).toContainText("A–F");
    await expect(enemy).toContainText("E–J");
    const sim = dialog.getByRole("group", { name: /Simulation/ });
    await sim.getByRole("button", { name: "1:4" }).click();
    await expect(us).toContainText("A–F");
    await expect(enemy).toContainText("A–J");
    await sim.getByRole("button", { name: "3:2" }).click();
    await expect(us).toContainText("A–H");
    const stage = dialog.getByTestId("sector-stage-near");
    await stage.getByRole("button", { name: "3:2" }).click();
    await expect(us).toContainText("A–F");
    await stage.getByRole("spinbutton").fill("7");
    const far = dialog.getByTestId("sector-stage-far");
    await far.getByRole("spinbutton").fill("6");
    const apply = dialog.getByRole("button", { name: /übernehmen/ });
    await expect(apply).toBeDisabled();
    await far.getByRole("spinbutton").fill("15");
    await dialog.getByRole("button", { name: "7 min", exact: true }).click();
    await expect(us).toContainText("A–H");
    await expect(enemy).toContainText("C–J");
    await dialog.getByRole("slider").press("End");
    await expect(us).toContainText("A–J");
    await expect(enemy).toContainText("A–J");
    const count = game === "hll" ? 21 : 7;
    await dialog.getByText("Alle " + count + " Karten dieses Spiels").click();
    await apply.click();
    await expect(main.getByTestId("sector-access")).toContainText("A–J");
    await expect(legend).toContainText("Gesperrt");
    await main.getByRole("button", { name: "Speichern", exact: true }).click();
    const saved = () =>
      page.evaluate(
        (k) => JSON.parse(sessionStorage.getItem(k)),
        "crcon.demo.geofences." + (game === "hll" ? "hll" : "hllv")
      );
    await expect.poll(saved).not.toBeNull();
    const cfg = await saved();
    expect(cfg).toMatchObject({ enabled: false, dry_run: true });
    expect(Object.keys(cfg.sector_presets)).toHaveLength(count);
    expect(cfg.maps[map]).toHaveLength(hqs);
    for (const p of Object.values(cfg.sector_presets)) {
      expect(p).toMatchObject({
        mode: "or",
        near: { minute: 7, scores: ["4:1"] },
        far: { minute: 15, scores: ["4:1"] },
      });
    }
    await page.reload();
    await open.click();
    await expect(stage.getByRole("spinbutton")).toHaveValue("7");
    await expect(far.getByRole("spinbutton")).toHaveValue("15");
    await dialog.getByRole("combobox").first().click();
    await page.getByRole("option", { name: "Nur Spielstand" }).click();
    await expect(dialog.getByRole("slider")).toHaveCount(0);
    await apply.click();
    await main.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect
      .poll(async () => (await saved()).sector_presets[map].mode)
      .toBe("score");
    expect(
      Object.values((await saved()).sector_presets).filter(
        (p) => p.mode === "or"
      )
    ).toHaveLength(count - 1);
    await open.click();
    page.once("dialog", (d) => d.accept());
    await dialog.getByRole("button", { name: "Entfernen (1)" }).click();
    await main.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect
      .poll(async () => Object.keys((await saved()).sector_presets).length)
      .toBe(count - 1);
    expect((await saved()).maps[map]).toEqual(cfg.maps[map]);
    await expectNoHorizontalPageOverflow(page);
    expect(errors).toEqual([]);
  });
}
