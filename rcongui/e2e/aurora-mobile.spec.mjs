import { test, expect } from "@playwright/test";
import {
  openDemoPage,
  expectNoHorizontalPageOverflow,
  VIEWPORTS,
} from "./helpers.mjs";

test.use({ storageState: { cookies: [], origins: [] } });
const button = (page, name) => page.getByRole("button", { name, exact: true });
const player = (page) => button(page, "Details zu FLN_Bravo öffnen");
const vietnam = { demo_game: "hll_vietnam", demo_map: "wdevg_warfare_day" };

async function open(page, query = {}) {
  await openDemoPage(page, "/views/live", { query });
  await expect(page.locator("html")).toHaveAttribute(
    "data-theme-preset",
    "wardogs"
  );
  await expect(page.locator("html")).toHaveAttribute(
    "data-wardogs-style",
    "amber"
  );
  // Observe only the local Mirage transport. A second dispatch, a submit
  // from the search input or a template tap must all fail this test.
  await page.evaluate(() => {
    const original = window.fetch.bind(window);
    window.testPlayerCommands = [];
    window.fetch = async (input, options) => {
      const req = new Request(
        input instanceof Request ? input : new URL(input, location.href),
        options
      );
      const cmd = new URL(req.url).pathname.split("/").pop();
      if (["message_player", "kick", "add_blacklist_record"].includes(cmd)) {
        const payload = await req.json();
        window.testPlayerCommands.push({ cmd, payload });
        return Response.json({
          result: true,
          failed: false,
          arguments: payload,
        });
      }
      return original(input, options);
    };
  });
}
const commands = (page) => page.evaluate(() => window.testPlayerCommands);

test("standalone launch and touch icons are available from the app origin", async ({
  page,
  request,
}) => {
  await openDemoPage(page, "/views/live");
  await expect(page.locator("meta[name=viewport]")).toHaveAttribute(
    "content",
    /viewport-fit=cover/
  );
  const manifestUrl = await page
    .locator("link[rel=manifest]")
    .getAttribute("href");
  const manifest = await (await request.get(manifestUrl)).json();
  expect(manifest).toMatchObject({
    display: "standalone",
    start_url: "/views/live",
    scope: "/",
  });
  const apple = await page
    .locator('link[rel="apple-touch-icon"]')
    .getAttribute("href");
  for (const size of [180, 192, 512]) {
    const src =
      size === 180
        ? apple
        : manifest.icons.find((icon) => icon.sizes === `${size}x${size}`)?.src;
    expect(src).toBeTruthy();
    const response = await request.get(src);
    expect(response.headers()["content-type"]).toContain("image/png");
    const png = await response.body();
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([size, size]);
  }
});

test("new desktop account starts in Aurora and retains the standard template select", async ({
  page,
}) => {
  await page.setViewportSize(VIEWPORTS.desktop);
  await open(page);
  await page.getByTestId("live-player-row-actions-trigger").first().click();
  await page.getByRole("menuitem", { name: "Nachricht senden" }).click();
  await page
    .getByRole("combobox", { name: "Gespeicherte Nachrichten" })
    .click();
  await page.getByRole("option", { name: "Regelhinweis" }).click();
  await expect(
    page.getByRole("textbox", { name: "Nachricht", exact: true })
  ).toHaveValue("Bitte beachte die Serverregeln.");
  expect(await commands(page)).toEqual([]);
});

