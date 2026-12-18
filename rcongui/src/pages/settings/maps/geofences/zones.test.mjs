import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { displayedZone, hqSlots, hqZone, liveZones } from "./headquarters.mjs";
import { capturePoints } from "./capture-points.mjs";
import { captureMarkers } from "./capture-markers.mjs";
import { artillery, artilleryZone, coversArtillery } from "./artillery.mjs";
import {
  currentGeofenceMap,
  livePreviewState,
  previewPlayers,
} from "./features.mjs";
import {
  applyPreset,
  applyTemplate,
  buildProtection,
  protectionDefaults,
  templateLayout,
  mapPresets,
  withHQKills,
  withNodeAccess,
} from "./presets.mjs";
import {
  defaultSectors,
  sectorPlan,
  sectorError,
  previewSectors,
  updateSectors,
} from "./sectors.mjs";
import {
  clipArea,
  draggedArea,
  indexOfPoint,
  inside,
  labels,
  mirror,
  newZone,
  opposite,
  playableCell,
  restricted,
  simulationTarget,
  zoneAccess,
  validationError,
} from "./zones.mjs";

const data = JSON.parse(
  readFileSync(
    new URL("../../../../mirage/data/geofence-maps.json", import.meta.url),
    "utf8"
  )
);

test("Vietnam node access follows roles, buffers, release and changes to mixed presets", () => {
  const map = data.hllv.find((m) => m.id === "wdev_g");
  const base = hqZone([], map, "allies", 1);
  const hq = withNodeAccess(
    { ...base, exempt_roles: ["spotter", "rifleman"], open_at: ["4:1"] },
    { spotter: true }
  );
  assert.deepEqual(hq.exempt_roles, ["rifleman"]);
  assert.deepEqual(hq.node_roles, ["spotter"]);
  assert.equal(zoneAccess(hq, "axis", "2:2", { role: "spotter" }), "nodeOnly");
  assert.equal(zoneAccess(hq, "axis", "4:1", { role: "spotter" }), "free");
  const dynamic = { ...hq, dynamic_hq: true, open_at: [] };
  const recon = { role: "spotter" };
  assert.equal(zoneAccess(dynamic, "axis", "4:1", recon), "nodeOnly");
  assert.equal(zoneAccess(dynamic, "axis", "4:1", { ...recon, slot: 1 }), "free");
  assert.equal(restricted(hq, "axis", "2:2", { role: "sniper" }), true);
  const players = ["spotter", "sniper"].map((role) => ({
    player_id: role,
    team: "axis",
    role,
    position_valid: true,
    position: { x: -85500, y: -24500, z: 1 },
  }));
  const marks = previewPlayers(players, map, [hq], "axis", "2:2", {});
  assert.deepEqual(
    marks.map((p) => p.zone),
    [undefined, hq.name]
  );
  const maps = { [map.id]: [hq] };
  const rules = protectionDefaults("permanent");
  const changed = buildProtection(
    { maps },
    data.hllv,
    "permanent",
    rules,
    "",
    false,
    { sniper: true }
  );
  const all = Object.values(changed.config.maps).flat();
  assert.equal(all.length, 40);
  assert.ok(all.every((z) => z.node_roles.includes("sniper")));
  assert.deepEqual(changed.config.maps[map.id][0].node_roles, [
    "sniper",
    "spotter",
  ]);
  const again = buildProtection(
    changed.config,
    data.hllv,
    "permanent",
    rules,
    "",
    false,
    { sniper: false }
  );
  assert.equal(again.updated, 40);
  assert.deepEqual(again.config.maps[map.id][0].node_roles, ["spotter"]);
  assert.deepEqual(hq.node_roles, ["spotter"]);
});

test("Follow the server map across variants without guessing unknown layers", () => {
  for (const [maps, id] of [
    [data.hllv, "WDEV_D"],
    [data.hll, "CARENTAN"],
  ]) {
    assert.equal(
      currentGeofenceMap(maps, { map: { id } })?.id,
      id.toLowerCase()
    );
    assert.equal(
      currentGeofenceMap(maps, { map: { id: "unknown" } }),
      undefined
    );
    assert.equal(currentGeofenceMap(maps, null), undefined);
  }
});

