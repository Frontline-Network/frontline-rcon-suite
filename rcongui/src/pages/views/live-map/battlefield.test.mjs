import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { battlefield, sectorCounts, withMapGeometry } from "./battlefield.mjs";
import { boardCopy } from "./board-copy.js";
import { defaultSectors } from "../../settings/maps/geofences/sectors.mjs";
import { hqZone } from "../../settings/maps/geofences/headquarters.mjs";
import { capturePoints } from "../../settings/maps/geofences/capture-points.mjs";
const maps = JSON.parse(
  readFileSync(
    new URL("../../../mirage/data/geofence-maps.json", import.meta.url),
    "utf8"
  )
);
function fixture(id, mode = "warfare") {
  const area = [...maps.hll, ...maps.hllv].find((m) => m.id === id);
  const frame = {
    quality: { round_confirmed: true },
    map: { id: id + "_" + mode, map: { id } },
    round_start: 123,
    players: [],
    battlefield: { area, mode, scores: [2, 2], remaining: 300, configured: [] },
  };
  const activity = {
    game_mode: mode,
    layer: frame.map.id,
    start: 123,
    elapsed: 0,
    scores: [2, 2],
    objectives: {},
  };
  const config = {
    enabled: true,
    dry_run: false,
    maps: { [id]: [hqZone([], area, "axis", 1)] },
    sector_presets: { [id]: defaultSectors },
  };
  const draw = (team = "allies") =>
    battlefield(frame, { config }, activity, team);
  return { draw, frame, config, activity };
}
test("a configured layout must resolve once in each physical sector", () => {
  const { draw, frame } = fixture("lakebalaton");
  const names = capturePoints.lakebalaton
    .filter((_, i) => i % 3 === 1)
    .map((p) => p[0]);
  for (const bad of [
    [],
    [0, 1, 2, 1, 0],
    [...names.slice(0, 4), "unknown"],
    [...names.slice(0, 4), names[1]],
  ]) {
    frame.battlefield.configured = bad;
    assert.equal(draw().known, 0);
  }
  frame.battlefield.configured = names.toReversed();
  assert.equal(draw().known, 5);
  assert.deepEqual(
    draw().caps.map((c) => c.point.name),
    names
  );
  assert.deepEqual(
    draw().caps.map((c) => c.owner),
    ["axis", "axis", null, "allies", "allies"]
  );
  assert.equal(draw().plan.horizontal, false);
});
test("Khe Sanh shows two certain sites and three unresolved sectors at 2:2", () => {
  const { draw, frame, activity } = fixture("wdev_g");
  const result = draw();
  assert.equal(result.known, 2);
  assert.equal(result.caps[2].point, null);
  assert.equal(result.caps[2].group.length, 2);
  assert.equal(result.summary.allies.range, "A–F");
  assert.equal(result.summary.axis.range, "E–J");
  assert.equal(draw("axis").shapes.length, 2);
  assert.equal(result.shapes.length, 1);
  assert.equal(result.hqs.length, 4);
  frame.players = [
    {
      player_id: "x",
      team: "allies",
      position_valid: true,
      position: { x: 40000, y: 10, z: 10 },
    },
  ];
  assert.equal(draw().summary.allies.observations.length, 1);
  frame.battlefield.scores = activity.scores = [3, 2];
  assert.equal(draw().summary.allies.range, "A–H");
  assert.equal(draw().summary.allies.observations.length, 0);
});
test("sector totals count only located players inside, once per physical band", () => {
  const p = (x, y, team = "allies") => ({ map_position: { x, y }, team });
  const counts = sectorCounts(
    [
      p(0.2, 0.3),
      p(0.199, 0.31, "axis"),
      p(0.2, 0.7),
      p(0.5, 0.2),
      p(0.3, 0.4, "spectator"),
      { team: "allies" },
    ],
    fixture("wdev_g").draw().caps
  );
  assert.deepEqual(
    counts.map(({ allies, axis }) => [allies, axis]),
    [
      [0, 1],
      [1, 0],
      [0, 0],
      [0, 0],
      [0, 0],
    ]
  );
  const vertical = sectorCounts(
    [p(0.3, 0.81)],
    fixture("lakebalaton").draw().caps
  );
  assert.equal(vertical[4].allies, 1);
});
test("no restrictions on stale, unrelated, paused or unconfirmed samples", () => {
  const { draw, frame, activity } = fixture("carentan");
  for (const diff of [
    { layer: "old" },
    { scores: [1, 4] },
    { start: 999 },
    { game_mode: "offensive" },
    { seeding: true },
  ]) {
    const board = battlefield(
      frame,
      { config: { enabled: true } },
      { ...activity, ...diff },
      "allies"
    );
    assert.equal(board.shapes.length, 0);
    assert.ok(["waiting", "seeding"].includes(board.state));
  }
  const normal = draw();
  for (const partial of [
    { stale: true },
    { quality: { round_confirmed: false } },
    { battlefield: { ...frame.battlefield, scores: null } },
    { battlefield: { ...frame.battlefield, scores: [5, 0] } },
    { battlefield: { ...frame.battlefield, scores: [null, 2] } },
    { fresh: false },
  ]) {
    const board = battlefield(
      { ...frame, ...partial },
      { config: { enabled: true } },
      activity,
      "allies",
      { fresh: partial.fresh }
    );
    assert.equal(board.ready, false);
    assert.equal(board.state, "waiting");
    assert.equal(board.scores, null);
    assert.equal(board.remaining, null);
    assert.equal(board.data, null);
    assert.equal(board.plan, null);
    assert.deepEqual(board.caps, []);
    assert.deepEqual(board.shapes, []);
    assert.deepEqual(board.hqProtection, []);
    assert.deepEqual(board.hqs, normal.hqs);
    assert.deepEqual(
      board.sectors,
      normal.sectors.map(({ range, rect }) => ({ range, rect }))
    );
  }
});

