import { hllSpawns, nightSpawns } from "./hll-spawns.mjs";
import { clipArea, newZone, opposite, scale, uniqueName } from "./zones.mjs";

// Warfare spawns in metres (X right, Y down), grouped in game HQ order.
// A–F match the project's live-maps/*-hq.svg markers. Khe Sanh
// uses the four BaseLineSectorSpawn roots on the v5 tactical image.
const spawns = {
  wdev_a: {
    allies: [
      [918, -424],
      [946, -11],
      [926, 450],
    ],
    axis: [
      [-925, -478],
      [-944, 1],
      [-941, 450],
    ],
  },
  wdev_b: {
    allies: [
      [-908, -267],
      [-899, 130],
      [-885, 505],
    ],
    axis: [
      [919, -452],
      [941, 20],
      [931, 419],
    ],
  },
  wdev_c: {
    allies: [
      [-414, 905],
      [-22, 905],
      [447, 909],
    ],
    axis: [
      [-499, -941],
      [-39, -933],
      [364, -945],
    ],
  },
  wdev_d: {
    allies: [
      [-930, -415],
      [-912, -54],
      [-944, 357],
    ],
    axis: [
      [939, -401],
      [941, 20],
      [931, 361],
    ],
  },
  wdev_e: {
    allies: [
      [-909, -432],
      [-917, -17],
      [-906, 390],
    ],
    axis: [
      [922, -408],
      [951, 42],
      [960, 367],
    ],
  },
  wdev_f: {
    allies: [
      [-398, 905],
      [-8, 905],
      [430, 929],
    ],
    axis: [
      [-377, -951],
      [-11, -928],
      [390, -936],
    ],
  },
  wdev_g: {
    allies: [
      [-919.38, -244.75],
      [-912.65, 234.95],
    ],
    axis: [
      [936.7, -273.5],
      [963.2, 177.15],
    ],
  },
};

export function hqSlots(map, owner, night = false) {
  if (map.mode_hqs) return map.mode_hqs[owner] ?? [];
  const layout =
    (night && nightSpawns[map.id]) || hllSpawns[map.id] || spawns[map.id];
  return layout?.[owner] ?? [];
}

export function liveZones(zones, map, gameMode) {
  if (gameMode === "warfare") return zones;
  return zones.flatMap((z) => {
    if (!z.hq) return [z];
    const fixed = { ...z, dynamic_hq: false };
    if (!map.mode_hqs) return [fixed];
    const owner = opposite[z.team];
    if (!hqSlots(map, owner)[z.hq - 1]) return [];
    return [{ ...fixed, ...hqArea(map, owner, z.hq) }];
  });
}

function spawnBox(map, [x, y]) {
  const project = (v) => Math.round((v / map.width_m + 0.5) * scale);
  return clipArea(
    {
      x1: project(x - 50),
      x2: project(x + 50),
      y1: project(y - 50),
      y2: project(y + 50),
    },
    map.playable
  );
}

export function hqArea(map, owner, number) {
  const day = hqSlots(map, owner)[number - 1];
  const night = hqSlots(map, owner, true)[number - 1];
  return {
    cells: [],
    rectangles: [spawnBox(map, day)],
    night_rectangle: day === night ? null : spawnBox(map, night),
  };
}

export function displayedZone(zone, night) {
  if (!night || !zone.night_rectangle) return zone;
  return {
    ...zone,
    rectangles: [zone.night_rectangle, ...zone.rectangles.slice(1)],
  };
}

export function hqZone(zones, map, owner, number) {
  const name = map[owner].toUpperCase() + " HQ " + number;
  return {
    ...newZone(zones, name),
    ...hqArea(map, owner, number),
    name: zones.some((z) => z.name.toLowerCase() === name.toLowerCase())
      ? uniqueName(zones, name)
      : name,
    hq: number,
    buffer_m: 25,
    punish_hq_kills: false,
    team: opposite[owner],
  };
}
