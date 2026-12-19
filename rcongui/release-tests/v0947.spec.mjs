import { readFileSync } from "node:fs";
import { test, expect } from "@playwright/test";
import { guides } from "../src/features/updates/install-guides.mjs";

const version = process.env.RELEASE_VERSION;
test.skip(!["v0.9.47", "v0.9.48", "v0.9.49", "v0.9.50", "v0.9.51", "v0.9.52", "v0.9.53"].includes(version), "localized release announcement");
const endpoint = `/api/get_update_channel?frontend_version=${version}`;

async function login(request, username) {
  const response = await request.post("/api/login", {
    data: { username, password: "isolated-test-only" },
  });
  expect((await response.json()).result).toBe(true);
  const channel = await request.get(endpoint);
  expect(channel.headers()["cache-control"]).toContain("no-store");
  const { result } = await channel.json();
  expect(result.status).toBe("ready");
  expect(result.source).toBe("bundled");
  return result;
}

test("complete reviewed notes stay private and only published releases show highlights", async ({ request }) => {
  expect((await request.get(endpoint)).status()).toBe(401);
  expect((await (await request.get("/tag_version")).text()).trim()).toBe(version);
  const result = await login(request, "busy");
  const current = result.releases.find(entry => entry.current);
  const reviewed = readFileSync(new URL(`../../docs/releases/${version}.md`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const [notes, metadata] = reviewed.split("<!-- crcon-highlights");
  expect(current.tag_name).toBe(version);
  expect(current.body.trim()).toBe(notes.trim());
  if (current.prepared) {
    expect(current.published_at).toBeNull();
    expect(current.highlights).toBeNull();
    expect(result.highlight_state).toBeNull();
  } else {
    expect(current.highlights).toEqual(JSON.parse(metadata.split("-->")[0]));
    expect(result.highlight_state).toMatchObject({ release_version: version, auto_show: true });
  }
  const mismatch = await request.get("/api/get_update_channel?frontend_version=v0.9.46");
  expect((await mismatch.json()).result.status).toBe("version_mismatch");
});

test("the new announcement appears once after seeing the previous version", async ({ page, context }) => {
  test.skip(!["v0.9.49", "v0.9.50", "v0.9.51", "v0.9.52", "v0.9.53"].includes(version));
  const result = await login(context.request, "upgrade-seen");
  test.skip(result.releases.find(entry => entry.current).prepared);
  expect(result.highlight_state).toMatchObject({ release_version: version, auto_show: true });
  await page.goto("/");
  await expect(page.locator("#release-spotlight-title")).toBeVisible();
  const updated = await (await context.request.get(endpoint)).json();
  expect(updated.result.highlight_state).toMatchObject({ release_version: version, auto_show: false });
  await page.reload();
  await expect(page.locator("#release-spotlight-title")).toHaveCount(0);
});

test("mobile announcement follows the saved language and switches copy, artwork and action together", async ({ page, context }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const result = await login(context.request, "aurora");
  const current = result.releases.find(entry => entry.current);
  await page.addInitScript(() => {
    if (!localStorage.getItem("crcon.language")) localStorage.setItem("crcon.language", "de");
  });
  if (current.prepared) {
    await page.goto(`/updates?release=${version}`);
    await expect(page.getByRole("article")).toContainText(
      version === "v0.9.47" ? "Aurora auf Desktop und Smartphone" :
      version === "v0.9.53" ? "HQ-Schutz bei unbekanntem Ziel" :
      version === "v0.9.52" ? "Beide HQs auf der Live-Karte" :
      version === "v0.9.51" ? "Live-Karte für HLL und HLL Vietnam" :
      version === "v0.9.50" ? "Geofences in allen Spielmodi" : "Warfare-Geofences für beide Spiele"
    );
    await expect(page.locator("#release-spotlight-title")).toHaveCount(0);
    return;
  }
  await page.goto("/");
  const content = current.highlights;
  const dialog = page.getByRole("dialog");
  for (const [lang, label] of [["de", "Deutsch"], ["en", "English"], ["fr", "Français"]]) {
    if (lang !== "de") await dialog.getByRole("button", { name: label, exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
    await expect(dialog.locator("#release-spotlight-title")).toHaveText(content.title[lang]);
    await expect(dialog.locator("#release-spotlight-description")).toHaveText(content.description[lang]);
    for (const item of content.items) {
      await expect(dialog).toContainText(item.title[lang]);
      await expect(dialog).toContainText(item.description[lang]);
    }
    if (version !== "v0.9.47") {
      await expect.poll(() => dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      continue;
    }
    const image = dialog.getByRole("img", { name: content.image_alt[lang] });
    await expect(image).toHaveAttribute("src", `/updates/aurora-mobile-${lang}.jpg`);
    await image.evaluate(img => img.decode());
    await expect(dialog.getByRole("button", { name: content.action.label[lang] })).toBeVisible();
    await expect.poll(() => dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    await page.screenshot({ path: testInfo.outputPath(`aurora-${lang}.png`), animations: "disabled" });
    await dialog.getByRole("button", { name: content.action.label[lang] }).click();
    const guide = guides[lang];
    await expect(dialog.locator("#release-spotlight-title")).toHaveText(guide.title);
    for (const [platform, button] of [["android", "Android"], ["ios", "iPhone"]]) {
      await dialog.getByRole("button", { name: button, exact: true }).click();
      const list = dialog.getByRole("list", { name: guide[platform].title });
      await expect(list.getByRole("listitem")).toHaveCount(5);
      for (const [step, text] of guide[platform].steps) {
        await expect(list).toContainText(step);
        await expect(list).toContainText(text);
        expect(current.body).toContain(text);
      }
      await expect(dialog).toContainText(guide[platform].tip);
      await expect.poll(() => list.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      await page.screenshot({ path: testInfo.outputPath(`guide-${platform}-${lang}.png`), animations: "disabled" });
    }
    await dialog.getByRole("button", { name: guide.back, exact: true }).click();
  }
});