test("Offensive shows positions only for a fresh matching map and round", () => {
  const layer = "wdevg_offensivenva_day";
  const frame = {
    map: { id: layer, game_mode: "offensive", map: { id: "WDEV_G" } },
    round_start: 100,
    age_seconds: 1,
    received_at_monotonic: 10,
  };
  const data = { layer, game_mode: "offensive", start: 100 };
  const state = (sample, round = data) =>
    livePreviewState(sample, round, "wdev_g", "2:2", 11);
  assert.equal(state(frame), "active");
  assert.equal(
    livePreviewState(frame, data, "wdev_g", undefined, 11),
    "noScore"
  );
  assert.equal(state(frame, { ...data, start: 101 }), "waitingRound");
  assert.equal(state(frame, { ...data, layer: "other" }), "waitingRound");
  assert.equal(state(frame, null), "waitingRound");
  assert.equal(state({ ...frame, age_seconds: 40 }), "noLive");
  assert.equal(state({ ...frame, round_start: null }), "waitingRound");
  assert.equal(state(null), "noLive");
  assert.equal(state({ enabled: false }), "collectorOff");
  assert.equal(
    livePreviewState(frame, data, "carentan", "2:2", 11),
    "otherMap"
  );
  const warfare = { ...frame, map: { ...frame.map, game_mode: "warfare" } };
  assert.equal(state(warfare), "waitingRound");
  assert.equal(
    state(warfare, {
      layer,
      game_mode: "warfare",
      start: 100,
      round: "confirmed",
    }),
    "active"
  );
  for (const [mode, score] of [
    ["offensive", "0:5"],
    ["conquest", "0:0"],
    ["domination", "3:1"],
    ["skirmish", "1:0"],
    ["phased", "0:0"],
    ["majority", "0:1"],
  ]) {
    const sample = { ...frame, map: { ...frame.map, game_mode: mode } };
    assert.equal(
      livePreviewState(
        sample,
        { ...data, game_mode: mode },
        "wdev_g",
        score,
        11
      ),
      "active"
    );
  }
});

test("Only a unique or selected objective can open a simulated HQ", () => {
  const choices = { North: 1, South: 3 };
  assert.equal(simulationTarget({}), "");
  assert.equal(simulationTarget(choices), "");
  assert.equal(simulationTarget(choices, "unknown"), "");
  assert.equal(simulationTarget(choices, "Other"), "");
  assert.equal(simulationTarget(choices, "South"), "South");
  assert.equal(simulationTarget({ "Drop Zone": 2 }), "Drop Zone");
});

test("A 4:1 in Domination protects HQs without assuming the final Warfare objective", () => {
  const map = data.hllv.find((m) => m.id === "wdev_a");
  const hq = { ...hqZone([], map, "allies", 1), dynamic_hq: true };
  const [fixed] = liveZones([hq], map, "domination");
  assert.equal(restricted(fixed, "axis", "4:1", {}), true);
  assert.equal(restricted(hq, "axis", "4:1", {}), true);
  const plan = sectorPlan(map, defaultSectors, "axis", "3:1", 10, false);
  assert.equal(plan.control.length, 0);
  assert.equal(
    plan.bands.every((b) => b.owner === null),
    true
  );
  assert.equal(plan.axis.end - plan.axis.start, 4);
});

test("Small modes project the two local HQs in the editor world frame", () => {
  const map = data.hll.find((m) => m.id === "carentan");
  const small = {
    ...map,
    small: true,
    mode_hqs: {
      allies: [
        [-574.7, -345.7],
        [-574.7, 460.7],
      ],
      axis: [],
    },
  };
  const original = [1, 2, 3].map((n) => hqZone([], map, "allies", n));
  const zones = liveZones(original, small, "skirmish");
  assert.equal(zones.length, 2);
  assert.notDeepEqual(zones[0].rectangles, original[0].rectangles);
  assert.deepEqual(
    zones[0].rectangles,
    hqZone([], small, "allies", 1).rectangles
  );
  assert.equal(
    sectorPlan(small, defaultSectors, "axis", "2:2", 0, false),
    null
  );
});

