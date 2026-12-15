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

const dialog = (page) => page.getByRole("dialog").last();
async function section(page, main, title) {
  await button(main, /^(Bereich auswählen|Bereich|VIP-Bereiche) ·/).tap();
  await button(dialog(page), title).tap();
  await expect(dialog(page)).toBeHidden();
}

test("round timers can be edited and restored without dragging", async ({
  page,
}) => {
  const main = await openDemoPage(page, "/settings/game");
  await section(page, main, /^Rundenzeiten/);
  const field = main.getByRole("spinbutton", {
    name: "Kriegsführung-Rundenzeit",
  });
  await expect(field).toHaveValue("90");
  await expect(main.getByRole("slider")).toHaveCount(0);
  await button(main, "Kriegsführung-Rundenzeit +").tap();
  await expect(field).toHaveValue("91");
  await field.fill("");
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await field.fill("88");
  await button(main, "Standard").first().tap();
  await expect(field).toHaveValue("90");
  await expectNoHorizontalPageOverflow(page);
});

test("a custom protected flag can be created, found and removed", async ({
  page,
}) => {
  const main = await openDemoPage(page, "/settings/automods/level");
  await section(page, main, /^Ausnahmen/);
  const flags = button(main, /^Ausgenommene Spieler-Markierungen/);
  await flags.tap();
  const sheet = dialog(page);
  await sheet.locator("input").first().fill("demo-tag");
  await button(sheet, /demo-tag.*hinzufügen/).tap();
  await button(sheet, /^Fertig/).tap();
  await expect(flags).toHaveAccessibleName(/demo-tag/);
  await flags.tap();
  const tag = button(sheet, /demo-tag/);
  await expect(tag).toHaveAttribute("aria-pressed", "true");
  await tag.tap();
  await button(sheet, /^Fertig/).tap();
  await expect(flags).not.toHaveAccessibleName(/demo-tag/);
});

test("mobile role selector can clear protected roles in a draft", async ({
  page,
}) => {
  const main = await openDemoPage(page, "/settings/automods/seeding");
  await section(page, main, /^Ausnahmen/);
  const roles = button(main, /^Ausgenommene Rollen/);
  await roles.tap();
  await expect(button(dialog(page), /Kommandant/)).toHaveAttribute(
    "aria-pressed",
    "true"
  );
  await button(dialog(page), "Zurücksetzen").tap();
  await expect(dialog(page).locator("[aria-pressed=true]")).toHaveCount(0);
  await button(dialog(page), /^Fertig/).tap();
  await expect(roles).not.toHaveAccessibleName(/Kommandant/);
});

test("simulation action stays reachable on a short screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 620 });
  const main = await openDemoPage(page, "/settings/automods/level");
  await button(main, /Auswirkung testen/).tap();
  const run = button(dialog(page), /Simulation ausführen/);
  await expect(run).toBeInViewport({ ratio: 0.99 });
  await run.tap();
  await expectNoHorizontalPageOverflow(page);
});

test("single chat command reveals its settings in a sheet", async ({
  page,
}) => {
  const main = await openDemoPage(page, "/settings/integrations/chat-commands");
  const command = button(main, /!rules/).first();
  await expect(command).toHaveAttribute("aria-expanded", "false");
  await command.tap();
  await expect(dialog(page)).toBeVisible();
  await expect(
    dialog(page).locator('input[value="!rules"]').first()
  ).toBeVisible();
  await expectNoHorizontalPageOverflow(page);
});

test("VIP journal preserves player navigation and uncertain outcome on mobile", async ({
  page,
}) => {
  const main = await openDemoPage(page, "/settings/others/vip-rewards", {
    query: { demo_vip_notice: "1" },
  });
  await section(page, main, /^Vergabejournal/);
  const journal = main.getByRole("list", { name: "VIP-Vergabejournal" });
  await expect(
    journal.getByRole("link", { name: /synthetic-player/ }).first()
  ).toHaveAttribute("href", /records\/players/);
  await expect(
    journal.getByText("Nachrichtenergebnis unklar", { exact: true })
  ).toBeVisible();
  await expect(main.getByRole("table")).toHaveCount(0);
  await expectNoHorizontalPageOverflow(page);
});

test("VIP search and touch calendar fit a narrow screen", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 710 });
  const main = await openDemoPage(page, "/records/vips");
  await button(main, "VIP hinzufügen").first().tap();
  const search = button(dialog(page), "Spieler suchen");
  await search.tap();
  await expect(search).toHaveAttribute("aria-expanded", "true");
  await search.tap();
  await dialog(page)
    .getByRole("textbox", { name: /Datum auswählen/ })
    .first()
    .tap();
  const calendar = page.locator(".MuiDateCalendar-root");
  await expect(calendar).toBeVisible();
  const bounds = await calendar.boundingBox();
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(320);
  await expectNoHorizontalPageOverflow(page);
});

