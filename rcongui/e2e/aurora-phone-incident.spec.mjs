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
const report = (page) =>
  page.getByRole("dialog", { name: /Meldung bearbeiten/ });

async function openReport(page) {
  const main = await openDemoPage(page, "/incidents");
  await button(main, /FLN_Hawkeye/).tap();
  const sheet = report(page);
  await expect(sheet).toBeVisible();
  return sheet;
}

async function expectFits(page, sheet) {
  await expectNoHorizontalPageOverflow(page);
  await expect
    .poll(() =>
      sheet.evaluate((el) =>
        [el, ...el.querySelectorAll("button")].every(
          (node) => node.scrollWidth <= node.clientWidth + 1
        )
      )
    )
    .toBe(true);
  await expect
    .poll(() =>
      sheet.evaluate(
        (el) => el.getBoundingClientRect().bottom <= innerHeight + 1
      )
    )
    .toBe(true);
}

test("review original chat, claim a report, complete it and return to the queue", async ({
  page,
}) => {
  const sheet = await openReport(page);
  await expect(sheet.getByText("FLN_Raven")).toBeVisible();
  await expect(sheet.getByText(/Absichtlicher Teamkill/)).toBeVisible();
  const original = sheet.getByText("!admin hawkeye absichtlicher tk");
  const history = button(sheet, "Original & Zeitangaben");
  await expect(original).toBeHidden();
  await expect(history).toHaveAttribute("aria-expanded", "false");
  await history.tap();
  await expect(original).toBeVisible();
  await expect(sheet.getByText("Eingang")).toBeVisible();
  await button(sheet, "Übernehmen").tap();
  await expect(sheet.getByText("Frontline Admin")).toBeVisible();
  await expect(original).toBeVisible();
  await button(sheet, "Ablehnen").tap();
  await button(page, "Abbrechen").tap();
  await expect(sheet.getByRole("status")).toHaveText("Übernommen");
  await button(sheet, "Abschließen").tap();
  const closed = page.getByRole("dialog", { name: /Meldungsdetails/ });
  await expect(closed.getByRole("status")).toHaveText("Erledigt");
  await expect(
    button(closed, /Übernehmen|Abschließen|Ablehnen|Weitere Aktionen/)
  ).toHaveCount(0);
  await button(closed, "Schließen").tap();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(button(page, /^Neu 0/)).toBeVisible();
});

test("dismissing a new report requires explicit confirmation and supports cancel", async ({
  page,
}) => {
  const sheet = await openReport(page);
  for (const action of ["Abbrechen", "Ablehnung bestätigen"]) {
    await expect(sheet.getByRole("status")).toHaveText("Neu");
    await button(sheet, "Weitere Aktionen").tap();
    await button(page, "Ablehnen").tap();
    const dialog = page.getByRole("dialog", {
      name: "Meldung wirklich ablehnen?",
    });
    await expect(dialog.getByText(/im Verlauf protokolliert/)).toBeVisible();
    await expect(button(dialog, "Abbrechen")).toBeFocused();
    await button(dialog, action).tap();
  }
  await expect(page.getByRole("dialog").getByRole("status")).toHaveText(
    "Abgelehnt"
  );
  await expect(button(page.getByRole("dialog"), "Übernehmen")).toHaveCount(0);
});

test("direct resolution stays available on a new report", async ({ page }) => {
  const sheet = await openReport(page);
  await button(sheet, "Weitere Aktionen").tap();
  await button(page, "Abschließen").tap();
  await expect(page.getByRole("dialog").getByRole("status")).toHaveText(
    "Erledigt"
  );
});

