import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import test from "node:test";

import {
  getMapDisplayName,
  getMobileMapBanner,
  getLiveMapArtwork,
  getMapIconSrc,
  getMapImageSrc,
  getTacticalMapImageSrc,
  resolveMapImageName,
  resolveTacticalMapImageName,
} from "./map-images.mjs";

test("archived Vietnamese rounds use the same map names as the catalog", () => {
  assert.equal(getMapDisplayName({ map: { pretty_name: "Wdevb" } }), "Quảng Ngãi");
  assert.equal(getMapDisplayName({ id: "wdev_d_warfare_day" }), "Đăk Tô Airfield");
  assert.equal(getMapDisplayName({ id: "wdevb", pretty_name: "Actual title" }), "Actual title");
  assert.equal(getMapDisplayName({ pretty_name: "Wdevx" }), "Wdevx");
  assert.equal(getMapDisplayName(null), undefined);
});

test("mobile headers follow the current game, map and environment", () => {
  const kheSanh = { map: { id: "WDEV_G" } };
  const foy = { id: "foy_warfare_night", environment: "night" };
  assert.equal(getMobileMapBanner(kheSanh, "hll_vietnam"), "/backgrounds/aurora-khe-sanh.jpg");
  for (const suffix of "abcdef") {
    assert.equal(getMobileMapBanner({ id: `wdev${suffix}_warfare_day` }, "hllv"), `/maps/wdev_${suffix}-day.webp`);
  }
  assert.equal(getMobileMapBanner(foy, "hll"), "/backgrounds/aurora-foy.jpg");
  assert.equal(getMobileMapBanner({ image_name: "carentan-rain.webp" }, "hll"), "/maps/carentan-rain.webp");
  assert.equal(getMobileMapBanner(foy, "hllv"), null);
  assert.equal(getMobileMapBanner(kheSanh, "hll"), null);
  assert.equal(getMobileMapBanner({ image_name: "unknown-day.webp" }), null);
  assert.equal(getMobileMapBanner(undefined), null);
});

test("every shipped map has a phone background for its game only", () => {
  const maps = readdirSync(new URL("../../../assets/images/maps/", import.meta.url))
    .filter((name) => name.endsWith(".webp") && !name.startsWith("unknown"));
  const artwork = readdirSync(new URL("../../../assets/rcongui/backgrounds/", import.meta.url));
  assert.ok(maps.length > 0);
  for (const image_name of maps) {
    const vietnam = image_name.startsWith("wdev_");
    const layer = { image_name };
    const banner = getMobileMapBanner(layer, vietnam ? "hllv" : "hll");
    assert.ok(banner === "/maps/" + image_name || artwork.some((file) => banner === "/backgrounds/" + file), image_name);
    assert.equal(getMobileMapBanner(layer, vietnam ? "hll" : "hllv"), null);
  }
});

test("Lake Balaton resolves old history placeholders by layer, team and time", () => {
  for (const [id, name] of [
    ["lakebalaton_warfare_day", "lakebalaton-day"],
    ["lakebalaton_offensiverus_dawn", "lakebalaton-offensiverus-dawn"],
    ["lakebalaton_offensiveger_dusk", "lakebalaton-offensiveger-dusk"],
    ["lakebalaton_conquest_day", "lakebalaton-conquest-day"],
    ["LAKEBALATON_SKIRMISH_DUSK", "lakebalaton-skirmish-dusk"],
  ]) {
    const layer = { id, image_name: "unknown.webp", map: { id: "lakebalaton" } };
    const layout = name.includes("skirmish") ? "lakebalaton-skirmish" : "lakebalaton";
    assert.equal(getMapImageSrc(layer), `/maps/${name}.webp`);
    assert.equal(getMobileMapBanner(layer, "hll"), `/maps/${name}.webp`);
    assert.equal(getMobileMapBanner(layer, "hllv"), null);
    assert.equal(getMapIconSrc(layer), `/maps/icons/${name}.webp`);
    assert.equal(getTacticalMapImageSrc(layer), `/tac-maps/${layout}.webp`);
    assert.deepEqual(getLiveMapArtwork(layer), {
      image: `/tac-maps/${layout}.webp`, headquarters: `/live-maps/${layout}-hq.svg`, grid: true,
    });
  }
  assert.equal(getTacticalMapImageSrc({ map: { name: "LAKE BALATON" }, game_mode: "skirmish" }),
    "/tac-maps/lakebalaton-skirmish.webp");
});

test("resolves every HLLV map from current and legacy map identifiers", () => {
  for (const [suffix, mapId] of [
    ["a", "WDEV_A"],
    ["b", "WDEV_B"],
    ["c", "WDEV_C"],
    ["d", "WDEV_D"],
    ["e", "WDEV_E"],
    ["f", "WDEV_F"],
    ["g", "WDEV_G"],
  ]) {
    assert.equal(
      resolveMapImageName({ id: `wdev${suffix}_warfare_day` }),
      `wdev_${suffix}-day.webp`
    );
    assert.equal(
      resolveMapImageName({ map: { id: mapId } }),
      `wdev_${suffix}-day.webp`
    );
  }
});

