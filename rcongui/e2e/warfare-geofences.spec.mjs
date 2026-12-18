import { expect, test } from "@playwright/test";
import {
  collectRuntimeErrors,
  expectNoHorizontalPageOverflow,
  openDemoPage,
} from "./helpers.mjs";

async function enableLiveGeofences(page, game) {
  await page.addInitScript(
    (game) =>
      sessionStorage.setItem(
        "crcon.demo.geofences." + game,
        JSON.stringify({
          enabled: true,
          dry_run: false,
          maps: {},
          sector_presets: {},
          templates: [],
          notify_on_join: false,
          notify_on_change: false,
        })
      ),
    game
  );
}

test("Vietnam node access is saved per role and simulated per HQ", async ({
  page,
}) => {
  const main = await openDemoPage(page, "/settings/maps/geofences", {
    query: { demo_game: "hll_vietnam" },
  });
  await main.getByTestId("preset-wizard").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByTestId("choose-permanent").click();
  const preset = dialog.getByTestId("node-access");
  await preset.getByLabel(/Sniper/).check();
  await expect(preset.getByLabel(/Spotter/)).not.toBeChecked();
  await dialog.getByRole("button", { name: /übernehmen/ }).click();
  const controls = main.getByTestId("node-access");
  await expect(controls.getByLabel("Sniper")).toBeChecked();
  await controls.getByLabel("Spotter").check();
  await controls.getByLabel("Sniper").uncheck();
  await main.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          JSON.parse(sessionStorage.getItem("crcon.demo.geofences.hllv"))?.maps
            .wdev_g?.[0].node_roles
      )
    )
    .toEqual(["spotter"]);
  await expect(
    main.getByRole("button", { name: "Speichern", exact: true })
  ).toBeDisabled();
  await page.reload();
  await expect(controls.getByLabel("Spotter")).toBeChecked();
  await expect(controls.getByLabel("Sniper")).not.toBeChecked();
  await main.getByRole("button", { name: "Vorschau", exact: true }).click();
  await main.getByRole("combobox", { name: /^Rolle/ }).click();
  await page.getByRole("option", { name: "Sniper", exact: true }).click();
  await expect(main.getByTestId("geofence-legend")).toContainText(
    "Nur Node-Abbau"
  );
  await expect(main.locator('[data-zone-state="nodeOnly"]')).toHaveCount(2);
  await expectNoHorizontalPageOverflow(page);
});

test("Live HLL geofences use the active Offensive map", async ({ page }) => {
  await enableLiveGeofences(page, "hll");
  const main = await openDemoPage(page, "/settings/maps/geofences", {
    query: {
      demo_game: "hll",
      demo_hll_update22: "1",
      demo_map: "lakebalaton_offensiveger_dusk",
    },
  });
  await expect(
    main.getByRole("heading", { name: "Lake Balaton", exact: true })
  ).toBeVisible();
  await expect(main.getByText("Laufende Karte", { exact: true })).toBeVisible();
});

test("Live geofences open on the server map and preserve edits on another map", async ({
  page,
}) => {
  await enableLiveGeofences(page, "hllv");
  const main = await openDemoPage(page, "/settings/maps/geofences", {
    query: { demo_game: "hll_vietnam", demo_map: "wdevd_warfare_day" },
  });
  const heading = (name) => main.getByRole("heading", { name, exact: true });
  await expect(heading("Đăk Tô Airfield")).toBeVisible();
  await expect(main.getByText("Laufende Karte", { exact: true })).toBeVisible();
  await main.getByRole("combobox").first().click();
  await page.getByRole("option", { name: "Khe Sanh", exact: true }).click();
  await main.getByRole("button", { name: "Alle HQs anlegen" }).click();
  await expect(heading("Khe Sanh")).toBeVisible();
  await main
    .getByRole("button", { name: /Zur laufenden Karte · Đăk Tô Airfield/ })
    .click();
  await expect(heading("Đăk Tô Airfield")).toBeVisible();
  await main.getByRole("combobox").first().click();
  await page.getByRole("option", { name: "Khe Sanh (4)", exact: true }).click();
  await expect(heading("Khe Sanh")).toBeVisible();
  await main.getByRole("button", { name: "Vorschau", exact: true }).click();
  const live = main.getByLabel("Entwurf mit Live-Positionen prüfen", {
    exact: true,
  });
  await live.check();
  await expect(heading("Đăk Tô Airfield")).toBeVisible();
  await page.evaluate(() => {
    const url = new URL(location.href);
    url.searchParams.set("demo_map", "wdevc_warfare_day");
    history.replaceState(history.state, "", url);
  });
  await expect(heading("Huế Outskirts")).toBeVisible({ timeout: 16000 });
  await expect(live).toBeChecked();
});

