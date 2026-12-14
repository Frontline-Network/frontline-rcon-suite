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
  await expect(
    main.getByRole("heading", { name: "Beweise", level: 1 })
  ).toBeVisible();
  await expect(
    main
      .getByTestId("evidence-collection")
      .getByRole("textbox", { name: "Belege suchen" })
  ).toBeVisible();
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

test("Aurora keeps large record counts and German selection controls readable", async ({
  page,
}) => {
  const main = await openDemoPage(page, "/");
  // The fake server runs inside the page. Only change the reported total,
  // keeping its real rows and the normal selection and pagination behavior.
  await page.evaluate(() => {
    const fetchDemo = window.fetch.bind(window);
    window.fetch = async (input, options) => {
      const response = await fetchDemo(input, options);
      const url = input instanceof Request ? input.url : String(input);
      if (!url.includes("/get_players_history")) return response;
      const body = await response.json();
      body.result.total = 337346;
      return new Response(JSON.stringify(body), {
        headers: { "Content-Type": "application/json" },
      });
    };
  });
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Spieler", exact: true })
    .tap();
  const records = main.locator("#players-section");
  const count = records.getByText("337.346 Ergebnisse", { exact: true });
  const choose = button(records, "Auswählen");
  const all = button(records, "Alle auswählen");
  const done = button(records, "Fertig");
  const singleLine = async (control) => {
    const bounds = await control.evaluate((element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      const label = range.getBoundingClientRect();
      const box = element.getBoundingClientRect();
      return {
        fits: element.scrollWidth <= element.clientWidth + 1,
        lines: label.height / parseFloat(getComputedStyle(element).lineHeight),
        height: box.height,
        top: box.top,
        bottom: box.bottom,
      };
    });
    expect(bounds.fits).toBe(true);
    expect(bounds.lines).toBeLessThan(1.4);
    return bounds;
  };
  await expect(count).toBeVisible();
  for (const width of [360, 320, 390]) {
    await page.setViewportSize({ width, height: 780 });
    await singleLine(count);
    await singleLine(choose);
    await choose.tap();
    await expect(done).toBeVisible();
    const results = await singleLine(count);
    for (const control of [all, done]) {
      const bounds = await singleLine(control);
      expect(bounds.top).toBeGreaterThan(results.bottom);
      expect(bounds.height).toBeGreaterThanOrEqual(44);
    }
    await expectNoHorizontalPageOverflow(page);
    await all.tap();
    await expect(records.getByRole("checkbox").first()).toBeChecked();
    await singleLine(button(main, "Auswahl aufheben"));
    await done.tap();
    await expect(records.getByRole("checkbox")).toHaveCount(0);
  }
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

test("the password visibility button does not submit the form", async ({
  page,
}) => {
  await page.goto("/login?demo_auth=anonymous");
  const password = page.locator("#password");
  await password.fill("demo");
  await button(page, "Passwort · Anzeigen").tap();
  await expect(password).toHaveAttribute("type", "text");
  await button(page, "Passwort · Ausblenden").tap();
  await expect(password).toHaveAttribute("type", "password");
  await expect(password).toHaveValue("demo");
  await expect(page).toHaveURL(/\/login/);
});

test("the player log keeps both participants accessible on a small phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 670 });
  const main = await openDemoPage(
    page,
    "/records/players/76561198000000001/logs"
  );
  const entry = main
    .getByRole("article")
    .filter({ hasText: "FLN_Falcon" })
    .first();
  const players = entry.getByTestId("game-log-player-action-trigger");
  await expect(players).toHaveCount(2);
  await expect(players.first()).toHaveText("FLN_Falcon");
  await expect(players.last()).toHaveText("FLN_Raven");
  await expectNoHorizontalPageOverflow(page);
});

test("Aurora displays the current Lake Balaton layer on a phone", async ({
  page,
}) => {
  const main = await openDemoPage(page, "/views/live", {
    query: {
      demo_hll_update22: "1",
      demo_map: "lakebalaton_offensiveger_dusk",
    },
  });
  const image = main.locator("[data-aurora-banner] img").first();
  await expect(image).toHaveAttribute(
    "src",
    "/maps/lakebalaton-offensiveger-dusk.webp"
  );
  await expect
    .poll(() => image.evaluate((img) => img.naturalWidth))
    .toBeGreaterThan(0);
  await expectNoHorizontalPageOverflow(page);
});

test("a map selection is only a draft until the switch is confirmed", async ({
  page,
}) => {
  const main = await openDemoPage(page, "/settings/maps/change");
  const posts = [];
  page.on("request", (req) => {
    if (req.method() === "POST" && /map/i.test(req.url()))
      posts.push(req.url());
  });
  const choice = main
    .locator(".wardogs-map-catalog button[aria-pressed]")
    .filter({ hasText: "Carentan" })
    .first();
  await choice.tap();
  await expect(choice).toHaveAttribute("aria-pressed", "true");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeHidden();
  await button(main, /Wechsel prüfen/).tap();
  await expect(dialog).toContainText("Carentan");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expectNoHorizontalPageOverflow(page);
  expect(posts).toEqual([]);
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
  await value.fill("27");
  await button(main, /\+$/).first().tap();
  await expect(value).toHaveValue("28");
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

test("team selection can be entered and cancelled without opening a player", async ({
  page,
}) => {
  const main = await openDemoPage(page, "/views/team");
  await button(main, "Mehrere auswählen").tap();
  const team = main
    .getByRole("checkbox", { name: "Team Alliierte auswählen" })
    .first();
  await team.tap();
  await expect(team).toBeChecked();
  await button(main, "Fertig").tap();
  await expect(team).toBeHidden();
  await button(main, "Mehrere auswählen").tap();
  await expect(team).not.toBeChecked();
});

test("voting tiles toggle the same map in place without saving", async ({
  page,
}) => {
  const main = await openDemoPage(page, "/settings/maps/votemap/whitelist");
  const map = button(main.getByTestId("votemap-available-maps"), /Kursk/);
  await expect(map).toHaveAttribute("aria-pressed", "false");
  await map.tap();
  await expect(map).toHaveAttribute("aria-pressed", "true");
  await map.tap();
  await expect(map).toHaveAttribute("aria-pressed", "false");
});

test("server name preview restores the saved value", async ({ page }) => {
  const main = await openDemoPage(page, "/settings/server-name");
  const name = main.locator("#mobile-server-name");
  const saved = await name.inputValue();
  await name.fill("Testserver Sonnenuntergang");
  await expect(
    main.getByText("Testserver Sonnenuntergang", { exact: true })
  ).toBeVisible();
  await button(main, "Namen wiederherstellen").tap();
  await expect(name).toHaveValue(saved);
  await expect(button(main, "Namen wiederherstellen")).toBeDisabled();
});

test("the word filter tests the local draft without adding the sample", async ({
  page,
}) => {
  const main = await openDemoPage(page, "/settings/profanity-filter");
  await button(main, "Filter testen").tap();
  const sample = main.getByRole("textbox", { name: "Filter testen" });
  await sample.fill("Das ist SPAM-demo.");
  await expect(
    main.getByRole("status").filter({ hasText: "spam-demo" })
  ).toBeVisible();
  await sample.fill("abc");
  await expect(
    main.getByText("Keine Ergebnisse", { exact: true })
  ).toBeVisible();
});

test("the rule check respects player thresholds and clears stale results", async ({
  page,
}) => {
  const main = await openDemoPage(page, "/settings/autosettings");
  const players = main.getByRole("spinbutton", { name: "Spielerzahl" });
  await players.fill("40");
  await button(main, "Ablauf prüfen").tap();
  await expect(main.getByText("Passende Regeln · #1")).toBeVisible();
  await players.fill("39");
  await expect(main.getByText("Passende Regeln · #1")).toBeHidden();
  await button(main, "Ablauf prüfen").tap();
  await expect(main.getByText("Passende Regeln · 0")).toBeVisible();
  await players.fill("-1");
  await expect(button(main, "Ablauf prüfen")).toBeDisabled();
});

test("log type filters preserve the draft and other selections", async ({
  page,
}) => {
  const main = await openDemoPage(page, "/settings/integrations/log-line");
  const search = main.getByRole("searchbox", { name: /Ereignistypen/ });
  await search.fill("connected");
  const connected = main.getByRole("checkbox", {
    name: "CONNECTED",
    exact: true,
  });
  await connected.tap();
  await search.fill("");
  await expect(connected).toBeChecked();
  await expect(
    main.getByRole("checkbox", { name: "CHAT", exact: true })
  ).toBeChecked();
  await connected.tap();
  await expect(connected).not.toBeChecked();
});

test("the scoreboard preview follows the header switch without publishing", async ({
  page,
}) => {
  const main = await openDemoPage(page, "/settings/integrations/scoreboard");
  const preview = main.getByTestId("phone-scoreboard-preview");
  await expect(preview).toContainText("Foy");
  await main.getByText("Kopfbereich aktiv", { exact: true }).tap();
  await expect(preview).toBeHidden();
  await main.getByText("Kopfbereich aktiv", { exact: true }).tap();
  await expect(preview).toBeVisible();
});

test("moving a rotation card only changes the draft", async ({ page }) => {
  const main = await openDemoPage(page, "/settings/maps/rotation");
  const cards = main.locator("article:visible");
  const first = cards.filter({ hasText: "Foy" }).first();
  const down = button(main, "Foy eine Position nach unten verschieben");
  await expect(down).toBeHidden();
  await first.locator("button[aria-expanded]").tap();
  await down.tap();
  await expect(cards.first()).toContainText("Carentan");
  await expect(cards.nth(1)).toContainText("Foy");
});

for (const path of ["/records/game-logs", "/records/audit-logs"]) {
  test(
    "compact log filters stay reachable after rotation on " + path,
    async ({ page }) => {
      const main = await openDemoPage(page, path);
      await page.setViewportSize({ width: 320, height: 670 });
      await button(main, /^Filtern/).tap();
      const sheet = page.getByRole("dialog", { name: "Filtern" });
      await expect(sheet).toBeVisible();
      await page.setViewportSize({ width: 844, height: 390 });
      await expect(sheet).toBeVisible();
      await button(sheet, "Schließen").tap();
      await expect(sheet).toBeHidden();
      await expectNoHorizontalPageOverflow(page);
    }
  );
}