for (const [path, trigger, apply, name, input, query] of [
  [
    "/records/players",
    "Filter",
    "Ergebnisse anzeigen",
    "player_id",
    "76561198000000001",
    "player_id",
  ],
  ["/records/game-logs", "Filtern", "Filtern", "limit", "200", "limit"],
  [
    "/records/audit-logs",
    "Filtern",
    "Filtern",
    "time_sort",
    "asc",
    "time_sort",
  ],
  [
    "/records/players/76561198000000001/logs",
    "Filter",
    "Suchen",
    "action",
    "CHAT",
    "action",
  ],
]) {
  test("filter submitted by touch on " + path, async ({ page }) => {
    const main = await openDemoPage(page, path, {
      query: { demo_profile_parity: "1" },
    });
    await button(main, trigger).first().tap();
    const sheet = dialog(page);
    if (name === "time_sort") {
      await sheet.getByRole("combobox", { name: "Nach Zeit sortieren" }).tap();
      await page.getByRole("option", { name: "Älteste zuerst" }).tap();
    } else if (name === "limit") {
      await sheet
        .getByRole("spinbutton", { name: "Maximal zu ladende Ereignisse" })
        .fill(input);
    } else {
      await sheet.locator("input[name=" + name + "]").fill(input);
    }
    const submit = button(sheet, apply);
    await expect(submit).toBeInViewport({ ratio: 0.99 });
    await submit.tap();
    await expect(sheet).toBeHidden();
    await expect
      .poll(() => new URL(page.url()).searchParams.get(query))
      .toBe(input);
    await expectNoHorizontalPageOverflow(page);
  });
}

test("appearance preview keeps both themes and apply in reach", async ({
  page,
}) => {
  await openDemoPage(page, "/views/live");
  await button(page, "Mehr").tap();
  await page.locator("[data-testid=user-options-menu]:visible").first().tap();
  await page.getByRole("menuitem", { name: "Darstellung & Farben" }).tap();
  const sheet = dialog(page);
  for (const name of ["Vanguard", "Aurora"]) {
    await expect(button(sheet, name)).toBeInViewport();
  }
  await button(sheet, "Vanguard").tap();
  await expect(button(sheet, "Vanguard")).toHaveAttribute(
    "aria-pressed",
    "true"
  );
  await expect(button(sheet, "Änderungen übernehmen")).toBeInViewport({
    ratio: 0.99,
  });
  await button(sheet, "Abbrechen").tap();
  await expect(sheet).toBeHidden();
});

test("legacy profiles keep soldier, account and linked identities in reach", async ({
  page,
}) => {
  const main = await openDemoPage(page, "/records/players/76561198000000001");
  for (const name of ["Soldat", "Konto", "Aktenübersicht"]) {
    const entry = button(main, name);
    await expect(entry).toHaveAttribute("aria-expanded", "false");
    await entry.tap();
    await expect(entry).toHaveAttribute("aria-expanded", "true");
    await expectNoHorizontalPageOverflow(page);
    await entry.tap();
  }
});

test("weighting labels stay above the field and clear of helper text", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 710 });
  const main = await openDemoPage(page, "/settings/others/end-match-stats");
  await button(main, /^Angezeigte Statistiken/).tap();
  const field = dialog(page).getByLabel("Verteidigungsfaktor", { exact: true });
  await field.scrollIntoViewIfNeeded();
  const gap = await field.evaluate(
    (input) =>
      input.getBoundingClientRect().top -
      input.labels[0].getBoundingClientRect().bottom
  );
  expect(gap).toBeGreaterThanOrEqual(0);
  await expectNoHorizontalPageOverflow(page);
});

test("message placeholders can be inserted with a thumb on narrow phones", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 710 });
  const main = await openDemoPage(page, "/settings/others/seed-vip");
  await section(page, main, /^Spielernachrichten/);
  const field = main.getByRole("textbox", { name: "Seeding läuft" });
  const original = await field.inputValue();
  const chip = button(main, "player_count").first();
  const box = await chip.boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(44);
  await chip.tap();
  await expect(field).toHaveValue(original.trimEnd() + " {player_count}");
  await expectNoHorizontalPageOverflow(page);
});

test("autobalancer archive opens a round without horizontal scrolling", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 710 });
  const main = await openDemoPage(page, "/views/autobalancer");
  await section(page, main, /^Historie/);
  await button(main, /Vergangene Runden durchsuchen/).tap();
  const rounds = main.getByRole("list", {
    name: "Vergangene Runden durchsuchen",
  });
  await expect(rounds.getByRole("button")).toHaveCount(3);
  await expect(main.getByRole("table")).toHaveCount(0);
  await rounds.getByRole("button").last().tap();
  await expect(rounds.getByRole("button").last()).toHaveAttribute(
    "aria-current",
    "true"
  );
  await expectNoHorizontalPageOverflow(page);
});

test("role-specific level requirements can be added and removed", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 710 });
  const main = await openDemoPage(page, "/settings/automods/level");
  await section(page, main, /^Levelgrenzen/);
  const role = button(main, /^Rolle auswählen/);
  await role.tap();
  const choice = dialog(page).locator("button.MuiListItemButton-root").first();
  const name = (await choice.innerText()).trim();
  await choice.tap();
  await button(main, "Hinzufügen").first().tap();
  const remove = button(main, name + " entfernen");
  await expect(remove).toBeVisible();
  await expectNoHorizontalPageOverflow(page);
  await remove.tap();
  await expect(remove).toHaveCount(0);
});