test("HQ templates change kill protection only on selected HQs in both games", () => {
  for (const maps of [data.hll, data.hllv]) {
    const map = maps[0];
    const rules = protectionDefaults("public");
    const layout = buildProtection({ maps: {} }, [map], "public", rules);
    const base = layout.config.maps[map.id];
    const custom = { ...newZone(base, "Manual"), cells: ["D4"] };
    const config = { maps: { [map.id]: [base[0], custom] } };
    const enabled = { ...rules, punish_hq_kills: true };
    const missing = buildProtection(config, [map], "public", enabled, "", true);
    assert.equal(missing.updated, 0);
    assert.equal(missing.affectedHQs.length, base.length - 1);
    assert.ok(missing.affectedHQs.every((z) => z.punish_hq_kills));
    const mixed = missing.config.maps[map.id];
    assert.equal(mixed[0].punish_hq_kills, false);
    assert.equal(mixed[1], custom);
    assert.equal(withHQKills(mixed, undefined), mixed);
    const applied = withHQKills(mixed, true);
    assert.equal(applied[1], custom);
    assert.ok(applied.every((z) => !z.hq || z.punish_hq_kills));
    assert.equal(mixed[0].punish_hq_kills, false);
    const all = buildProtection(missing.config, maps, "public", enabled);
    assert.equal(all.updated, 1);
    assert.ok(all.affectedHQs.every((z) => z.punish_hq_kills));
    const disabled = buildProtection(all.config, maps, "public", {
      ...rules,
      punish_hq_kills: false,
    });
    assert.equal(disabled.updated, all.affectedHQs.length);
    assert.ok(disabled.affectedHQs.every((z) => !z.punish_hq_kills));
    assert.equal(disabled.config.maps[map.id][1], custom);
  }
});

test("Changing preset on fully configured maps keeps positions, exceptions, kill rules and manual zones", () => {
  for (const maps of [data.hll, data.hllv]) {
    const empty = {
      enabled: false,
      dry_run: true,
      maps: {},
      sector_presets: { [maps[0].id]: defaultSectors },
    };
    const first = buildProtection(
      empty,
      maps,
      "public",
      protectionDefaults("public")
    );
    const id = maps[0].id;
    const zones = first.config.maps[id];
    zones[0] = {
      ...zones[0],
      name: "Custom",
      punish_hq_kills: true,
      exempt_roles: ["sniper"],
      rectangles: [{ x1: 3000, y1: 3000, x2: 4000, y2: 4000 }],
    };
    const other = { ...newZone(zones, "Manual"), cells: ["D4"] };
    zones.push(other);
    const old = structuredClone(first.config);
    const rules = protectionDefaults("competitive");
    const skipped = buildProtection(
      first.config,
      maps,
      "competitive",
      rules,
      "",
      true
    );
    assert.deepEqual(skipped.config, old);
    assert.equal(skipped.updated, 0);
    const changed = buildProtection(first.config, maps, "competitive", rules);
    assert.equal(changed.updated, first.added);
    assert.equal(changed.added, 0);
    assert.deepEqual(changed.config.maps[id][0], { ...zones[0], ...rules });
    assert.deepEqual(changed.config.maps[id].at(-1), other);
    assert.deepEqual(changed.config.sector_presets, empty.sector_presets);
    assert.deepEqual(first.config, old);
    assert.equal(
      buildProtection(changed.config, maps, "competitive", rules).updated,
      0
    );
    for (const m of maps) {
      assert.ok(
        mapPresets(changed.config, m, maps, "").some(
          (l) => l.key === "competitive"
        )
      );
    }
    const full = {
      maps: {
        [id]: Array.from({ length: 32 }, (_, i) => ({
          ...other,
          name: String(i),
        })),
      },
    };
    assert.equal(
      buildProtection(full, maps, "public", protectionDefaults("public")).error,
      "zoneLimit"
    );
  }
});

