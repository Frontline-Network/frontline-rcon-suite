import { cellBox, inside, restricted, scale, scores } from "./zones.mjs";
import { sampleAge, sampleIsStale } from "../../../views/live-map/polling.mjs";

export function currentGeofenceMap(maps, layer) {
  const id = layer?.map?.id;
  if (typeof id !== "string") return undefined;
  return maps.find((m) => m.id === id.toLowerCase());
}

export function livePreviewState(frame, data, mapId, score, clock) {
  if (frame?.enabled === false) return "collectorOff";
  if (
    !frame ||
    frame.stale ||
    sampleIsStale(sampleAge(frame, clock), frame.collector_interval)
  )
    return "noLive";
  const map = frame.map?.map;
  if (map?.id && map.id.toLowerCase() !== mapId) return "otherMap";
  if (
    !data?.layer ||
    data.layer !== frame.map?.id ||
    !Number.isFinite(data.start) ||
    frame.round_start !== data.start
  )
    return "waitingRound";
  if (!map?.id || !data.game_mode || frame.map.game_mode !== data.game_mode)
    return "waitingRound";
  if (!/^\d+:\d+$/.test(score)) return "noScore";
  if (data.game_mode === "warfare" && (!data.round || !scores.includes(score)))
    return "noScore";
  return "active";
}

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
          ((!z.exempt_roles?.length && !z.node_roles?.length) || p.role) &&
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