test("each shipped map resolves to the matching live-map artwork", () => {
  const names = readdirSync(new URL("../../../assets/images/tac-maps/", import.meta.url));
  const files = new Set(readdirSync(new URL("../../../assets/rcongui/live-maps/", import.meta.url)));
  for (const name of names.filter((file) => file.endsWith(".webp"))) {
    const id = name.slice(0, -5);
    const { image, headquarters, grid } = getLiveMapArtwork({ map: { id } });
    if (id === "lakebalaton" || id === "lakebalaton-skirmish") {
      assert.equal(image, `/tac-maps/${name}`);
      assert.equal(headquarters, `/live-maps/${id}-hq.svg`);
      assert.ok(files.has(`${id}-hq.svg`));
      assert.equal(grid, true);
    } else if (id === "wdev_g") {
      assert.equal(image, "/live-maps/wdev_g.webp");
      assert.ok(files.has("wdev_g.webp"));
      assert.equal(headquarters, null);
      assert.equal(grid, false);
    } else if (id.startsWith("wdev_")) {
      assert.equal(image, `/tac-maps/${name}`);
      assert.equal(headquarters, `/live-maps/${id}-hq.svg`);
      assert.ok(files.has(`${id}-hq.svg`));
      assert.equal(grid, false);
    } else {
      assert.equal(image, `/live-maps/${name}`);
      assert.ok(files.has(name));
      assert.equal(headquarters, null);
      assert.equal(grid, true);
    }
  }
  assert.deepEqual(getLiveMapArtwork({ map: { id: "future" } }),
    { image: "/tac-maps/future.webp", headquarters: null, grid: false });
});

test("replaces an unknown API image with the matching HLLV artwork", () => {
  const layer = {
    image_name: "unknown-day.webp",
    pretty_name: "Cam Ranh Port Warfare",
  };

  assert.equal(resolveMapImageName(layer), "wdev_e-day.webp");
  assert.equal(getMapImageSrc(layer), "/maps/wdev_e-day.webp");
  assert.equal(getMapIconSrc(layer), "/maps/icons/wdev_e-day.webp");
});

test("matches localized HLLV names and preserves non-HLLV images", () => {
  assert.equal(
    resolveMapImageName({ map: { pretty_name: "Quảng Ngãi" } }),
    "wdev_b-day.webp"
  );
  assert.equal(
    resolveMapImageName({ map: { pretty_name: "Đăk Tô Airfield" } }),
    "wdev_d-day.webp"
  );
  assert.equal(
    resolveMapImageName({ image_name: "foy-night.webp" }),
    "foy-night.webp"
  );
});

test("resolves dedicated tactical artwork for every HLLV map", () => {
  for (const [suffix, mapName] of [
    ["a", "Vạn Tường"],
    ["b", "Quảng Ngãi"],
    ["c", "Huế Outskirts"],
    ["d", "Đăk Tô Airfield"],
    ["e", "Cam Ranh Port"],
    ["f", "Thanh Hòa Bridge"],
    ["g", "Khe Sanh"],
  ]) {
    assert.equal(
      resolveTacticalMapImageName({
        map: { id: `WDEV_${suffix.toUpperCase()}` },
      }),
      `wdev_${suffix}.webp`
    );
    assert.equal(
      getTacticalMapImageSrc({ map: { pretty_name: mapName } }),
      `/tac-maps/wdev_${suffix}.webp`
    );
  }
});

test("preserves the existing tactical-map naming for non-HLLV maps", () => {
  const layer = { map: { id: "carentan" } };

  assert.equal(resolveTacticalMapImageName(layer), "carentan.webp");
  assert.equal(getTacticalMapImageSrc(layer), "/tac-maps/carentan.webp");
});

test("Khe Sanh artwork matches warfare, offensive, legacy and name-only responses", () => {
  for (const layer of [
    ...["warfare", "domination", "conquest", "offensiveus", "offensivenva"].map(
      (mode) => ({ id: `wdevg_${mode}_day` })
    ),
    { id: "wdevg_offensive_us_day" },
    { id: "wdevg_offensive_nva_day" },
    { name: "WDEV_G" },
    { map: { id: "WDEV_G" } },
    { pretty_name: "Khe Sanh Warfare" },
    { image_name: "unknown-day.webp", map: { name: "KHE SANH" } },
  ]) {
    assert.equal(getMapImageSrc(layer), "/maps/wdev_g-day.webp");
    assert.equal(getMapIconSrc(layer), "/maps/icons/wdev_g-day.webp");
    assert.equal(getTacticalMapImageSrc(layer), "/tac-maps/wdev_g.webp");
    assert.deepEqual(getLiveMapArtwork(layer), {
      image: "/live-maps/wdev_g.webp", headquarters: null, grid: false,
    });
  }
});