test("Named layouts follow native HQs and guns, never transplant drawn positions", () => {
  for (const maps of [data.hll, data.hllv]) {
    const source = maps[0];
    const empty = {
      maps: {},
      sector_presets: {},
      enabled: false,
      dry_run: true,
    };
    const defaults = buildProtection(
      empty,
      [source],
      "event",
      protectionDefaults("event")
    );
    const guns = buildProtection(
      defaults.config,
      [source],
      "guns",
      protectionDefaults("guns"),
      "Guns"
    );
    if (maps === data.hllv) assert.equal(guns.error, "noGuns");
    const zones = (guns.config || defaults.config).maps[source.id];
    const item = {
      map_id: source.id,
      name: "Weekend",
      zones,
      sectors: defaultSectors,
    };
    const cfg = applyTemplate(
      { ...empty, templates: [item] },
      item,
      source,
      maps,
      "Guns"
    );
    for (const map of maps) {
      assert.equal(mapPresets(cfg, map, maps, "Guns")[0].name, "Weekend");
      for (const owner of ["allies", "axis"]) {
        const bases = cfg.maps[map.id].filter(
          (z) => z.hq && z.team === opposite[owner]
        );
        assert.equal(bases.length, hqSlots(map, owner).length);
        for (const z of bases) {
          assert.deepEqual(
            z.rectangles,
            hqZone([], map, owner, z.hq).rectangles
          );
          assert.equal(z.open_after_minutes, 15);
        }
        if (maps === data.hll)
          assert.ok(
            cfg.maps[map.id].some((z) => coversArtillery(z, map, owner))
          );
      }
    }
    const manual = {
      ...item,
      zones: [{ ...newZone([], "Exit"), cells: ["D4"] }],
    };
    assert.equal(templateLayout(manual, source, maps[1], "Guns"), null);
    assert.deepEqual(
      templateLayout(manual, source, source, "Guns").zones,
      manual.zones
    );
  }
});

test("A grid cell added to a buffered HQ stays inside its exact boundaries", () => {
  const map = data.hllv.find((m) => m.id === "wdev_g");
  const zone = {
    ...hqZone([], map, "allies", 1),
    cells: ["A4"],
    rectangles: [{ x1: 200, y1: 5000, x2: 700, y2: 5500 }],
  };
  const sample = (x, y) =>
    previewPlayers(
      [{ team: "axis", position_valid: true, position: { x, y, z: 1 } }],
      map,
      [zone],
      "axis",
      "2:2",
      {}
    )[0].zone;
  assert.equal(sample(-79500, -30000), undefined);
  assert.equal(sample(-80100, -30000), undefined);
  assert.equal(sample(-80300, -30000), zone.name);
  assert.equal(sample(-85000, 5000), zone.name);
});

test("Map colours and bars agree for each sector, including an explicit 2:2 release", () => {
  for (const map of [...data.hll, ...data.hllv]) {
    for (const mode of ["or", "and", "time", "score"]) {
      for (const score of ["1:4", "2:3", "2:2", "3:2", "4:1"]) {
        for (const minute of [0, 10, 20]) {
          const plan = sectorPlan(
            map,
            { ...defaultSectors, mode },
            "allies",
            score,
            minute
          );
          for (const [i, band] of plan.bands.entries()) {
            for (const side of ["allies", "axis"]) {
              assert.equal(
                band.access === side || band.access === "both",
                i >= plan[side].start && i < plan[side].end
              );
            }
          }
        }
      }
    }
  }
  const map = data.hll.find((m) => m.id === "carentan");
  const start = sectorPlan(map, defaultSectors, "allies", "2:2", 0);
  const early = sectorPlan(
    map,
    {
      ...defaultSectors,
      near: { ...defaultSectors.near, scores: ["2:2", "3:2", "4:1"] },
    },
    "allies",
    "2:2",
    0
  );
  assert.deepEqual(early.control, start.control);
  assert.equal(early.control[1].range, "E–F");
  assert.equal(early.control[1].side, null);
  assert.equal(start.shared, "E–F");
  assert.equal(early.shared, "C–H");
  assert.deepEqual(
    early.bands.map((b) => b.access),
    ["allies", "both", "both", "both", "axis"]
  );
});

