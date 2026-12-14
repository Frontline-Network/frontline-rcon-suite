import { test, expect } from "@playwright/test";
import { openDemoPage, expectNoHorizontalPageOverflow } from "./helpers.mjs";

test.use({
  storageState: { cookies: [], origins: [] },
  hasTouch: true,
  isMobile: true,
  viewport: { width: 360, height: 800 },
});

const button = (parent, name) =>
  parent.getByRole("button", { name, exact: typeof name === "string" });

async function choose(page, trigger, label) {
  await trigger.tap();
  const sheet = page.getByRole("dialog");
  await expect(sheet).toBeVisible();
  const item = button(sheet, label);
  await expect(item).toBeEnabled();
  expect((await item.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await item.tap();
  await expect(sheet).toBeHidden();
  await expectNoHorizontalPageOverflow(page);
}

test("a filtered template opens and edits the selected record, preserving search on return", async ({
  page,
}) => {
  const main = await openDemoPage(page, "/settings/templates/message");
  const input = main.getByRole("textbox").first();
  await input.fill("Serverregeln");
  await expect(main.getByText("Frontline Standard")).toBeHidden();
  await main.getByText("Serverregeln", { exact: true }).tap();
  await expect(
    main.getByRole("heading", { name: "Serverregeln" })
  ).toBeVisible();
  await button(main, "Bearbeiten").tap();
  await expect(main.locator('input[name="title"]')).toHaveValue("Serverregeln");
  await expect(main.locator('textarea[name="content"]')).toHaveValue(
    /Serverregeln/
  );
  await button(main, "Abbrechen").tap();
  await button(main, "Vorlagenbibliothek").tap();
  await expect(input).toHaveValue("Serverregeln");
  await button(main, "Neu anlegen").tap();
  await expect(main.locator('input[name="title"]')).toHaveValue("");
  await button(main, "Abbrechen").tap();
  await expect(input).toBeVisible();
});

test("profile sections switch by touch and retain the correct player", async ({
  page,
}) => {
  const path = "/records/players/76561198000000001";
  const main = await openDemoPage(page, path, {
    query: { demo_player_evidence: "read" },
  });
  await choose(page, button(main, /Bereiche der Spielerakte/), "Beweise");
  await expect(page).toHaveURL(/\/76561198000000001\/evidence/);
  await expect(main.getByText("Beweissammlung", { exact: true })).toBeVisible();
});

test("record selection and advanced filters are separate from opening the profile", async ({
  page,
}) => {
  const main = await openDemoPage(page, "/records/players");
  const select = main.getByRole("checkbox", { name: /FLN_Raven/ });
  await expect(select).toBeHidden();
  await button(main, "Aktionen für FLN_Raven öffnen").tap();
  const sheet = page.getByRole("dialog", { name: "FLN_Raven" });
  await expect(
    sheet.getByRole("menuitem", { name: /Profil/ }).first()
  ).toBeVisible();
  await button(sheet, "Schließen").tap();
  await button(main, "Auswählen").tap();
  await select.tap();
  await expect(select).toBeChecked();
  await button(main, "Fertig").scrollIntoViewIfNeeded();
  await button(main, "Fertig").tap();
  await expect(select).toBeHidden();
  await button(main, "Filter").tap();
  await button(page.getByRole("dialog"), "Schließen").tap();
  await expect(
    main.getByRole("link", { name: /FLN_Raven/ }).first()
  ).toBeVisible();
});

test("live statistics on a narrow phone allow selection and player inspection", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 670 });
  const main = await openDemoPage(page, "/stats/live-game");
  const checkbox = main.getByRole("checkbox", { name: /FLN_Raven/ });
  await checkbox.tap();
  await expect(checkbox).toBeChecked();
  await button(main, /FLN_Raven/)
    .first()
    .tap();
  await expect(page.getByRole("dialog")).toContainText("FLN_Raven");
  await expectNoHorizontalPageOverflow(page);
});

test("map sections fit narrow phones and link to their settings", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 670 });
  for (const [path, label] of [
    ["rotation", /Bereiche der Kartenrotation/],
    ["votemap", /Bereiche der Kartenabstimmung/],
  ]) {
    const main = await openDemoPage(page, "/settings/maps/" + path);
    const picker = button(main, label);
    await choose(page, picker, /^Einstellungen/);
    await expect(page).toHaveURL(new RegExp(path + "/settings"));
    await expect(picker).toHaveText("Einstellungen");
    await page.goBack();
    await expect(picker).not.toHaveText("Einstellungen");
    await expect(picker).toBeVisible();
  }
});

test("integration switcher works on direct links and after rotation", async ({
  page,
}) => {
  const main = await openDemoPage(page, "/settings/integrations/audit");
  await choose(page, button(main, /Integrationen · Audit/), /Chat-Spiegelung/);
  await expect(page).toHaveURL(/integrations\/chat/);
  await page.setViewportSize({ width: 844, height: 390 });
  await choose(page, button(main, /Integrationen · Chat/), /^Audit$/);
  await expect(page).toHaveURL(/integrations\/audit/);
  await expect(main.getByTestId("integration-inline-editor")).toBeVisible();
});

test("rule summary and section menu preserve edits without submitting", async ({
  page,
}) => {
  const main = await openDemoPage(page, "/settings/automods/level");
  const summary = button(main, "Zusammenfassung");
  await summary.tap();
  await expect(summary).toHaveAttribute("aria-expanded", "true");
  await summary.tap();
  const value = main.locator('input[type="number"]').first();
  await value.fill("28");
  const picker = main
    .locator('button[aria-haspopup="dialog"]')
    .filter({ hasText: "Startbedingung" })
    .first();
  await choose(page, picker, /Levelgrenzen/);
  await choose(
    page,
    main
      .locator('button[aria-haspopup="dialog"]')
      .filter({ hasText: "Levelgrenzen" })
      .first(),
    /Startbedingung/
  );
  await expect(value).toHaveValue("28");
  const save = main.getByTestId("config-save-button");
  await expect(save).toBeInViewport();
  await expectNoHorizontalPageOverflow(page);
  const prompt = page.waitForEvent("dialog");
  const leave = button(page, "Spieler").last().tap();
  const confirmation = await prompt;
  expect(confirmation.type()).toBe("confirm");
  await confirmation.dismiss();
  await leave;
  await expect(value).toHaveValue("28");
});