test.describe("touch", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: VIEWPORTS.mobile });
  for (const [action, width, height, cmd] of [
    ["Nachricht schreiben", 390, 844, "message_player"],
    ["Kicken", 320, 640, "kick"],
    ["Bannen", 844, 390, "add_blacklist_record"],
  ]) {
    test(`${action} on ${width} × ${height} applies, edits and explicitly confirms once`, async ({
      page,
    }) => {
      const message = cmd === "message_player";
      const ban = cmd === "add_blacklist_record";
      const label = message
        ? "Gespeicherte Nachrichten"
        : "Gespeicherte Gründe";
      const content = message
        ? "Bitte aktiviere dein Mikrofon."
        : "Wiederholtes absichtliches Teamkilling.";
      await page.setViewportSize({ width, height });
      await open(page, message ? vietnam : {});
      await expect(page.locator("main img[alt='']").first()).toHaveAttribute(
        "src",
        message
          ? "/backgrounds/aurora-khe-sanh.jpg"
          : "/backgrounds/aurora-foy.jpg"
      );
      await expectNoHorizontalPageOverflow(page);
      await page.getByPlaceholder("Spieler suchen").fill("bravo");
      await expect(page.locator("[data-player-row]")).toHaveCount(1);
      await player(page).tap();
      await expect(button(page, "Profil ansehen")).toBeVisible();
      await button(page, action).tap();
      if (ban) {
        await page.getByRole("combobox").first().tap();
        await page.getByRole("option", { name: /FLN Hauptsperrliste/ }).tap();
        await page
          .getByRole("button", { name: /1.*Tag/i })
          .first()
          .tap();
      }
      const input = page.locator(
        message ? 'textarea[name="message"]' : 'textarea[name="reason"]'
      );
      await input.fill("Ungesendeter Text");
      await button(page, label).tap();
      const picker = page.getByRole("dialog", {
        name: message
          ? "Vorlagen"
          : ban
          ? "Banngrund wählen"
          : "Kickgrund wählen",
      });
      await expect(picker).toBeVisible();
      await expect(picker.locator("img").first()).toHaveAttribute(
        "src",
        message
          ? "/backgrounds/aurora-khe-sanh.jpg"
          : "/backgrounds/aurora-foy.jpg"
      );
      const choice = picker.getByRole("button", {
        name: message ? /Mikrofonpflicht/ : /Teamkill/,
      });
      await choice.tap();
      await button(picker, "Zurück").tap();
      await expect(input).toHaveValue("Ungesendeter Text");
      await button(page, label).tap();
      const search = picker.getByPlaceholder(
        message ? "Vorlage suchen" : "Gründe durchsuchen"
      );
      await search.fill(message ? "aktivier" : "absichtlich");
      await search.press("Enter");
      await choice.tap();
      await expect(choice).toHaveAttribute("aria-pressed", "true");
      expect(await commands(page)).toEqual([]);
      await button(
        picker,
        message ? "Vorlage übernehmen" : "Grund übernehmen"
      ).tap();
      await expect(input).toHaveValue(content);
      if (cmd === "kick") {
        await button(page, "Bearbeiten").tap();
        await expect(input).toBeFocused();
      }
      const edited = content + " (Test)";
      await input.fill(edited);
      await page.setViewportSize({ width: 915, height: 412 });
      await expect(input).toHaveValue(edited);
      await page.setViewportSize({ width, height });
      await expect(input).toHaveValue(edited);
      expect(await commands(page)).toEqual([]);
      const submit = message
        ? "Nachricht senden"
        : ban
        ? action
        : "FLN_Bravo kicken";
      await button(page, submit).tap();
      await expect.poll(() => commands(page)).toHaveLength(1);
      expect(await commands(page)).toMatchObject([
        {
          cmd,
          payload: {
            [message ? "message" : "reason"]: edited,
            player_name: "FLN_Bravo",
          },
        },
      ]);
    });
  }

  test("pulling the player sheet up opens details and swiping back closes it", async ({
    page,
  }) => {
    await open(page);
    await player(page).tap();
    const sheet = page.getByRole("dialog", { name: "FLN_Bravo" });
    const handle = sheet.getByRole("button", {
      name: "Spielerdetails ein- oder ausklappen",
    });
    await expect(handle).toBeVisible();
    const session = await page.context().newCDPSession(page);
    async function swipe(distance) {
      await handle.tap({ trial: true });
      const { x, y, width, height } = await handle.boundingBox();
      const finger = (delta) => [
        { x: x + width / 2, y: y + height / 2 + delta },
      ];
      await session.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: finger(0),
      });
      await session.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: finger(distance),
      });
      await session.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
    }
    await swipe(-55);
    await expect(handle).toHaveAttribute("aria-expanded", "true");
    await expect(sheet.getByTestId("live-player-detail-panel")).toBeVisible();
    await swipe(55);
    await expect(handle).toHaveAttribute("aria-expanded", "false");
    await expect(sheet.getByTestId("live-player-detail-panel")).toBeHidden();
    await swipe(55);
    await expect(sheet).toBeHidden();
    expect(await commands(page)).toEqual([]);
  });

  test("Steam and EOS identifiers and copy buttons fit the sheet after rotation", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 670 });
    await open(page, { ...vietnam, demo_platform_identities: "1" });
    await page.evaluate(() => {
      window.testCopies = [];
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (text) => {
            window.testCopies.push(text);
          },
        },
      });
    });
    await button(page, "Details zu FLN_Raven öffnen").tap();
    const sheet = page.getByRole("dialog", { name: "FLN_Raven" });
    await button(sheet, "Spielerdetails ein- oder ausklappen").tap();
    const copies = sheet.locator(".player-id-copy");
    await expect(copies).toHaveCount(2);
    for (const [width, height] of [
      [320, 670],
      [844, 390],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      await expect
        .poll(() => sheet.evaluate((el) => el.scrollWidth - el.clientWidth))
        .toBeLessThanOrEqual(1);
      for (const copy of await copies.all()) {
        await copy.tap();
        const rect = await copy.boundingBox();
        expect(rect.width).toBeGreaterThanOrEqual(44);
        expect(rect.height).toBeGreaterThanOrEqual(44);
        expect(rect.x + rect.width).toBeLessThanOrEqual(width - 8);
      }
    }
    const ids = ["76561198000000001", "0".repeat(31) + "1"];
    expect(await page.evaluate(() => window.testCopies)).toEqual([
      ...ids,
      ...ids,
      ...ids,
    ]);
    await button(sheet, "Spieleraktionen").tap();
    await expect(button(sheet, "Nachricht schreiben")).toBeInViewport();
    expect(await commands(page)).toEqual([]);
  });

  test("returning Vanguard user keeps the saved theme and can apply a kick reason by touch", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem(
        "crcon.demo.appearance.admin",
        JSON.stringify({ preset: "frontline-gold", mode: "dark" })
      );
    });
    await openDemoPage(page, "/views/live");
    await expect(page.locator("html")).toHaveAttribute(
      "data-theme-preset",
      "frontline-gold"
    );
    await player(page).tap();
    await button(page, "Kicken").tap();
    await button(page, "Gespeicherte Gründe").tap();
    await page.getByRole("button", { name: /Regelverstoß Wiederholter/ }).tap();
    await button(page, "Vorlage übernehmen").tap();
    await expect(page.locator('textarea[name="reason"]')).toHaveValue(
      "Wiederholter Verstoß gegen die Serverregeln."
    );
    await button(page, "Abbrechen").tap();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("navigation, team filters and read-only permissions work after rotating", async ({
    page,
  }) => {
    await open(page, { demo_role: "viewer" });
    await button(page, "Mehr").tap();
    await expect(page.getByTestId("wardogs-navigation-panel")).toBeVisible();
    await button(page, "Schließen").tap();
    await button(page, "Achse 3").tap();
    await expect(page.locator("[data-player-row]")).toHaveCount(3);
    await button(page, "Alle 6").tap();
    await expect(page.locator("[data-player-row]")).toHaveCount(6);
    await page.setViewportSize({ width: 844, height: 390 });
    await player(page).tap();
    await expect(button(page, "Bannen")).toBeDisabled();
    await expect(button(page, "Kicken")).toBeDisabled();
    expect(await commands(page)).toEqual([]);
  });
});