async function openGeneral(page, fields = {}) {
  await openDemoPage(page, "/views/live");
  await page.evaluate((fields) => {
    const original = window.fetch.bind(window);
    window.fetch = async (input, options) => {
      const url = new URL(input.url || input, location.href);
      if (url.pathname === "/api/mobile/v1/incidents") {
        const created_at = new Date(Date.now() - 3 * 60000).toISOString();
        const item = {
          id: "test-1",
          status: "new",
          source: "chat",
          reporter_name: "FLN_Raven",
          server_number: 3,
          reason: "Absichtlicher Teamkill am Westtor",
          raw_message: "!admin Absichtlicher Teamkill am Westtor",
          revision: 1,
          created_at,
          updated_at: created_at,
          ...fields,
        };
        return new Response(JSON.stringify({ result: [item], failed: false }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return original(input, options);
    };
  }, fields);
  await button(page, "Meldungen").tap();
  await button(page, /Allgemeine Meldung/).tap();
  return report(page);
}

test("long reports keep the footer accessible on narrow screens and after rotation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 710 });
  const text = "LangerTextOhneLeerzeichen".repeat(12);
  const sheet = await openGeneral(page, {
    reason: text,
    raw_message: "!admin " + text,
    reporter_name: "R".repeat(65),
  });
  await expect(sheet.getByText(text, { exact: false }).first()).toBeVisible();
  await expectFits(page, sheet);
  const claim = button(sheet, "Übernehmen");
  await expect(claim).toBeInViewport({ ratio: 1 });
  await button(sheet, "Original & Zeitangaben").tap();
  await expect(sheet.getByText("!admin " + text)).toBeVisible();
  await page.setViewportSize({ width: 710, height: 320 });
  await sheet.getByText("Zuletzt geändert").scrollIntoViewIfNeeded();
  await expect(sheet.getByText("Zuletzt geändert")).toBeInViewport();
  await expect(claim).toBeInViewport({ ratio: 1 });
  await expectFits(page, sheet);
});

test("a general report with no separate reason shows its chat text once", async ({
  page,
}) => {
  const sheet = await openGeneral(page, { reason: null, reporter_name: null });
  await expect(sheet.getByText("Unbekannter Melder")).toBeVisible();
  await button(sheet, "Zeitangaben").tap();
  await expect(sheet.getByText(/!admin /)).toHaveCount(1);
  await expect(sheet.getByText("Eingang")).toBeVisible();
  await expectFits(page, sheet);
});

for (const [language, title, claim, more, dismiss, cancel] of [
  [
    "fr",
    /Traiter le signalement/,
    "Prendre en charge",
    "Autres actions",
    "Rejeter",
    "Annuler",
  ],
  ["en", /Process report/, "Claim", "More actions", "Dismiss", "Cancel"],
]) {
  test(
    "localized report deep links at 320px · " + language,
    async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 710 });
      await openDemoPage(page, "/incidents", {
        language,
        query: { incident: "demo-report-1" },
      });
      const sheet = page.getByRole("dialog", { name: title });
      await expect(button(sheet, claim)).toBeVisible();
      await expectFits(page, sheet);
      await button(sheet, more).tap();
      await button(page, dismiss).tap();
      await button(page, cancel).tap();
      await expect(button(sheet, claim)).toBeVisible();
    }
  );
}

test("desktop keeps the in-page review panel", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 940 });
  const main = await openDemoPage(page, "/incidents");
  const panel = main.getByRole("complementary", { name: "Meldungsdetails" });
  await expect(
    panel.getByText("!admin hawkeye absichtlicher tk")
  ).toBeVisible();
  for (const action of ["Übernehmen", "Ablehnen", "Abschließen"])
    await expect(button(panel, action)).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("closing while a claim is pending cannot reopen the report", async ({
  page,
}) => {
  const sheet = await openReport(page);
  await page.evaluate(() => {
    const original = window.fetch.bind(window);
    window.fetch = async (input, options) => {
      if (
        new URL(input.url || input, location.href).pathname.endsWith(
          "/incidents/demo-report-1"
        )
      ) {
        await new Promise((resolve) => {
          window.releaseClaim = resolve;
        });
      }
      return original(input, options);
    };
  });
  await button(sheet, "Übernehmen").tap();
  await page.waitForFunction(() => typeof window.releaseClaim === "function");
  await expect(button(sheet, "Übernehmen")).toBeDisabled();
  await button(sheet, "Schließen").tap();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.evaluate(() => window.releaseClaim());
  await expect(button(page, /^Neu 0/)).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("status totals stay next to their labels on a 320px German phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 710 });
  const main = await openDemoPage(page, "/incidents");
  const claimed = button(main, "Übernommen 1");
  await expect(claimed).toBeVisible();
  const lines = await claimed.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return new Set(
      [...range.getClientRects()]
        .filter((rect) => rect.width > 0)
        .map((rect) => Math.round(rect.top))
    ).size;
  });
  expect(lines).toBe(1);
  await claimed.tap();
  await button(main, /Able.*Frontline Admin/).tap();
  await expect(report(page).getByRole("status")).toHaveText("Übernommen");
});
