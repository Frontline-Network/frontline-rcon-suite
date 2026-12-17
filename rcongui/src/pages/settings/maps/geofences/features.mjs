import { cellBox, inside, restricted, scale } from "./zones.mjs";
import { hqZone } from "./headquarters.mjs";

export function applyPreset(zones, map, missing, preset) {
  const result = [...zones];
  for (const [owner, number] of missing) {
    const z = hqZone(result, map, owner, number);
    if (preset === "public")
      Object.assign(z, { dynamic_hq: true, grace_seconds: 60 });
    if (preset === "competitive")
      Object.assign(z, { buffer_m: 0, open_at: ["4:1"], action: "observe" });
    if (preset === "event")
      Object.assign(z, { buffer_m: 50, open_after_minutes: 15 });
    result.push(z);
  }
  return result;
}

function contains(zone, x, y, padding) {
  return [...zone.cells.map(cellBox), ...zone.rectangles].some(
    (r) =>
      x >= r.x1 - padding &&
      x < r.x2 + padding &&
      y >= r.y1 - padding &&
      y < r.y2 + padding
  );
}

// Display possible entries only. Actual movement checks and grace periods
// belong to the server's monitor, including when a draft differs from live.
export function previewPlayers(players, map, zones, team, score, context) {
  const unit = scale / map.width_m;
  const edge = 2 * unit;
  return players.flatMap((p) => {
    const v = p.position;
    if (
      p.team !== team ||
      !p.position_valid ||
      !v ||
      !Number.isFinite(v.x) ||
      !Number.isFinite(v.y) ||
      (!v.x && !v.y && !v.z)
    )
      return [];
    const x = scale / 2 + (v.x / 100) * unit,
      y = scale / 2 + (v.y / 100) * unit;
    if (!inside({ x, y }, map.playable)) return [];
    const home = zones.some(
      (z) =>
        z.hq && z.team !== team && contains(z, x, y, (z.buffer_m || 0) * unit)
    );
    const hit =
      !home &&
      zones.find(
        (z) =>
          restricted(z, team, score, { ...context, role: p.role }) &&
          (!z.exempt_roles?.length || p.role) &&
          [
            [x, y],
            [x - edge, y],
            [x + edge, y],
            [x, y - edge],
            [x, y + edge],
          ].every(([a, b]) => contains(z, a, b, (z.buffer_m || 0) * unit))
      );
    return [{ id: p.player_id, name: p.name, x, y, zone: hit?.name }];
  });
}
