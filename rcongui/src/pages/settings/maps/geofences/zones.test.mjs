import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { displayedZone, hqSlots, hqZone } from "./headquarters.mjs";
import { capturePoints } from "./capture-points.mjs";
import { captureMarkers } from "./capture-markers.mjs";
import { artillery, artilleryZone, coversArtillery } from "./artillery.mjs";
import { applyPreset, previewPlayers } from "./features.mjs";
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
  validationError,
} from "./zones.mjs";

const data = JSON.parse(
  readFileSync(
    new URL("../../../../mirage/data/geofence-maps.json", import.meta.url),
    "utf8"
  )
);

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
    "public"
  );
  assert.equal(zones[0], z);
  assert.ok(restricted(zones[1], "allies", "4:1", { slot: 2 }));
  assert.ok(!restricted(zones[2], "allies", "4:1", { slot: 2 }));
  assert.ok(!restricted(zones[1], "allies", "4:1", {}));
  assert.ok(restricted(zones[2], "allies", "3:2", { slot: 2 }));
  assert.equal(
    applyPreset([], map, [["axis", 1]], "competitive")[0].action,
    "observe"
  );
  assert.equal(
    applyPreset([], map, [["axis", 1]], "event")[0].open_after_minutes,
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