for (const size of ["mobile", "desktop"]) {
  test(`old Vanguard cache starts with Aurora on ${size}`, async ({ page }) => {
    await page.setViewportSize(VIEWPORTS[size]);
    await page.addInitScript(() => {
      const gold = {
        preset: "frontline-gold",
        mode: "dark",
        wardogsStyle: "rose",
      };
      localStorage.setItem(
        "frontline-crcon.app",
        JSON.stringify({
          version: 2,
          state: {
            appearance: gold,
            activeAppearanceUser: "admin",
            appearanceByUser: {
              admin: gold,
              other: { ...gold, mode: "light" },
            },
          },
        })
      );
      window.presets = [];
      new MutationObserver(() => {
        const preset = document.documentElement?.dataset.themePreset;
        if (preset) window.presets.push(preset);
      }).observe(document, {
        subtree: true,
        attributeFilter: ["data-theme-preset"],
      });
    });
    await openDemoPage(page, "/views/live");
    await expect(page.locator("html")).toHaveAttribute(
      "data-theme-preset",
      "wardogs"
    );
    const result = await page.evaluate(() => ({
      ...JSON.parse(localStorage.getItem("frontline-crcon.app")),
      presets: window.presets,
    }));
    expect(result.version).toBe(3);
    expect(result.presets).toContain("wardogs");
    expect(result.presets).not.toContain("frontline-gold");
    expect(result.state.appearanceByUser.other.mode).toBe("light");
  });

  test(`unassigned live scores stay accessible on ${size}`, async ({
    page,
  }) => {
    await page.setViewportSize(VIEWPORTS[size]);
    const main = await openDemoPage(page, "/stats/live-game", {
      query: { ...vietnam, demo_unassigned: 1 },
    });
    await expect(main).toContainText("Khe Sanh");
    const team = main.getByRole("region", { name: "Team unbekannt" });
    await expect(team).toBeVisible();
    await expect(team).toContainText("FLN_Raven");
    await expectNoHorizontalPageOverflow(page);
  });

  test(`VIP search uses a profile name with an empty comment on ${size}`, async ({
    page,
  }) => {
    await page.setViewportSize(VIEWPORTS[size]);
    const main = await openDemoPage(page, "/records/vips");
    const field = main.getByRole("textbox", { name: /VIP suchen/ });
    const name = main
      .getByText("FLN_Raven", { exact: true })
      .filter({ visible: true });
    await expect(name).toBeVisible();
    await field.fill("raven");
    await expect(name).toBeVisible();
    await expect(main.getByText("FLN_Wolf", { exact: true })).toHaveCount(0);
    await field.fill("76561198000000001");
    await expect(name).toBeVisible();
    await expectNoHorizontalPageOverflow(page);
  });

  test(`server theme supersedes a stale cached default on ${size}`, async ({
    page,
  }) => {
    await page.setViewportSize(VIEWPORTS[size]);
    const html = page.locator("html");
    const key = "crcon.demo.appearance.admin";
    await openDemoPage(page, "/views/live");
    await expect(html).toHaveAttribute("data-theme-preset", "wardogs");

    // Change the demo API's stored preference, leaving the app cache alone.
    await page.evaluate((key) => {
      localStorage.setItem(
        key,
        JSON.stringify({
          version: 1,
          preset: "frontline-gold",
          mode: "dark",
          colorVision: "standard",
          customAccent: "#c59a4a",
          wardogsStyle: "rose",
          wardogsShortcuts: ["/settings/broadcast-message", "/records/players"],
        })
      );
    }, key);
    await page.reload();
    await expect(html).toHaveAttribute("data-theme-preset", "frontline-gold");
    await expect(page.locator("#main-content")).toBeVisible();

    // A user with only a generated legacy entry now receives Aurora from the API.
    await page.evaluate((key) => localStorage.removeItem(key), key);
    await page.reload();
    await expect(html).toHaveAttribute("data-theme-preset", "wardogs");
    await expect(html).toHaveAttribute("data-wardogs-style", "amber");
    await expect(page.locator("#main-content")).toBeVisible();
  });
}
