import { test, expect } from "@playwright/test";
import { openDemoPage, expectNoHorizontalPageOverflow } from "./helpers.mjs";

const button = (parent, name) =>
  parent.getByRole("button", { name, exact: typeof name === "string" });
const oldBrand = /\bCRCON\b/i;

test.describe("RCON on touch screens", () => {
  test.use({
    storageState: { cookies: [], origins: [] },
    hasTouch: true,
    isMobile: true,
    viewport: { width: 320, height: 670 },
  });

  test("incident history filters include completed and dismissed cases", async ({
    page,
  }) => {
    const main = await openDemoPage(page, "/incidents");
    await button(main, /^Alle \d+/).tap();
    const picker = button(main, /^Meldungen filtern ·/);
    for (const label of ["Erledigt", "Abgelehnt", "Alle"]) {
      await picker.tap();
      await button(page.getByRole("dialog"), new RegExp("^" + label)).tap();
      await expect(picker).toHaveAccessibleName(new RegExp(label + " \\d+"));
    }
    await button(main, /^Neu \d+/).tap();
    await expect(picker).toBeHidden();
    await expectNoHorizontalPageOverflow(page);
  });

  test("live map switches between live, replay and saved rounds by touch", async ({
    page,
  }) => {
    const main = await openDemoPage(page, "/views/live-map");
    const modes = main.getByRole("group", { name: "Live-Karte", exact: true });
    for (const name of ["Rückblick", "Gesicherte Runden", "Live"]) {
      const mode = button(modes, name);
      await mode.tap();
      await expect(mode).toHaveAttribute("aria-pressed", "true");
      await expect(main.locator('input[type="datetime-local"]')).toHaveCount(
        name === "Live" ? 0 : 1
      );
      await expectNoHorizontalPageOverflow(page);
    }
  });

  test("server overview opens tasks, team strength, replay and events", async ({
    page,
  }) => {
    const main = await openDemoPage(page, "/");
    const summary = main.getByTestId("operations-overview");
    await button(summary, /Schichtlage/).tap();
    const sheet = page.getByRole("dialog", { name: "Schichtlage" });
    await expect(
      sheet.getByRole("heading", { name: "Offene Aufgaben" })
    ).toBeVisible();
    await expect(sheet.getByText("Live-Teamstatus")).toBeVisible();
    await expect(sheet.getByText(/Stärke-Index/).first()).toBeVisible();
    await expect(
      sheet.locator('a[href^="/views/live-map?round="]')
    ).toBeVisible();
    await expect(sheet.getByText("Letzte Ereignisse")).toBeVisible();
    await expect(
      sheet.getByRole("link", { name: "Alle Ereignisse anzeigen" })
    ).toHaveAttribute("href", "/records/game-logs");
    await expect(
      sheet.getByRole("link", { name: "Live-Ansicht öffnen" })
    ).toHaveAttribute("href", "/views/live");
    await expectNoHorizontalPageOverflow(page);
    await button(sheet, "Schließen").tap();
    await main.getByRole("link", { name: "Schnellzugriff" }).tap();
    for (const to of [
      "/views/team",
      "/settings/maps/change",
      "/views/autobalancer",
      "/settings/autosettings",
      "/settings/services",
      "/settings/general",
    ]) {
      await expect(main.locator('a[href="' + to + '"]')).toHaveCount(1);
    }
  });

  test("utilities show the selected task before a command and link to device sections", async ({
    page,
  }) => {
    const main = await openDemoPage(page, "/settings/crcon");
    await expect(main).not.toContainText(oldBrand);
    await button(main, /Cache-Verwaltung/).tap();
    const sheet = page.getByRole("dialog");
    await expect(button(sheet, "Cache leeren")).toBeVisible();
    await button(sheet, "Schließen").tap();
    await button(main, /Spielserververbindung/).tap();
    await expect(button(sheet, "Neu verbinden")).toBeVisible();
    await button(sheet, "Schließen").tap();
    await main.getByRole("link", { name: /Geräte koppeln/ }).tap();
    await expect(page).toHaveURL(/apps#frontline-pairing/);
    const pairing = main.locator("#frontline-pairing");
    await expect(button(pairing, "QR-Code erstellen")).toBeInViewport();
    await button(pairing, /Geräte koppeln/).tap();
    await button(sheet, "Meine Geräte").tap();
    await expect(
      pairing.getByText("Keine Frontline-Geräte gekoppelt.")
    ).toBeVisible();
    await expect(button(pairing, "QR-Code erstellen")).toBeHidden();
    await button(pairing, /Meine Geräte/).tap();
    await button(sheet, "Frontline für Windows verbinden").tap();
    await expect(pairing.getByPlaceholder("FLN-7KQ9-PM2X")).toBeVisible();
    await main.getByRole("link", { name: "Gerät koppeln", exact: true }).tap();
    await expect(button(pairing, "QR-Code erstellen")).toBeInViewport();
    await expectNoHorizontalPageOverflow(page);
  });

  test("QR, code comparison and long device names fit without side scrolling", async ({
    page,
  }) => {
    await openDemoPage(page, "/apps");
    // Intercept only the in-memory demo. No real accounts, tokens or access grants.
    await page.evaluate(() => {
      const json = (data) =>
        new Response(JSON.stringify(data), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      const previous = window.fetch.bind(window);
      window.fetch = async (input, opts) => {
        const url = new URL(
          input instanceof Request ? input.url : input,
          location.href
        );
        if (url.pathname.endsWith("/mobile/v1/pairings")) {
          return json({
            failed: false,
            result: { id: "local", state: "pending", qr_payload: "local test" },
          });
        }
        if (url.pathname.endsWith("/mobile/v1/pairings/local")) {
          return json({
            failed: false,
            result: {
              id: "local",
              state: "scanned",
              verification_code: "123456",
              device_name: "Test".repeat(16),
              platform: "Demo",
            },
          });
        }
        return previous(input, opts);
      };
    });
    const panel = page.locator("#frontline-pairing");
    await panel.locator("input[type=password]:visible").fill("demo");
    await button(panel, "QR-Code erstellen").tap();
    await expect(
      panel.locator("svg[viewBox]:not(.MuiSvgIcon-root)")
    ).toBeVisible();
    await expectNoHorizontalPageOverflow(page);
    await expect(panel.getByText("123456")).toBeVisible();
    await expect(button(panel, /Codes stimmen/)).toBeVisible();
    await expectNoHorizontalPageOverflow(page);
  });

  for (const path of [
    "/account/password",
    "/forgot-password",
    "/reset-password/demo",
  ]) {
    test(
      "account forms keep their mobile layout and local validation " + path,
      async ({ page }) => {
        const requests = [];
        await page.route("**/accounts/**", (route) => {
          requests.push(route.request().method());
          return route.fulfill({
            json: {
              available: true,
              can_change_password: true,
              csrf_token: "demo",
              username: "FLN_Test",
              requirements: ["Demo-Regel"],
            },
          });
        });
        const main = await openDemoPage(page, path);
        const form = main.getByRole("form");
        await expect(form.locator("input:visible").first()).toBeEnabled();
        await expect(main).not.toContainText(oldBrand);
        if (path === "/forgot-password") {
          await expect(form.getByRole("textbox")).toHaveAttribute(
            "autocomplete",
            "email"
          );
          await expect(form.getByRole("link")).toHaveAttribute(
            "href",
            "/login"
          );
        } else {
          await button(form, "Passwortregeln").tap();
          await expect(form.getByText("Demo-Regel")).toBeVisible();
          const fields = form.locator("input[type=password]");
          await expect(fields).toHaveCount(
            path === "/account/password" ? 3 : 2
          );
          for (const [index, field] of (await fields.all()).entries())
            await field.fill("test" + index);
          await button(form, "Passwort speichern").tap();
          await expect(form.locator('[aria-invalid="true"]')).toHaveCount(1);
        }
        expect(requests.every((m) => m === "GET")).toBe(true);
        await expectNoHorizontalPageOverflow(page);
      }
    );
  }

  test("Aurora has RCON branding in mobile navigation, settings and account menu", async ({
    page,
  }) => {
    const main = await openDemoPage(page, "/settings/others/crcon");
    await expect(
      main.getByRole("heading", { name: "RCON-Einstellungen" })
    ).toBeVisible();
    await button(page, "Mehr").tap();
    const nav = page.getByTestId("wardogs-navigation-panel");
    await expect(nav.getByText("RCON", { exact: true })).toBeVisible();
    await expect(nav).not.toContainText(oldBrand);
    await nav.getByTestId("user-options-menu").tap();
    const menu = page.getByRole("menu");
    await expect(
      menu.getByRole("menuitem", { name: "Passwort ändern" })
    ).toBeVisible();
    await expect
      .poll(async () => (await menu.boundingBox())?.width)
      .toBeGreaterThanOrEqual(265);
    await menu.getByRole("menuitem", { name: "Passwort ändern" }).tap();
    await expect(page).toHaveURL(/account\/password/);
  });
});

test("the installable app and initial browser title identify Frontline RCON", async ({
  request,
}) => {
  const response = await request.get("/manifest.json");
  expect(response.ok()).toBeTruthy();
  expect(await response.json()).toMatchObject({
    name: "Frontline Network · RCON",
  });
  const html = await (await request.get("/")).text();
  expect(html).toContain("<title>Frontline Network · RCON</title>");
});

for (const language of ["de", "en", "fr"]) {
  for (const preset of ["wardogs", "frontline-gold"]) {
    test.describe(`${preset} in ${language}`, () => {
      if (preset === "wardogs") {
        test.use({ storageState: { cookies: [], origins: [] } });
      }
      test("settings show RCON on desktop and phone", async ({ page }) => {
        const main = await openDemoPage(page, "/settings/others/crcon", {
          language,
        });
        await expect(page.locator("html")).toHaveAttribute(
          "data-theme-preset",
          preset
        );
        for (const width of [1440, 390]) {
          await page.setViewportSize({ width, height: 844 });
          await expect(main).toContainText(/\bRCON\b/, { useInnerText: true });
          await expect(page.locator("body")).not.toContainText(oldBrand, {
            useInnerText: true,
          });
          await expect(page).not.toHaveTitle(oldBrand);
        }
      });
    });
  }
}