for (const mode of ["offensive", "domination", "conquest", "unconfirmed"]) {
  test(`Khe Sanh live preview separates positions and objectives in ${mode}`, async ({
    page,
  }) => {
    const main = await openDemoPage(page, "/settings/maps/geofences", {
      query: { demo_game: "hll_vietnam", demo_geofence: mode },
    });
    page.on("dialog", (dialog) => dialog.accept());
    await main.getByRole("button", { name: "Alle HQs anlegen" }).click();
    await main.getByLabel("Dynamischer HQ-Schutz", { exact: true }).check();
    await main.getByRole("button", { name: "Vorschau", exact: true }).click();
    await main
      .getByLabel("Entwurf mit Live-Positionen prüfen", { exact: true })
      .check();
    await expect(main.getByTestId("live-player")).toHaveCount(22);
    const warning = main.getByText(/Das letzte Ziel ist unbekannt/);
    const select = main.getByRole("combobox", {
      name: "Letztes Ziel dieser Warfare-Runde",
    });
    if (mode !== "unconfirmed") {
      await expect(main).toContainText(
        mode === "offensive"
          ? "Offensive · 0:5"
          : mode === "domination"
          ? "Domination · 4:1"
          : "Conquest · 4:1"
      );
      await expect(main).toContainText("auch bei 4:1 gesperrt");
      await expect(main.getByTestId("geofence-legend")).toContainText(
        "Gesperrt"
      );
      await expect(main.getByTestId("capture-point")).toHaveCount(0);
      await expect(select).toHaveCount(0);
      await expect(warning).toHaveCount(0);
      return;
    }
    await expect(warning).toBeVisible();
    await select.click();
    await page.getByRole("option").first().click();
    await main
      .getByRole("button", { name: /für diese Runde bestätigen/ })
      .click();
    await expect(main.getByText(/Aktuelles Ziel für .* · [^–]/)).toBeVisible();
    await expect(warning).toHaveCount(0);
  });
}

test("Carentan switches from six saved HQs to four Skirmish spawns in live preview", async ({
  page,
}) => {
  const main = await openDemoPage(page, "/settings/maps/geofences", {
    query: { demo_game: "hll", demo_geofence: "skirmish" },
  });
  const field = main.getByTestId("geofence-map");
  await main.getByRole("button", { name: "Alle HQs anlegen" }).click();
  await expect(field.getByTestId("hq-spawn")).toHaveCount(6);
  await main.getByRole("button", { name: "Vorschau", exact: true }).click();
  const live = main.getByLabel("Entwurf mit Live-Positionen prüfen", {
    exact: true,
  });
  await live.check();
  await expect(main).toContainText("Skirmish · 0:0");
  await expect(field.getByTestId("hq-spawn")).toHaveCount(4);
  await expect(field.getByTestId("live-player")).toHaveCount(22);
  await expect(field.getByTestId("capture-point")).toHaveCount(0);
  await live.uncheck();
  await expect(field.getByTestId("hq-spawn")).toHaveCount(6);
});

