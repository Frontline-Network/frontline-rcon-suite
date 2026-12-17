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

  for (const [path, nameColumn] of [
    ["/views/live", "Name"],
    ["/records/vips", "Spieler"],
    ["/stats/games/fln-demo-1", "Name"],
  ]) {
    test(
      "sort a player list and reverse the actual rows " + path,
      async ({ page }) => {
        const main = await openDemoPage(page, path);
        const game = path.startsWith("/stats/");
        const panel = game
          ? main.getByRole("region", { name: "Spieleranalyse" })
          : main;
        if (game) await button(panel, "Filter").tap();
        if (path === "/views/live")
          await button(main, "Filter und Live-Ansicht").tap();
        const picker = button(panel, /^Sortierung ·/);
        await picker.tap();
        const sheet = page.getByRole("dialog", { name: "Sortierung" });
        await button(sheet, nameColumn).tap();
        const players = panel
          .getByText(/^FLN_\w+$/, { exact: true })
          .filter({ visible: true });
        const names = async () =>
          (await players.allTextContents()).map((name) => name.trim());
        await expect(players.first()).toBeVisible();
        // The picker closes before the table has necessarily rendered its new order.
        const list = (await names()).sort();
        expect(list.length).toBeGreaterThan(1);
        await expect.poll(names).toEqual(list);
        await button(panel, /^Sortierreihenfolge umkehren · Aufsteigend/).tap();
        await expect.poll(names).toEqual([...list].reverse());
        await expectNoHorizontalPageOverflow(page);
        await picker.tap();
        await button(sheet, "Ohne Sortierung").tap();
        await expect(button(panel, /^Sortierreihenfolge umkehren/)).toHaveCount(
          0
        );
      }
    );
  }

  test("select players from the round archive and clear the selection", async ({
    page,
  }) => {
    const main = await openDemoPage(page, "/stats/games/fln-demo-1");
    const panel = main.getByRole("region", { name: "Spieleranalyse" });
    await button(panel, "Auswählen").tap();
    const row = panel.getByRole("checkbox", { name: "FLN_Raven auswählen" });
    await row.tap();
    await expect(button(panel, "Spieleraktionen · 1 ausgewählt")).toBeVisible();
    await panel.getByRole("checkbox", { name: "Alle Spieler auswählen" }).tap();
    await expect(button(panel, "Spieleraktionen · 6 ausgewählt")).toBeVisible();
    await expectNoHorizontalPageOverflow(page);
    await button(panel, "Fertig").tap();
    await expect(row).toBeHidden();
    await expect(button(panel, /ausgewählt/)).toHaveCount(0);
    await button(panel, "Tabelle").tap();
    await expect(panel.getByRole("table").first()).toBeVisible();
    await expectNoHorizontalPageOverflow(page);
    await button(panel, "Listenansicht").tap();
    await button(panel, "Auswählen").tap();
    await expect(row).not.toBeChecked();
  });

  for (const [path, label] of [
    ["/records/vips", "Sichtbare VIP-Einträge auswählen"],
    ["/stats/live-sessions", "Alle auswählen"],
  ]) {
    test("toggle all rows on the current page " + path, async ({ page }) => {
      const main = await openDemoPage(page, path);
      const all = main.getByRole("checkbox", { name: label, exact: true });
      const player = main.getByRole("checkbox", { name: /FLN_Raven/ });
      await expect(all).toBeHidden();
      await button(main, "Auswählen").tap();
      await all.tap();
      await expect(player).toBeChecked();
      await expectNoHorizontalPageOverflow(page);
      await all.tap();
      await expect(player).not.toBeChecked();
    });
  }

  test("turning off a live shortcut preserves the name search", async ({
    page,
  }) => {
    const main = await openDemoPage(page, "/views/live");
    await button(main, "Filter und Live-Ansicht").tap();
    const search = main.getByPlaceholder("Spieler suchen", { exact: true });
    await search.fill("Raven");
    await expect(button(main, "Details zu FLN_Wolf öffnen")).toBeHidden();
    const lobby = button(main, /^Lobby \d+/);
    await lobby.tap();
    await expect(lobby).toHaveAttribute("aria-pressed", "true");
    await lobby.tap();
    await expect(search).toHaveValue("Raven");
    await expect(button(main, "Details zu FLN_Raven öffnen")).toBeVisible();
    await expect(button(main, "Details zu FLN_Wolf öffnen")).toBeHidden();
  });

  test("phone pagination switches page size and navigates to the final partial page", async ({
    page,
  }) => {
    const main = await openDemoPage(
      page,
      "/records/players/76561198000000001/logs",
      {
        query: { demo_profile_parity: 1, demo_player_evidence: 1 },
      }
    );
    const logs = main.getByRole("article");
    await expect(logs).toHaveCount(65);
    await button(main, /^Einträge pro Seite ·/).tap();
    await button(page.getByRole("dialog"), "50 anzeigen").tap();
    await expect(logs).toHaveCount(50);
    await button(main, "Nächste Seite").tap();
    await expect(logs).toHaveCount(15);
    await expect(button(main, "Nächste Seite")).toBeDisabled();
    await expectNoHorizontalPageOverflow(page);
    await button(main, "Erste Seite").tap();
    await expect(logs).toHaveCount(50);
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
    await main.getByRole("link", { name: /Apps & Geräte/ }).tap();
    await expect(page).toHaveURL(/\/apps$/);
    const back = page.getByRole("link", { name: "Zurück", exact: true });
    await main.getByRole("link", { name: /Meine Geräte/ }).tap();
    await expect(
      main.getByText("Keine Frontline-Geräte gekoppelt.")
    ).toBeVisible();
    await expect(button(main, "QR-Code erstellen")).toBeHidden();
    await back.tap();
    await main.getByRole("link", { name: /Windows-App verbinden/ }).tap();
    await expect(main.getByPlaceholder("FLN-7KQ9-PM2X")).toBeVisible();
    await back.tap();
    await main.getByRole("link", { name: /Mit QR-Code koppeln/ }).tap();
    await expect(page).toHaveURL(/apps#frontline-pairing/);
    await expect(button(main, "QR-Code erstellen")).toBeInViewport();
    await expectNoHorizontalPageOverflow(page);
  });

  test("QR, code comparison and long device names fit without side scrolling", async ({
    page,
  }) => {
    await openDemoPage(page, "/apps#frontline-pairing");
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
