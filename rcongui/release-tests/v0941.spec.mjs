import { readFileSync } from "node:fs";
import { test, expect } from "@playwright/test";

const version = process.env.RELEASE_VERSION;
test.skip(!["v0.9.41", "v0.9.42", "v0.9.43", "v0.9.44", "v0.9.45", "v0.9.46"].includes(version), "final image pair release-notes contract");

test("matching final images expose the complete reviewed release notes privately", async ({ page, context }) => {
  const endpoint = `/api/get_update_channel?frontend_version=${version}`;
  expect((await context.request.get(endpoint)).status()).toBe(401);
  expect((await context.request.post("/api/login", {
    data: { username: "hotfix", password: "isolated-test-only" },
  })).ok()).toBe(true);
  expect((await (await context.request.get("/tag_version")).text()).trim()).toBe(version);
  const response = await context.request.get(endpoint);
  expect(response.headers()["cache-control"]).toContain("no-store");
  const { result } = await response.json();
  expect(result.status).toBe("ready");
  expect(result.source).toBe("bundled");
  const current = result.releases.find(entry => entry.current);
  const reviewed = readFileSync(new URL(`../../docs/releases/${version}.md`, import.meta.url), "utf8").replace(/\r\n/g, "\n").trim();
  expect(current.tag_name).toBe(version);
  expect(current.body.trim()).toBe(reviewed);
  expect(current.highlights).toBeNull();
  if (current.prepared) {
    expect(current.published_at).toBeNull();
    expect(result.highlight_state).toBeNull();
  }
  const mismatch = await context.request.get("/api/get_update_channel?frontend_version=v0.9.36");
  expect((await mismatch.json()).result.status).toBe("version_mismatch");
  await page.goto(`/updates?release=${version}`);
  const article = page.getByRole("article");
  for (const [, title] of reviewed.matchAll(/^#{2,3} (.+)$/gm)) {
    await expect(article.getByRole("heading", { name: title, exact: true })).toBeVisible();
  }
  if (version === "v0.9.46") {
    await expect(article).toContainText("p261214scan01");
    await expect(article).toContainText("Skirmish");
    for (const [layout, count, size] of [["lakebalaton", 6, 4340], ["lakebalaton-skirmish", 4, 4096]]) {
      const dimensions = await page.evaluate(async (name) => {
        const img = new Image();
        img.src = `/tac-maps/${name}.webp`;
        await img.decode();
        return [img.naturalWidth, img.naturalHeight];
      }, layout);
      expect(dimensions).toEqual([size, size]);
      const hq = await context.request.get(`/live-maps/${layout}-hq.svg`);
      expect(hq.status()).toBe(200);
      expect((await hq.text()).match(/data-hq=/g)).toHaveLength(count);
    }
  } else {
    await expect(article).toContainText("PLAYER_EVIDENCE_ENABLED=false");
    await expect(article).toContainText("p261208evidence01");
  }
  if (["v0.9.42", "v0.9.43", "v0.9.44", "v0.9.45"].includes(version)) {
    await expect(article).toContainText("p261209round01");
  }
  if (version === "v0.9.45") {
    for (const revision of ["p261213send01", "p261213look01", "p261214scan01"]) {
      await expect(article).toContainText(revision);
    }
    await expect(article).toContainText("ai_config.player_translation_enabled");
  }
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