async function checkAlignment(root) {
  const rail = root.getByTestId("vertical-access");
  await expect(rail).toBeVisible();
  await expect(root.getByTestId("sector-band")).toHaveCount(5);
  for (const team of ["allies", "axis"]) {
    const parts = rail.getByTestId("access-" + team);
    await expect(parts).toHaveCount(5);
    await expect
      .poll(async () => {
        const rects = (locator) =>
          locator.evaluateAll((items) =>
            items.map((el) => {
              const { top, bottom, left, right } = el.getBoundingClientRect();
              return { top, bottom, left, right };
            })
          );
        const bands = await rects(root.getByTestId("sector-band"));
        const bars = await rects(parts);
        return Math.max(
          ...bars.map((r, i) =>
            Math.max(
              Math.abs(r.top - bands[i].top),
              Math.abs(r.bottom - bands[i].bottom)
            )
          )
        );
      })
      .toBeLessThan(1);
  }
}

for (const [game, name, width] of [
  ["hll", "Elsenborn Ridge", 1366],
  ["hll_vietnam", "Huế Outskirts", 360],
]) {
  test(`Vertical access tracks align with the five sectors on ${name} through zoom and pan`, async ({
    page,
  }) => {
    const errors = collectRuntimeErrors(page);
    await page.setViewportSize({ width, height: 900 });
    const main = await openDemoPage(page, "/settings/maps/geofences", {
      query: { demo_game: game },
    });
    await main.getByRole("combobox").first().click();
    await page.getByRole("option", { name, exact: true }).click();
    await main.getByTestId("sector-preset").click();
    const dialog = page.getByRole("dialog");
    await checkAlignment(dialog);
    await expect(dialog.getByTestId("sector-access")).toContainText("5–6");
    await dialog.getByRole("button", { name: "10 min", exact: true }).click();
    await expect(dialog.getByTestId("sector-access")).toContainText("3–8");
    await checkAlignment(dialog);
    await dialog.getByRole("button", { name: /übernehmen/ }).click();
    await expect(
      main.getByRole("button", { name: "Raster", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    await checkAlignment(main);
    const viewport = main.getByTestId("map-viewport");
    await main.getByRole("button", { name: "Vergrößern", exact: true }).click();
    await checkAlignment(main);
    await viewport.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
      el.scrollLeft = el.scrollWidth;
    });
    await checkAlignment(main);
    await main.getByTestId("preset-wizard").click();
    await dialog.getByTestId("choose-public").click();
    await checkAlignment(dialog);
    await expectNoHorizontalPageOverflow(page);
    expect(errors).toEqual([]);
  });
}

for (const [game, map, caps, guns, hqs] of [
  ["hll", "carentan", 15, 6, 6],
  ["hll_vietnam", "wdev_g", 8, 0, 4],
]) {
  test(`Drawing a regular zone on ${map} preserves previously saved exit rules`, async ({
    page,
  }) => {
    const key = "crcon.demo.geofences." + (game === "hll" ? "hll" : "hllv");
    const legacy = {
      name: "Brücke",
      kind: "exit",
      team: "axis",
      cells: ["A5"],
      rectangles: [],
      open_at: ["4:1"],
      action: "warn",
      grace_seconds: 30,
    };
    await page.addInitScript(
      ({ key, map, legacy }) => {
        if (!sessionStorage.getItem(key))
          sessionStorage.setItem(
            key,
            JSON.stringify({
              enabled: false,
              dry_run: true,
              maps: { [map]: [legacy] },
              sector_presets: {},
              templates: [],
            })
          );
      },
      { key, map, legacy }
    );
    const main = await openDemoPage(page, "/settings/maps/geofences", {
      query: { demo_game: game },
    });
    await expect(main.getByLabel("Zonenname", { exact: true })).toHaveValue(
      legacy.name
    );
    await expect(main.getByText(/HQ-Ausfahrt/)).toHaveCount(0);
    await main.getByRole("button", { name: "Neue Zone", exact: true }).click();
    await main
      .getByTestId("geofence-map")
      .getByRole("button", { name: "D5", exact: true })
      .press("Space");
    await main.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect
      .poll(() =>
        page.evaluate(
          ({ key, map }) => JSON.parse(sessionStorage.getItem(key)).maps[map],
          { key, map }
        )
      )
      .toEqual([
        legacy,
        expect.objectContaining({
          cells: ["D5"],
          rectangles: [],
          team: "both",
        }),
      ]);
  });

  test(`Private rule messages on ${map} link to editable localized templates`, async ({
    page,
  }) => {
    const main = await openDemoPage(page, "/settings/maps/geofences", {
      query: { demo_game: game },
    });
    const panel = main.getByTestId("geofence-notices");
    const join = panel.getByLabel("Regeln beim Beitritt erklären");
    const changes = panel.getByLabel(
      "Spieler informieren, wenn sich ihr Zugang ändert"
    );
    await expect(changes).toHaveAccessibleDescription(
      /Nur betroffene Spieler.*Spielzeit, Spielstand oder das letzte Ziel.*3:2.*2:2.*Verwarnungen bei Zutritt regelst du separat/
    );
    await expect(join).toHaveAccessibleDescription(
      /Nach der Teamwahl.*Respawn/
    );
    await expect(panel.getByText(/Öffnet ein Sektor bei 3:2/)).toBeVisible();
    await expect(join).not.toBeChecked();
    await expect(changes).not.toBeChecked();
    await join.check();
    await changes.check();
    await main.getByRole("button", { name: "Speichern", exact: true }).click();
    const key = "crcon.demo.geofences." + (game === "hll" ? "hll" : "hllv");
    await expect
      .poll(() =>
        page.evaluate((k) => JSON.parse(sessionStorage.getItem(k)), key)
      )
      .toMatchObject({
        notify_on_join: true,
        notify_on_change: true,
        enabled: false,
        dry_run: true,
      });
    await page.reload();
    await expect(join).toBeChecked();
    const link = panel.getByRole("link", { name: "Texte und Übersetzungen" });
    await expect(link).toHaveAttribute(
      "href",
      /template=automod.geofences.join/
    );
    await page.goto(await link.getAttribute("href"));
    await expect(
      page.getByLabel("Übersetzung · de", { exact: true })
    ).toHaveValue(/\{rules\}/);
    await page.getByRole("combobox", { name: /^Vorlage/ }).click();
    await page
      .getByRole("option", { name: /Geofences · Hinweis zum Schießen ins HQ/ })
      .click();
    await page.getByRole("tab", { name: "English", exact: true }).click();
    const field = page.getByLabel("Übersetzung · en", { exact: true });
    await expect(field).toHaveValue(/outside/);
    await field.fill("Our HQ protection applies to shots from outside too.");
    await page
      .getByRole("button", { name: "Übersetzungen speichern", exact: true })
      .click();
    await expect(page.getByText("Gespeichert", { exact: true })).toBeVisible();
    await expect(field).toHaveValue(
      "Our HQ protection applies to shots from outside too."
    );
  });

  test(`Immediate entry punishment on ${map} is opt-in and separate from HQ kills`, async ({
    page,
  }) => {
    const main = await openDemoPage(page, "/settings/maps/geofences", {
      query: { demo_game: game },
    });
    await main.getByRole("button", { name: "Alle HQs anlegen" }).click();
    const action = main.getByRole("combobox", { name: "Bei Zutritt" });
    await expect(main.getByTestId("node-access")).toHaveCount(
      game === "hll" ? 0 : 1
    );
    await expect(action).toHaveText("Verwarnen");
    await action.click();
    await page
      .getByRole("option", { name: "Verwarnen, dann bestrafen" })
      .click();
    const grace = main.getByRole("spinbutton", { name: /Rückkehrfrist/ });
    await expect(grace).toBeVisible();
    await action.click();
    await page.getByRole("option", { name: "Sofort bestrafen" }).click();
    await expect(grace).toHaveCount(0);
    await expect(main.getByTestId("immediate-hint")).toContainText("25 m");
    const save = main.getByRole("button", { name: "Speichern", exact: true });
    await save.click();
    await expect(save).toBeDisabled();
    const key = "crcon.demo.geofences." + (game === "hll" ? "hll" : "hllv");
    const readConfig = () =>
      page.evaluate((k) => JSON.parse(sessionStorage.getItem(k)), key);
    await expect.poll(readConfig).not.toBeNull();
    const saved = await readConfig();
    expect(saved).toMatchObject({ enabled: false, dry_run: true });
    expect(saved.maps[map][0]).toMatchObject({
      action: "immediate",
      punish_hq_kills: false,
    });
    expect(saved.maps[map].slice(1).every((z) => z.action === "warn")).toBe(
      true
    );
    await page.reload();
    await expect(action).toHaveText("Sofort bestrafen");
  });

  test(`Warfare geofences on ${map} show map-specific markers and save protected HQs safely`, async ({
    page,
  }) => {
    const errors = collectRuntimeErrors(page);
    const main = await openDemoPage(page, "/settings/maps/geofences", {
      query: { demo_game: game },
    });
    const field = main.getByTestId("geofence-map");
    const image = field.locator("img").first();
    await expect
      .poll(() => image.evaluate((img) => img.naturalWidth))
      .toBeGreaterThan(0);
    if (map === "wdev_g")
      await expect(image).toHaveAttribute("src", "/live-maps/wdev_g.webp");
    await expect(field.getByTestId("capture-point")).toHaveCount(caps);
    await expect(field.getByTestId("artillery-spawn")).toHaveCount(guns);
    const add = main.getByRole("button", { name: "Alle HQs anlegen" });
    await add.click();
    await expect(add).toHaveCount(0);
    const save = main.getByRole("button", { name: "Speichern", exact: true });
    await save.click();
    const key = "crcon.demo.geofences." + (game === "hll" ? "hll" : "hllv");
    const saved = () =>
      page.evaluate((k) => JSON.parse(sessionStorage.getItem(k)), key);
    await expect.poll(saved).not.toBeNull();
    const config = await saved();
    expect(config).toMatchObject({ enabled: false, dry_run: true });
    expect(Object.keys(config.maps)).toEqual([map]);
    expect(config.maps[map]).toHaveLength(hqs);
    for (const zone of config.maps[map]) {
      expect(zone).toMatchObject({ buffer_m: 25, punish_hq_kills: false });
      expect(zone.rectangles).toHaveLength(1);
    }
    await expect(save).toBeDisabled();
    await page.reload();
    await expect(field).toBeVisible();
    await expect(add).toHaveCount(0);
    await expectNoHorizontalPageOverflow(page);
    expect(errors).toEqual([]);
  });

  test(`Rule wizard on ${game} updates existing HQs, labels the map and restores saved presets`, async ({
    page,
  }) => {
    const errors = collectRuntimeErrors(page);
    if (game !== "hll") await page.setViewportSize({ width: 375, height: 844 });
    const main = await openDemoPage(page, "/settings/maps/geofences", {
      query: { demo_game: game },
    });
    const dialog = page.getByRole("dialog");
    const open = main.getByTestId("preset-wizard");
    const badge = main.getByTestId("map-presets");
    const choose = async (id) => {
      await open.click();
      await dialog.getByTestId("choose-" + id).click();
    };
    const apply = dialog.getByRole("button", { name: /übernehmen/ });
    const save = main.getByRole("button", {
      name: "Entwurf speichern",
      exact: true,
    });
    const accept = () => page.once("dialog", (d) => d.accept());
    await expect(main.getByTestId("setup-guide")).toContainText("1 von 3");
    await main.getByRole("button", { name: "Alle HQs anlegen" }).click();
    await choose("public");
    await expect(dialog).toContainText("2 von 3");
    await expect(dialog.getByTestId("hq-buffer")).toHaveCount(hqs);
    await expect(dialog).toContainText(hqs + " geändert");
    const killLabel = "Angreifer bei HQ-Kill bestrafen";
    const kills = dialog.getByLabel(killLabel);
    await expect(kills).not.toBeChecked();
    await kills.check();
    await expect(dialog.getByTestId("preset-hq-kills")).toContainText(
      hqs + " von " + hqs
    );
    const onlyMissing = dialog.getByText("Nur fehlende Zonen ergänzen", {
      exact: true,
    });
    await onlyMissing.click();
    await expect(apply).toBeDisabled();
    await expect(kills).toHaveCount(0);
    await expect(dialog).toContainText("Alle Standorte sind bereits angelegt");
    await onlyMissing.click();
    page.once("dialog", (d) => d.dismiss());
    await apply.click();
    await expect(dialog).toBeVisible();
    accept();
    await apply.click();
    await expect(badge).toContainText("Public");
    const drawing = main.getByRole("button", { name: "Rechteck", exact: true });
    await expect(drawing).toHaveAttribute("aria-pressed", "true");
    await expect(main.getByLabel(killLabel)).toBeChecked();
    await expect(main.getByTestId("setup-guide")).toContainText("3 von 3");
    await choose("competitive");
    await expect(kills).toBeChecked();
    await kills.uncheck();
    await dialog
      .getByRole("button", { name: /HQ-Kill-Regeln wiederherstellen/ })
      .click();
    await expect(kills).toBeChecked();
    await expect(dialog.getByTestId("hq-buffer")).toHaveCount(0);
    accept();
    await apply.click();
    await expect(badge).toContainText("Competitive");
    await expect(main.getByTestId("hq-buffer")).toHaveCount(0);
    await choose("and");
    await expect(dialog.getByTestId("sector-map")).toContainText(
      "Anti-Steamroll"
    );
    await apply.click();
    await expect(badge).toContainText("Anti-Steamroll");
    await expect(main.getByTestId("map-sector")).toHaveCount(5);
    await expect(drawing).toHaveAttribute("aria-pressed", "true");
    await choose("create");
    await expect(kills).toBeChecked();
    await dialog.getByRole("textbox").fill("Weekend");
    await dialog.getByRole("button", { name: "Als Vorlage sichern" }).click();
    await save.click();
    await expect(main.getByTestId("setup-guide")).toContainText("Gespeichert");
    await page.reload();
    await expect(badge).toContainText("Weekend");
    await expect(main.getByTestId("map-sector")).toHaveCount(5);
    await expect(main.getByLabel(killLabel)).toBeChecked();
    await choose("event");
    await kills.uncheck();
    await dialog.getByRole("spinbutton").fill("12");
    accept();
    await apply.click();
    await expect(badge).toContainText("Community-Event");
    await expect(badge).not.toContainText("Weekend");
    await expect(main.getByLabel(killLabel)).not.toBeChecked();
    await choose("custom");
    await expect(kills).toBeChecked();
    await dialog.getByText(/Alle \d+ Karten dieses Spiels/).click();
    accept();
    await apply.click();
    await expect(badge).toContainText("Weekend");
    await expect(main.getByLabel(killLabel)).toBeChecked();
    await save.click();
    await expect(main.getByTestId("setup-guide")).toContainText("Gespeichert");
    const cfg = await page.evaluate(
      (k) => JSON.parse(sessionStorage.getItem(k)),
      "crcon.demo.geofences." + (game === "hll" ? "hll" : "hllv")
    );
    expect(cfg).toMatchObject({ enabled: false, dry_run: true });
    expect(Object.keys(cfg.maps)).toHaveLength(game === "hll" ? 21 : 7);
    expect(
      Object.values(cfg.maps)
        .flat()
        .every((z) => z.punish_hq_kills)
    ).toBe(true);
    expect(cfg.maps[map]).toHaveLength(hqs);
    expect(cfg.maps[map][0]).toMatchObject({
      buffer_m: 0,
      open_at: ["4:1"],
      action: "observe",
      dynamic_hq: false,
    });
    expect(cfg.sector_presets[map].mode).toBe("and");
    await main.getByRole("button", { name: "Testlauf vorbereiten" }).click();
    await expect(main.getByTestId("setup-guide")).toContainText(
      "Testmodus aktiv"
    );
    await expect(save).toBeEnabled();
    accept();
    await main.getByRole("button", { name: "Verwerfen", exact: true }).click();
    await choose("guns");
    if (guns) {
      await expect(dialog.getByRole("slider")).toHaveCount(1); // Sector time only
      await expect(dialog.getByText(/Puffer je Seite/)).toHaveCount(0);
      await apply.click();
      await expect(badge).toContainText("Artillerieschutz");
    } else {
      await expect(dialog).toHaveCount(0);
      await expect(
        main.getByText(/Markiere mindestens ein Feld/).first()
      ).toBeVisible();
      await expect(main.getByText(/Puffer je Seite/)).toHaveCount(0);
      accept();
      await open.click();
      await expect(dialog.getByTestId("choose-permanent")).toBeVisible();
      await dialog.getByRole("button", { name: "Abbrechen" }).click();
    }
    await expectNoHorizontalPageOverflow(page);
    expect(errors).toEqual([]);
  });

  test(`Staged access for ${game} previews both teams, preserves HQs and saves the map scope`, async ({
    page,
  }) => {
    const errors = collectRuntimeErrors(page);
    if (game !== "hll") await page.setViewportSize({ width: 390, height: 844 });
    const main = await openDemoPage(page, "/settings/maps/geofences", {
      query: { demo_game: game },
    });
    const legend = main.getByTestId("geofence-legend");
    await expect(legend).toContainText("Legende");
    await expect(
      main.getByTestId("map-viewport").getByTestId("geofence-legend")
    ).toHaveCount(0);
    await main.getByRole("button", { name: "Vergrößern", exact: true }).click();
    await legend.scrollIntoViewIfNeeded();
    await expect(legend).toBeInViewport({ ratio: 1 });
    await main.getByRole("button", { name: "Alle HQs anlegen" }).click();
    const open = main.getByTestId("sector-preset");
    await open.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByTestId("sector-legend")).toContainText(
      "Beide Teams"
    );
    await expect(dialog.getByTestId("sector-ownership")).toContainText(
      "E–F Neutral"
    );
    await expect(dialog.getByTestId("sector-map")).toHaveAccessibleName(
      /E–F Beide Teams/
    );
    const shared = (root) =>
      root.locator('[data-testid="sector-band"][data-access="both"]');
    await expect(shared(dialog)).toHaveCount(1);
    const early = dialog
      .getByTestId("sector-stage-near")
      .getByRole("button", { name: "2:2" });
    await early.click();
    await expect(shared(dialog)).toHaveCount(3);
    await expect(dialog.getByTestId("sector-access")).toContainText("C–H");
    await expect(dialog.getByTestId("sector-draw-explanation")).toContainText(
      "Stufe 1"
    );
    await expect(dialog.getByTestId("sector-ownership")).toContainText(
      "E–F Neutral"
    );
    for (const side of ["allies", "axis"]) {
      await expect(
        dialog.locator(`[data-testid="access-${side}"][data-access="both"]`)
      ).toHaveCount(3);
    }
    await early.click();
    await expect(shared(dialog)).toHaveCount(1);
    await expect(dialog.getByTestId("sector-draw-explanation")).toHaveCount(0);
    await expect(dialog.getByTestId("sector-band")).toHaveCount(5);
    await expect(dialog.getByTestId("vertical-access")).toHaveCount(0);
    const us = dialog.getByTestId("sector-allies");
    const enemy = dialog.getByTestId("sector-axis");
    await expect(us).toContainText("A–F");
    await expect(enemy).toContainText("E–J");
    const sim = dialog.getByRole("group", { name: /Simulation/ });
    await sim.getByRole("button", { name: "1:4" }).click();
    await expect(us).toContainText("A–F");
    await expect(enemy).toContainText("A–J");
    await sim.getByRole("button", { name: "3:2" }).click();
    await expect(us).toContainText("A–H");
    const stage = dialog.getByTestId("sector-stage-near");
    await stage.getByRole("button", { name: "3:2" }).click();
    await expect(us).toContainText("A–F");
    await stage.getByRole("spinbutton").fill("7");
    const far = dialog.getByTestId("sector-stage-far");
    await far.getByRole("spinbutton").fill("6");
    const apply = dialog.getByRole("button", { name: /übernehmen/ });
    await expect(apply).toBeDisabled();
    await far.getByRole("spinbutton").fill("15");
    await dialog.getByRole("button", { name: "7 min", exact: true }).click();
    await expect(us).toContainText("A–H");
    await expect(enemy).toContainText("C–J");
    await dialog.getByRole("slider").press("End");
    await expect(us).toContainText("A–J");
    await expect(enemy).toContainText("A–J");
    const count = game === "hll" ? 21 : 7;
    await dialog.getByText("Alle " + count + " Karten dieses Spiels").click();
    await apply.click();
    await expect(main.getByTestId("sector-access")).toContainText("A–J");
    await expect(shared(main)).toHaveCount(5);
    await expect(
      main.getByRole("button", { name: "Rechteck", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    await main
      .getByRole("button", { name: "Vorschau öffnen", exact: true })
      .click();
    await expect(legend).toContainText("Gesperrt");
    await main.getByRole("button", { name: "Speichern", exact: true }).click();
    const saved = () =>
      page.evaluate(
        (k) => JSON.parse(sessionStorage.getItem(k)),
        "crcon.demo.geofences." + (game === "hll" ? "hll" : "hllv")
      );
    await expect.poll(saved).not.toBeNull();
    const cfg = await saved();
    expect(cfg).toMatchObject({ enabled: false, dry_run: true });
    expect(Object.keys(cfg.sector_presets)).toHaveLength(count);
    expect(cfg.maps[map]).toHaveLength(hqs);
    for (const p of Object.values(cfg.sector_presets)) {
      expect(p).toMatchObject({
        mode: "or",
        near: { minute: 7, scores: ["4:1"] },
        far: { minute: 15, scores: ["4:1"] },
      });
    }
    await page.reload();
    await open.click();
    await expect(stage.getByRole("spinbutton")).toHaveValue("7");
    await expect(far.getByRole("spinbutton")).toHaveValue("15");
    await dialog.getByRole("combobox").first().click();
    await page.getByRole("option", { name: "Nur Spielstand" }).click();
    await expect(dialog.getByRole("slider")).toHaveCount(0);
    await apply.click();
    await main.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect
      .poll(async () => (await saved()).sector_presets[map].mode)
      .toBe("score");
    expect(
      Object.values((await saved()).sector_presets).filter(
        (p) => p.mode === "or"
      )
    ).toHaveLength(count - 1);
    await open.click();
    page.once("dialog", (d) => d.accept());
    await dialog.getByRole("button", { name: "Entfernen (1)" }).click();
    await main.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect
      .poll(async () => Object.keys((await saved()).sector_presets).length)
      .toBe(count - 1);
    expect((await saved()).maps[map]).toEqual(cfg.maps[map]);
    await expectNoHorizontalPageOverflow(page);
    expect(errors).toEqual([]);
  });
}
