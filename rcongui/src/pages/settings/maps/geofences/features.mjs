import { cellBox, inside, restricted, scale } from "./zones.mjs";

function contains(zone, x, y, padding) {
  if (zone.cells.some((cell) => inside({ x, y }, cellBox(cell)))) return true;
  if (!zone.hq) padding = 0;
  return zone.rectangles.some(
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