test("Only geometry from the same server, game and layer survives a missing summary", () => {
  const { frame, config, activity } = fixture("wdev_g");
  frame.battlefield.configured = ["old point"];
  const next = { ...frame, battlefield: null, round_start: null };
  const shown = withMapGeometry(next, frame);
  const b = battlefield(shown, { config }, activity, "axis");
  assert.equal(b.ready, false);
  assert.equal(b.sectors.length, 5);
  assert.equal(b.caps.length, 0);
  assert.equal(b.shapes.length, 0);
  assert.equal(shown.battlefield.configured, undefined);
  assert.equal(withMapGeometry(frame, shown), frame);
  for (const change of [
    { server_number: 4 },
    { game: "hll" },
    { map: { ...frame.map, id: "another_layer" } },
    { map: { ...frame.map, game_mode: "domination" } },
    { map: { ...frame.map, map: { id: "wdev_a" } } },
  ]) {
    const other = { ...next, ...change };
    assert.equal(withMapGeometry(other, frame), other);
  }
});

test("Every map keeps its external grid with no geofence permissions or preset", () => {
  for (const area of [...maps.hll, ...maps.hllv]) {
    const modes = area.id.startsWith("wdev_")
      ? ["warfare", "offensive", "domination", "conquest"]
      : ["warfare", "offensive", "skirmish", "phased", "majority"];
    for (const mode of modes) {
      const { frame } = fixture(area.id, mode);
      const b = battlefield(frame, null, null, "allies");
      const horizontal = area.orientation === "horizontal";
      assert.deepEqual(
        b.sectors.map((s) => s.range),
        horizontal
          ? ["A–B", "C–D", "E–F", "G–H", "I–J"]
          : ["1–2", "3–4", "5–6", "7–8", "9–10"]
      );
      if (mode !== "warfare") {
        assert.deepEqual(b.caps, []);
        assert.ok(b.sectors.every((s) => !s.owner && !s.access));
      }
      assert.equal(b.plan, null);
      const counts = sectorCounts(
        [{ team: "axis", map_position: { x: 0.5, y: 0.5 } }],
        b.sectors
      );
      assert.deepEqual(
        counts.map((s) => s.axis),
        [0, 0, 1, 0, 0]
      );
    }
  }
});
test("Domination never presents the Warfare objectives or opens a dynamic HQ at 4:1", () => {
  const { draw, frame, activity, config } = fixture("wdev_g", "domination");
  frame.battlefield.scores = activity.scores = [4, 1];
  config.maps.wdev_g[0].dynamic_hq = true;
  assert.equal(draw().caps.length, 0);
  assert.equal(draw().summary.allies.blocked.length, 1);
});
test("small maps use their own spawn positions even without editor access", () => {
  const { frame } = fixture("carentan", "skirmish");
  frame.battlefield.mode_hqs = {
    allies: [
      [-500, 200],
      [-500, -200],
    ],
    axis: [
      [500, 200],
      [500, -200],
    ],
  };
  const b = battlefield(frame, null, null, "allies");
  assert.equal(b.hqs.length, 4);
  assert.equal(b.caps.length, 0);
  assert.equal(b.shapes.length, 0);
  assert.equal(b.state, null);
});