test("Sector gates follow both teams' actual HQ edges on every map", () => {
  for (const map of [...data.hll, ...data.hllv]) {
    const plan = sectorPlan(map, defaultSectors, "allies", "2:2", 0);
    assert.equal(plan.bands.length, 5);
    assert.equal(plan.bands[2].owner, null);
    assert.equal(plan.shared, plan.horizontal ? "E–F" : "5–6");
    for (const side of ["allies", "axis"]) {
      const enemy = opposite[side];
      for (const [x, y] of hqSlots(map, side)) {
        const point = {
          x: 5000 + (x * 10000) / map.width_m,
          y: 5000 + (y * 10000) / map.width_m,
        };
        assert.ok(inside(point, plan[side].allowed), map.id + " " + side);
        assert.ok(inside(point, plan[enemy].blocked), map.id + " " + side);
      }
      const lead = sectorPlan(map, defaultSectors, side, "3:2", 0);
      assert.equal(lead[side].end - lead[side].start, 4);
      assert.equal(lead[enemy].end - lead[enemy].start, 3);
      assert.deepEqual(lead, sectorPlan(map, defaultSectors, enemy, "2:3", 0));
      assert.equal(
        sectorPlan(map, defaultSectors, side, "4:1", 0)[side].blocked,
        null
      );
      const blocks = previewSectors(plan, side, "2:2", "stage");
      const [x, y] = hqSlots(map, enemy)[0];
      const player = {
        team: side,
        position_valid: true,
        position: { x: x * 100, y: y * 100, z: 1 },
      };
      assert.equal(
        previewPlayers([player], map, blocks, side, "2:2", {})[0]?.zone,
        "stage",
        map.id
      );
    }
  }
});

test("The preview distinguishes possession, time, score and combined rules", () => {
  const map = data.hll.find((m) => m.id === "carentan");
  const run = (mode, score, minute) =>
    sectorPlan(map, { ...defaultSectors, mode }, "allies", score, minute);
  assert.equal(run("or", "2:2", 9).shared, "E–F");
  assert.equal(run("or", "2:2", 10).shared, "C–H");
  assert.equal(run("or", "2:2", 20).shared, "A–J");
  assert.equal(run("or", "2:2", 20).bands[2].owner, null);
  assert.equal(run("time", "4:1", 9).allies.range, "A–F");
  assert.equal(run("score", "3:2", 20).allies.range, "A–H");
  assert.equal(run("and", "4:1", 10).allies.range, "A–H");
  assert.equal(run("and", "4:1", 20).allies.range, "A–J");
  assert.equal(run("and", "2:2", null).shared, "A–J");
  assert.equal(run("score", null, 15), null);
  const khe = sectorPlan(
    data.hllv.find((m) => m.id === "wdev_g"),
    defaultSectors,
    "axis",
    "2:2",
    0
  );
  assert.deepEqual(khe.axis.blocked, { x1: 0, x2: 4000, y1: 3000, y2: 7000 });
});

test("Preset edits stay local to the selected scope and reject openings out of order", () => {
  const all = updateSectors({}, data.hll, defaultSectors);
  const custom = { ...defaultSectors, near: { minute: 7, scores: ["4:1"] } };
  const one = updateSectors(all, [data.hll[0]], custom);
  assert.equal(Object.keys(all).length, 21);
  assert.equal(all.carentan.near.minute, 10);
  assert.equal(one.carentan.near.minute, 7);
  assert.equal(one.foy.near.minute, 10);
  assert.equal(Object.keys(updateSectors(one, data.hll, null)).length, 0);
  assert.equal(sectorError(custom), null);
  assert.equal(
    sectorError({ ...custom, near: { ...custom.near, minute: 24 } }),
    "sectorTimeOrder"
  );
  assert.equal(
    sectorError({ ...custom, far: { minute: 20, scores: ["3:2"] } }),
    "sectorScoreOrder"
  );
});

