import { test, expect } from "@playwright/test";
import { openDemoPage, expectNoHorizontalPageOverflow } from "./helpers.mjs";
test.use({
  storageState: { cookies: [], origins: [] },
  hasTouch: true,
  isMobile: true,
  viewport: { width: 390, height: 844 },
});
const button = (root, name) =>
  root.getByRole("button", { name, exact: typeof name === "string" });
const path = "/records/players/76561198000000001";
const query = {
  demo_profile_parity: 1,
  demo_player_evidence: "read",
  demo_game: "hll_vietnam",
  demo_map: "wdevg_warfare_day",
};

for (const width of [320, 390]) {
  test(`one phone player overview at ${width}px, with accurate data and copyable IDs on demand`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 760 });
    const main = await openDemoPage(page, path, { query });
    const overview = main.getByTestId("player-overview");
    await expect(main.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(overview.getByText("2 Std.", { exact: true })).toBeVisible();
    await expect(button(overview, /^Vorfälle/)).toContainText("1 offen");
    await expect(button(overview, /^Beweise/)).toContainText("2");
    await expect(main.getByTestId("player-identifiers")).toHaveCount(0);
    await expect(
      main.getByRole("heading", { name: "Spielaktivität" })
    ).toHaveCount(0);
    for (const name of [
      "Nachrichten",
      "Beobachtung entfernen",
      "Moderationsverlauf",
      "Identität",
    ]) {
      const target = button(overview, name);
      await expect(target).toBeVisible();
      const bounds = await target.boundingBox();
      expect(bounds.height).toBeGreaterThanOrEqual(44);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    }
    await button(overview, /^Spieler & Konto/).tap();
    const sheet = page.getByRole("dialog", { name: "Spieler & Konto" });
    await expect(sheet.getByTestId("player-identifiers")).toContainText(
      "76561198000000001"
    );
    await expect(button(sheet, /Kopieren Steam-ID/i)).toBeEnabled();
    await expect(button(sheet, "Spielersprache ändern")).toBeVisible();
    expect(
      await sheet.evaluate((el) => el.scrollWidth - el.clientWidth)
    ).toBeLessThanOrEqual(1);
    await button(sheet, "Schließen").tap();
    await button(overview, "Identität").tap();
    await expect(page).toHaveURL(/\/76561198000000001\/identity/);
    const identity = main.getByTestId("player-identity");
    await expect(button(identity, "Soldat")).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    await button(identity, "Konto").tap();
    await expect(identity.getByRole("complementary")).toBeVisible();
    await expectNoHorizontalPageOverflow(page);
    await button(identity, "Soldat").tap();
    await expect(identity.getByRole("complementary")).toBeHidden();
    await expectNoHorizontalPageOverflow(page);
  });
}

test("a phone note opens only that player's moderation notes", async ({
  page,
}) => {
  const main = await openDemoPage(page, path, { query });
  const note = button(main, /^Adminnotiz/);
  await expect(note).toContainText("Synthetic note alpha");
  await note.tap();
  await expect(page).toHaveURL(/76561198000000001\/activity\?source=notes/);
  await expect(main.getByTestId("player-activity")).toContainText(
    "Synthetic note alpha"
  );
});

test("secondary profile identifiers remain reachable on narrow phones", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 680 });
  const main = await openDemoPage(
    page,
    "/records/players/f0a11e0d000000000000000000000001",
    { query }
  );
  const overview = main.getByTestId("player-overview");
  await expect(button(overview, "Nachrichten")).toHaveCount(0);
  await button(overview, /^Spieler & Konto/).tap();
  const sheet = page.getByRole("dialog", { name: "Spieler & Konto" });
  const ids = sheet.getByTestId("player-identifiers");
  await expect(ids).toContainText("f0a11e0d000000000000000000000001");
  await expect(ids).toContainText("76561198000000001");
  expect(
    await ids.evaluate((el) => el.scrollWidth - el.clientWidth)
  ).toBeLessThanOrEqual(1);
  await expectNoHorizontalPageOverflow(page);
});

for (const language of ["en", "fr"]) {
  test(`localized player summary and account controls fit after rotation in ${language}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 710 });
    const main = await openDemoPage(page, path, { query, language });
    const overview = main.getByTestId("player-overview");
    await expect(overview).toBeVisible();
    await expect(overview).not.toContainText("mobileLive.");
    await expectNoHorizontalPageOverflow(page);
    const trigger = overview.locator('button[aria-haspopup="dialog"]').first();
    await trigger.tap();
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByTestId("player-identifiers")).toBeVisible();
    await page.setViewportSize({ width: 800, height: 360 });
    await expect(sheet.getByTestId("player-identifiers")).toBeVisible();
    await expectNoHorizontalPageOverflow(page);
    await page.setViewportSize({ width: 1280, height: 840 });
    await expect(sheet).toBeHidden();
    await expect(main.getByRole("tablist")).toBeVisible();
  });
}

test("long player names get a full title row beside the map, with both actions still reachable", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 710 });
  const main = await openDemoPage(page, path, {
    query: { ...query, demo_long_record_name: 1 },
  });
  const heading = main.getByRole("heading", {
    level: 1,
    name: "FrontlineSpielleiter",
  });
  await expect(heading).toBeVisible();
  const menu = button(main, /^Bereiche der Spielerakte/);
  const actions = button(main, "Spieleraktionen");
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 760 });
    await page.evaluate(() => document.fonts.ready.then(() => true));
    await expect
      .poll(() =>
        heading.evaluate(
          (h) =>
            h.getBoundingClientRect().height /
            parseFloat(getComputedStyle(h).lineHeight)
        )
      )
      .toBeLessThan(1.1);
    const bounds = await heading.boundingBox();
    for (const trigger of [menu, actions]) {
      const rect = await trigger.boundingBox();
      expect(rect.height).toBeGreaterThanOrEqual(44);
      expect(rect.y + rect.height).toBeLessThanOrEqual(bounds.y);
    }
    await expectNoHorizontalPageOverflow(page);
  }
  await actions.tap();
  await expect(page.getByRole("dialog")).toBeVisible();
});
