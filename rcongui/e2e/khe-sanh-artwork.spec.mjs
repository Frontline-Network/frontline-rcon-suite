import { createHash } from "node:crypto";
import { expect, test } from "@playwright/test";
import {
  collectRuntimeErrors,
  expectNoHorizontalPageOverflow,
  openDemoPage,
  VIEWPORTS,
} from "./helpers.mjs";

const query = { demo_game: "hll_vietnam", demo_map: "wdevg_warfare_day" };
const tacticalPath = "/tac-maps/wdev_g.webp";
const livePath = "/live-maps/wdev_g.webp";
const tacticalSha = "dbc5517ed02d7b2fd25cafbb883adb749bbd72eedebe6af42e1011f36246ef3e";
const liveSha = "ce59c112bfcdf94f06a2b62ded60d9159e173c6e36ec7077b33b1408dd1a7733";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("crcon.preview.highlights:v0.8.8:preview-user", JSON.stringify({ seen: true }));
  });
});

async function expectDecodedImage(page, path, width, height) {
  expect(await page.evaluate(async (src) => {
    const image = new Image();
    image.src = src;
    await image.decode();
    return [image.naturalWidth, image.naturalHeight];
  }, path)).toEqual([width, height]);
}

async function expectMapArtwork(page, path, sha) {
  await expectDecodedImage(page, path, 4340, 4340);
  const response = await page.request.get(path);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("image/webp");
  expect(createHash("sha256").update(await response.body()).digest("hex")).toBe(sha);
}

for (const viewportName of ["desktop", "mobile"]) {
  test.describe(`Khe Sanh on ${viewportName}`, () => {
    test.use({ viewport: VIEWPORTS[viewportName] });

    test("dashboard shows the original preview and map catalog uses its icon", async ({ page }) => {
      const errors = collectRuntimeErrors(page);
      await openDemoPage(page, "/", { query });
      if (viewportName === "desktop") {
        const preview = page.locator('img[src="/maps/wdev_g-day.webp"]').first();
        await expect(preview).toBeVisible();
        await preview.screenshot({ path: `test-results/khe-sanh-preview-${viewportName}.png` });
      } else {
        await expect(page.getByRole("heading", { level: 1, name: "Khe Sanh" })).toBeVisible();
        await expect(page.locator('main img[src="/backgrounds/aurora-khe-sanh.jpg"]')).toBeVisible();
      }
      await expectDecodedImage(page, "/maps/wdev_g-day.webp", 960, 540);
      await expectNoHorizontalPageOverflow(page);

      await openDemoPage(page, "/settings/maps/change", { query });
      const icon = page.locator(viewportName === "mobile"
        ? 'img[src="/maps/wdev_g-day.webp"]'
        : 'img[src="/maps/icons/wdev_g-day.webp"]').first();
      await expect(icon).toBeVisible();
      await expectDecodedImage(page, "/maps/icons/wdev_g-day.webp", 64, 36);
      await expectNoHorizontalPageOverflow(page);
      expect(errors).toEqual([]);
    });

    test("objective view displays the prepared tactical image with four HQs", async ({ page }) => {
      const errors = collectRuntimeErrors(page);
      await openDemoPage(page, "/settings/maps/objectives", { query });
      const map = page.getByTestId("objective-tactical-map");
      await expect(map.locator("img")).toHaveAttribute("src", tacticalPath);
      await expect(map.locator("img")).toHaveAttribute("alt", /Khe Sanh/);
      // The playable strip runs west/east: only top and bottom are blocked.
      // A vertical catalogue entry would darken the HQ edges instead.
      const cells = map.getByRole("button");
      await expect(cells).toHaveCount(25);
      for (const index of [0, 2, 4, 20, 22, 24])
        await expect(cells.nth(index)).toHaveAccessibleName(/nicht verfügbar/);
      for (const index of [5, 9, 10, 14, 15, 19])
        await expect(cells.nth(index)).not.toHaveAccessibleName(/nicht verfügbar/);
      await expectMapArtwork(page, tacticalPath, tacticalSha);
      await map.scrollIntoViewIfNeeded();
      await map.screenshot({ path: `test-results/khe-sanh-objectives-${viewportName}.png` });
      await expectNoHorizontalPageOverflow(page);
      expect(errors).toEqual([]);
    });

    test("live view uses the illustrated HQ map and keeps estimated player display", async ({ page }) => {
      const errors = collectRuntimeErrors(page);
      await openDemoPage(page, "/views/live-map", { query });
      const camera = page.getByTestId("map-camera");
      const image = camera.locator("image");
      await expect(image).toHaveCount(1);
      await expect(image).toHaveAttribute("href", livePath);
      for (const attr of ["x", "y"]) await expect(image).toHaveAttribute(attr, "0");
      for (const attr of ["width", "height"]) await expect(image).toHaveAttribute(attr, "1000");
      await expectMapArtwork(page, livePath, liveSha);
      const markers = page.getByTestId("player-map-marker");
      await expect(markers).toHaveCount(100);
      await expect(markers.first()).toBeVisible();
      await expect(page.getByTestId("live-map-grid")).toHaveCount(0);
      if (viewportName === "mobile") await page.getByRole("button", { name: "Details & Monitor", exact: true }).click();
      const quality = page.getByTestId("map-projection-details");
      await quality.locator("summary").click();
      await expect(quality).toContainText("Die Kartendarstellung ist freigeschaltet");
      await expect(quality).toContainText("Monitorbewertungen bleiben davon getrennt deaktiviert");
      if (viewportName === "mobile") await page.getByRole("button", { name: "Karte", exact: true }).click();
      const canvas = camera.locator("..");
      await canvas.scrollIntoViewIfNeeded();
      await canvas.screenshot({ path: `test-results/khe-sanh-live-${viewportName}.png` });
      await page.getByRole("button", { name: "Vergrößern", exact: true }).click();
      await expect(camera).not.toHaveAttribute("transform", "translate(0 0) scale(1)");
      await expect(markers).toHaveCount(100);
      await expect(image).toHaveCount(1);
      await expectNoHorizontalPageOverflow(page);
      expect(errors).toEqual([]);
    });
  });
}