test("All fixed Warfare artillery roots are covered by their own team's preset on both variants", () => {
  let count = 0;
  for (const map of data.hll) {
    for (const owner of ["allies", "axis"]) {
      const z = artilleryZone([], map, owner, "Artillery");
      assert.equal(coversArtillery(z, map, owner), true);
      assert.equal(
        coversArtillery({ ...z, rectangles: [] }, map, owner),
        false
      );
      assert.equal(z.team, opposite[owner]);
      assert.equal(
        z.rectangles.length,
        ["junobeach", "lakebalaton"].includes(map.id)
          ? 9
          : map.id === "smolensk"
          ? 5
          : 3
      );
      count += z.rectangles.length;
      for (const night of [true, false]) {
        const points = artillery(map, night)[owner];
        points.forEach(([x, y], i) => {
          const point = {
            x: 5000 + (x * 10000) / map.width_m,
            y: 5000 + (y * 10000) / map.width_m,
          };
          assert.ok(inside(point, z.rectangles[i]), map.id);
          assert.ok(inside(point, map.playable), map.id);
        });
      }
    }
  }
  assert.equal(count, 154);
  for (const map of data.hllv) assert.equal(artillery(map), undefined);
  assert.ok(
    artillery({ id: "carentan" }).axis.some(
      ([x, y]) => x === 968.9 && y === -3.45
    )
  );
});

test("Dynamic slots use the closest original HQ and only outer sector objectives", () => {
  const { objectives } = JSON.parse(
    readFileSync(
      new URL("../../../../mirage/data/geofence-options.json", import.meta.url),
      "utf8"
    )
  );
  for (const map of [...data.hll, ...data.hllv]) {
    for (const owner of ["allies", "axis"]) {
      const slots = hqSlots(map, owner);
      const axis = map.orientation === "horizontal" ? 0 : 1;
      const entries = capturePoints[map.id].filter(
        ([, x, y]) =>
          [x, y][axis] * Math.sign(slots[0][axis]) > map.width_m * 0.3
      );
      assert.equal(entries.length, map.id === "wdev_g" ? 1 : 3);
      for (const [name, x, y] of entries) {
        const distances = slots.map(([a, b]) => Math.hypot(a - x, b - y));
        assert.equal(
          objectives[map.id][owner][name],
          distances.indexOf(Math.min(...distances)) + 1
        );
      }
    }
  }
});

test("Presets keep existing areas and preview release conditions use the visiting team", () => {
  const map = data.hll.find((m) => m.id === "carentan");
  const z = {
    ...newZone([], "Exit"),
    kind: "exit",
    cells: ["A4"],
    team: "axis",
    exempt_roles: ["sniper"],
    open_after_minutes: 10,
  };
  const zones = applyPreset(
    [z],
    map,
    [
      ["axis", 1],
      ["axis", 2],
    ],
    protectionDefaults("public")
  );
  assert.equal(zones[0], z);
  assert.ok(restricted(zones[1], "allies", "4:1", { slot: 2 }));
  assert.ok(!restricted(zones[2], "allies", "4:1", { slot: 2 }));
  assert.ok(restricted(zones[1], "allies", "4:1", {}));
  assert.ok(restricted(zones[2], "allies", "3:2", { slot: 2 }));
  assert.equal(
    applyPreset([], map, [["axis", 1]], protectionDefaults("competitive"))[0]
      .action,
    "observe"
  );
  assert.equal(
    applyPreset([], map, [["axis", 1]], protectionDefaults("event"))[0]
      .open_after_minutes,
    15
  );
  const p = {
    player_id: 1,
    team: "axis",
    role: "rifleman",
    position_valid: true,
    position: { x: -90000, y: -30000, z: 1 },
  };
  const hit = (player, minute) =>
    previewPlayers([player], map, zones, "axis", "3:2", { minute })[0]?.zone;
  assert.equal(hit(p, 9), z.name);
  assert.equal(hit(p, 10), undefined);
  assert.equal(hit({ ...p, role: "sniper" }, 9), undefined);
  assert.equal(hit({ ...p, position_valid: false }, 9), undefined);
});

