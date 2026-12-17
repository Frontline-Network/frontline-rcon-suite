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
}