test("every map resolves all five named sectors without using the display order", () => {
  for (const area of [...maps.hll, ...maps.hllv]) {
    const { draw, frame } = fixture(area.id);
    const candidates = draw().caps;
    assert.equal(candidates.length, 5, area.id);
    assert.deepEqual(
      candidates.map((group) => group.group.length),
      area.id === "wdev_g" ? [1, 2, 2, 2, 1] : [3, 3, 3, 3, 3],
      area.id
    );
    frame.battlefield.configured = candidates
      .map((group) => group.group[0].name)
      .reverse();
    assert.equal(draw().known, 5, area.id);
  }
});

test("layer labels match all UI languages", () => {
  for (const language of ["de", "fr"])
    assert.deepEqual(
      Object.keys(boardCopy[language]).sort(),
      Object.keys(boardCopy.en).sort()
    );
});

test("All combines the protected HQs without duplicating other rules or alerts", () => {
  for (const area of [...maps.hll, ...maps.hllv]) {
    const { frame, activity, config, draw } = fixture(area.id);
    const zones = config.maps[area.id];
    zones.push(hqZone(zones, area, "allies", 1));
    for (const side of ["axis", "allies"]) {
      const both = battlefield(frame, { config }, activity, side, { showBothHQs: true });
      const single = draw(side);
      assert.deepEqual(both.summary, single.summary);
      assert.equal(both.shapes.length, single.shapes.length + 1);
      const hqs = both.shapes.filter((s) => s.hqOwner);
      assert.deepEqual(hqs.map((s) => s.hqOwner).sort(), ["allies", "axis"]);
      assert.ok(hqs.every((s) => s.buffer > 0));
      assert.equal(single.shapes.filter((s) => s.hqOwner).length, 1);
      assert.equal(single.shapes.find((s) => s.hqOwner).hqOwner, side);
    }
    zones.pop();
    const partial = battlefield(frame, { config }, activity, "axis", { showBothHQs: true });
    assert.deepEqual(partial.shapes.filter((s) => s.hqOwner).map((s) => s.hqOwner), ["axis"]);
    activity.seeding = true;
    assert.equal(battlefield(frame, { config }, activity, "axis", { showBothHQs: true }).shapes.length, 0);
  }
});

test("Khe Sanh keeps US HQ 2 visible when Drop Zone opens at 1:4", () => {
  const { frame, activity, config } = fixture("wdev_g");
  const area = frame.battlefield.area;
  const settings = { config, objectives: { wdev_g: { allies: { "Drop Zone": 2 } } } };
  config.maps.wdev_g.push({ ...hqZone([], area, "allies", 2), dynamic_hq: true });
  const us = () => battlefield(frame, settings, activity, "allies");
  const north = () => battlefield(frame, settings, activity, "axis");
  assert.equal(us().hqProtection[0].status, "hqProtected");
  assert.equal(us().hqProtection[0].owner, "allies");
  frame.battlefield.scores = activity.scores = [1, 4];
  assert.equal(us().hqProtection[0].status, "hqProtected");
  assert.equal(us().hqProtection[0].awaitingObjective, true);
  assert.ok(us().shapes.some((s) => s.hqOwner === "allies" && s.buffer > 0));
  activity.objectives.allies = "Drop Zone";
  assert.equal(us().hqProtection[0].awaitingObjective, false);
  assert.equal(us().hqProtection[0].status, "hqOpen");
  assert.equal(us().shapes.some((s) => s.hqOwner), false);
  assert.equal(north().hqProtection[0].status, "hqProtected");
  assert.equal(north().hqProtection[0].owner, "axis");
  frame.battlefield.scores = activity.scores = [2, 3];
  assert.equal(us().hqProtection[0].status, "hqProtected");
  assert.equal(us().shapes.find((s) => s.hqOwner).hqOwner, "allies");
});