test("Every Warfare map has distinct, playable objectives with a scaled radius", () => {
  const maps = [...data.hll, ...data.hllv];
  assert.deepEqual(
    Object.keys(capturePoints).sort(),
    maps.map((m) => m.id).sort()
  );
  for (const map of maps) {
    const markers = captureMarkers(map);
    const khe = map.id === "wdev_g";
    assert.equal(markers.length, khe ? 8 : 15, map.id);
    assert.equal(new Set(markers.map((m) => m.name)).size, markers.length);
    const sectors = new Set();
    for (const { left, top, r, cell, name } of markers) {
      assert.ok(name && playableCell(cell, map.playable), map.id + " " + name);
      assert.ok(r > 0 && r < 5, map.id + " " + name);
      sectors.add([Math.floor(left / 20), Math.floor(top / 20)].join(","));
    }
    if (!khe) assert.equal(sectors.size, 15, map.id);
  }
});

test("Capture markers use installed positions, scale and the full grid of each map", () => {
  const get = (id) =>
    captureMarkers([...data.hll, ...data.hllv].find((map) => map.id === id));
  assert.deepEqual(capturePoints.driel[0], [
    "Oosterbeek Approach",
    -360.29,
    -733.3,
    60,
  ]);
  assert.deepEqual(capturePoints.junobeach[0], [
    "Regina Landing",
    -396.1,
    -717.2,
    70,
  ]);
  const town = get("carentan").find((m) => m.name === "Town Center");
  assert.equal(town.cell, "F5");
  assert.ok(Math.abs(town.r - (100 * 50) / 2016) < 1e-8);
  assert.equal(
    get("lakebalaton").find((m) => m.name === "The Ingress").top,
    49
  );
  const van = get("wdev_a").find((m) => m.name === "Lagoon Overlook");
  assert.ok(Math.abs(van.left - 29.979) < 1e-8);
  assert.equal(van.r, 4);
  const khe = get("wdev_g");
  assert.deepEqual(
    khe.filter((m) => m.cell === "G5").map((m) => m.name),
    ["Vehicle Graveyard", "US Mortar Line"]
  );
  assert.equal(khe.filter((m) => m.name === "Drop Zone").length, 1);
  assert.deepEqual(captureMarkers({ id: "unknown", width_m: 2000 }), []);
});

test("Warfare limits match the map axis, including the shorter Khe Sanh front", () => {
  for (const map of [...data.hll, ...data.hllv]) {
    const cells = labels.filter((c) => playableCell(c, map.playable));
    const khe = map.id === "wdev_g";
    assert.equal(cells.length, khe ? 40 : 60);
    assert.equal(
      cells[0],
      khe ? "A4" : map.orientation === "horizontal" ? "A3" : "C1"
    );
    assert.equal(
      cells.at(-1),
      khe ? "J7" : map.orientation === "horizontal" ? "J8" : "H10"
    );
    assert.equal(cells.includes("A1"), false);
  }
});

test("HQ order comes from the game group, not the position on the image", () => {
  const foy = data.hll.find((map) => map.id === "foy");
  assert.deepEqual(hqSlots(foy, "allies"), [
    [458.26, 839.91],
    [115.04, 887.39],
    [-442.82, 834.79],
  ]);
  const carentan = data.hll.find((map) => map.id === "carentan");
  assert.deepEqual(hqSlots(carentan, "axis")[2], [982.96, 363.92]);
  assert.equal(hqSlots({ id: "unknown" }, "axis").length, 0);
});

