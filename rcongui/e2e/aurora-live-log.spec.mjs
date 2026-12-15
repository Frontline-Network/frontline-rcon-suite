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
const fixture = {
  demo_log_stacks: 1,
  demo_game: "hll_vietnam",
  demo_map: "wdevg_warfare_day",
};
const panel = (page) => page.getByTestId("live-logs-panel");
const stream = (page) => page.getByTestId("live-event-stream");
async function openLog(page, query = fixture, language = "de") {
  await openDemoPage(page, "/views/live", { query, language });
  await button(
    page,
    {
      de: "Filter und Live-Ansicht",
      en: "Filters and live view",
      fr: "Filtres et vue en direct",
    }[language]
  ).tap();
  await page.locator("#mobile-live-tools").getByRole("tab").last().tap();
  await expect(stream(page).getByRole("listitem").first()).toBeVisible();
  await expect(page.locator("#mobile-live-tools")).toBeHidden();
}
async function openMenu(page) {
  await button(panel(page), "Ereignisse filtern").tap();
  const menu = page.getByRole("dialog", { name: "Ereignisse filtern" });
  await expect(menu).toBeVisible();
  return menu;
}
async function openAdvanced(page) {
  await button(await openMenu(page), /^Erweiterte Filter/).tap();
  const dialog = page.getByRole("dialog", { name: "Erweiterte Filter" });
  await expect(dialog).toBeVisible();
  return dialog;
}

for (const width of [320, 390]) {
  test(`mobile log at ${width}px brings the feed forward and keeps search, pause and player navigation accessible`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 780 });
    await openLog(page);
    const log = panel(page);
    await expect(page.getByText("Live-Protokoll", { exact: true })).toHaveCount(
      1
    );
    const first = stream(page).getByRole("listitem").first();
    const title = page.getByRole("heading", {
      name: "Live-Protokoll",
      exact: true,
    });
    await expect(first).toBeInViewport();
    const heading = await title.boundingBox();
    expect(
      (await first.boundingBox()).y - heading.y - heading.height
    ).toBeLessThan(150);
    const stack = page.getByTestId("live-log-stack");
    await button(stack, /Einträge anzeigen/).tap();
    await expect(page.getByTestId("live-log-stack-details")).toBeVisible();
    await expectNoHorizontalPageOverflow(page);
    await button(log, "Pausieren").tap();
    await expect(button(log, "Live fortsetzen")).toBeVisible();
    await button(log, "Chat").tap();
    await expect(stream(page).getByRole("listitem")).toHaveCount(1);
    await expect(stream(page)).toContainText("Hallo Squad!");
    await expect(button(stream(page), /Demo-Spieler 7/)).toHaveCount(1);
    await expect(
      button(stream(page), "Originalmeldung kopieren")
    ).toBeVisible();
    await button(log, /Protokoll durchsuchen/).tap();
    const input = log.getByRole("textbox");
    await expect(input).toBeFocused();
    await input.fill("no-such-event");
    await expect(stream(page)).toContainText("Keine Ergebnisse");
    await button(log, "Zurücksetzen").tap();
    await expect(stream(page)).toContainText("Hallo Squad!");
    await button(log, "Schließen").tap();
    await button(log, "Live fortsetzen").tap();
    await expect(button(log, "Pausieren")).toBeVisible();
    await button(await openMenu(page), "Teamkills").tap();
    await expect(button(log, "Teamkills")).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    await button(log, "Alle").tap();
    await expect(stack).toBeVisible();
    await expectNoHorizontalPageOverflow(page);
    await button(log, "Live-Spieler").tap();
    await expect(page.getByTestId("live-players-panel")).toBeVisible();
  });
}

test("multi-select stays above the phone dialog and discards cancelled filter changes", async ({
  page,
}) => {
  await openLog(page);
  let filters = await openAdvanced(page);
  await button(filters, /^Aktionen filtern/).tap();
  const picker = page.getByRole("dialog", { name: "Aktionen filtern" });
  await picker.getByRole("textbox").fill("chat");
  await button(picker, "CHAT").tap();
  await button(picker, "CHAT[Team]").tap();
  await button(picker, "Fertig · 2").tap();
  await expect(button(filters, /^Aktionen filtern/)).toContainText(
    "CHAT[Team]"
  );
  await filters.getByRole("tab", { name: "Datenabruf" }).tap();
  const limit = filters.getByRole("spinbutton");
  await limit.fill("2");
  await expect(button(filters, "Übernehmen")).toBeDisabled();
  await limit.fill("250");
  await button(filters, "Übernehmen").tap();
  await expect(stream(page).getByRole("listitem")).toHaveCount(1);
  filters = await openAdvanced(page);
  await button(filters, "Ansichtsfilter zurücksetzen").tap();
  await button(filters, "Abbrechen").tap();
  await expect(stream(page)).toContainText("Hallo Squad!");
  await expect(stream(page).getByRole("listitem")).toHaveCount(1);
  filters = await openAdvanced(page);
  await button(filters, "Ansichtsfilter zurücksetzen").tap();
  await button(filters, "Übernehmen").tap();
  await expect(page.getByTestId("live-log-stack")).toBeVisible();
});

test("phone display settings preview changes without committing a cancelled draft", async ({
  page,
}) => {
  await openLog(page);
  const open = async () => {
    await button(await openMenu(page), "Anzeige anpassen").tap();
    const dialog = page.getByRole("dialog", { name: "Live-Ansicht anpassen" });
    await expect(
      dialog.getByRole("tab", { name: "Protokoll" })
    ).toHaveAttribute("aria-selected", "true");
    return dialog;
  };
  let dialog = await open();
  await button(dialog, "Groß").tap();
  await button(dialog, "Großzügig").tap();
  await expect(button(dialog, "Groß")).toHaveAttribute("aria-pressed", "true");
  await button(dialog, "Abbrechen").tap();
  dialog = await open();
  await expect(button(dialog, "Groß")).toHaveAttribute("aria-pressed", "false");
  await button(dialog, "Groß").tap();
  await button(dialog, "Speichern").tap();
  await expect(dialog).toBeHidden();
  await expect
    .poll(() =>
      stream(page).evaluate(
        (node) =>
          node.style.getPropertyValue("--log-font-size") ||
          getComputedStyle(node).getPropertyValue("--log-font-size").trim()
      )
    )
    .toBe("1.15rem");
});

for (const lang of ["en", "fr"]) {
  test(`phone feed in ${lang} remains within 320px`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 710 });
    await openLog(page, { demo_log_stacks: 1 }, lang);
    await expectNoHorizontalPageOverflow(page);
    await panel(page).locator('button[aria-haspopup="dialog"]').first().tap();
    const sheet = page.getByRole("dialog");
    await expect(sheet).toBeVisible();
    await expect(sheet).not.toContainText("views.live.");
    await expectNoHorizontalPageOverflow(page);
  });
}

test("enabling a filter with no selected types still shows all events", async ({
  page,
}) => {
  await openLog(page);
  const filters = await openAdvanced(page);
  await filters.getByRole("checkbox", { name: "Ereignisfilter aktiv" }).check();
  await button(filters, "Übernehmen").tap();
  await expect(button(panel(page), "Alle")).toHaveAttribute(
    "aria-pressed",
    "true"
  );
  await expect(page.getByTestId("live-log-stack")).toBeVisible();
});