test("Hürtgen Forest keeps a separate night centre for US HQ 1", () => {
  const map = data.hll.find((m) => m.id === "hurtgenforest");
  const zone = hqZone([], map, "allies", 1);
  assert.deepEqual(hqSlots(map, "allies")[0], [-931.17, 221.92]);
  assert.deepEqual(hqSlots(map, "allies", true)[0], [-926.74, 264.36]);
  assert.deepEqual(displayedZone(zone, false).rectangles, [
    { x1: 55, y1: 5867, x2: 559, y2: 6371 },
  ]);
  assert.deepEqual(displayedZone(zone, true).rectangles, [
    { x1: 77, y1: 6080, x2: 581, y2: 6584 },
  ]);
  assert.equal(hqZone([], map, "allies", 2).night_rectangle, null);
  assert.equal(hqZone([], map, "axis", 1).night_rectangle, null);
  const manual = { ...zone, night_rectangle: null };
  assert.equal(displayedZone(manual, true), manual);
});

test("HQ defaults stay on their own side and only close for the opposing team", () => {
  for (const map of [...data.hll, ...data.hllv]) {
    const zones = [];
    for (const owner of ["axis", "allies"]) {
      const slots = hqSlots(map, owner);
      assert.equal(slots.length, map.id === "wdev_g" ? 2 : 3);
      slots.forEach(([x, y], i) => {
        const hq = hqZone(zones, map, owner, i + 1);
        assert.equal(hq.buffer_m, 25);
        assert.equal(hq.punish_hq_kills, false);
        assert.equal(hq.team, opposite[owner]);
        assert.equal(restricted(hq, owner, "2:2"), false);
        assert.equal(restricted(hq, hq.team, "2:2"), true);
        hq.open_at = ["4:1"];
        assert.equal(restricted(hq, hq.team, "4:1"), false);
        assert.equal(restricted(hq, hq.team, "1:4"), true);
        const point = {
          x: 5000 + (x * 10000) / map.width_m,
          y: 5000 + (y * 10000) / map.width_m,
        };
        const [area] = hq.rectangles;
        assert.ok(inside(point, area), map.id);
        assert.deepEqual(clipArea(area, map.playable), area);
        const coordinate = map.orientation === "horizontal" ? x : y;
        const increasing = ["TOP_TO_BOTTOM", "LEFT_TO_RIGHT"].includes(
          map.direction
        );
        assert.equal(
          coordinate < 0,
          (owner === "allies") === increasing,
          map.id
        );
        zones.push(hq);
      });
    }
    assert.equal(validationError(zones), null);
  }
});

test("rectangle clipping, mirror and score preview preserve user-selected cells", () => {
  const box = draggedArea({ x: 8700, y: 6100 }, { x: 7400, y: 800 });
  const cropped = clipArea(
    box,
    data.hllv.find((m) => m.id === "wdev_g").playable
  );
  assert.deepEqual(cropped, { x1: 7400, y1: 3000, x2: 8700, y2: 6100 });
  assert.equal(labels[indexOfPoint({ x: 10000, y: 10000 })], "J10");
  const zone = {
    ...newZone([], "Posten"),
    cells: ["C4", "E7"],
    team: "axis",
    rectangles: [cropped],
    open_at: ["3:2", "4:1"],
  };
  const mirrored = mirror(zone, true, "Kopie");
  assert.deepEqual(mirrored.cells, ["H4", "F7"]);
  assert.deepEqual(mirror(zone, false, "Süd").cells, ["C7", "E4"]);
  assert.deepEqual(mirror(mirrored, true, zone.name), zone);
  assert.equal(restricted(mirrored, "allies", "3:2"), false);
  assert.equal(restricted(mirrored, "allies", "2:3"), true);
  assert.equal(validationError([zone, zone]), "nameError");
  assert.equal(validationError([newZone([], "Leer")]), "empty");
});
