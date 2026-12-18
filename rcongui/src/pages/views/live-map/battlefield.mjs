import { captureMarkers } from "../../settings/maps/geofences/capture-markers.mjs";
import {
  hqSlots,
  displayedZone,
  liveZones,
} from "../../settings/maps/geofences/headquarters.mjs";
import {
  sectorGrid,
  sectorPlan,
  previewSectors,
} from "../../settings/maps/geofences/sectors.mjs";
import { previewPlayers } from "../../settings/maps/geofences/features.mjs";
import {
  scores,
  restricted,
  opposite,
  cellBox,
} from "../../settings/maps/geofences/zones.mjs";

const canonical = (name) =>
  String(name)
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
const free = { mode: "score", near: { scores }, far: { scores } };

// Count plotted players, not capture weight or people inside the cap radius.
export function sectorCounts(players, bands) {
  const counts = bands.map(() => ({ allies: 0, axis: 0 }));
  for (const { team, map_position: p } of players) {
    if (!p || (team !== "allies" && team !== "axis")) continue;
    const x = p.x * 10000,
      y = p.y * 10000;
    const i = bands.findIndex(
      ({ rect: r }) => x >= r.x1 && x < r.x2 && y >= r.y1 && y < r.y2
    );
    if (i !== -1) counts[i][team]++;
  }
  return counts;
}

export function roundMatches(frame, activity) {
  const b = frame?.battlefield;
  return !!(
    b &&
    activity &&
    frame.quality?.round_confirmed &&
    !frame.stale &&
    frame.map?.map?.id?.toLowerCase() === b.area?.id &&
    frame.map.id === activity.layer &&
    b.mode === activity.game_mode &&
    Number.isFinite(frame.round_start) &&
    frame.round_start === activity.start &&
    b.scores?.length === 2 &&
    b.scores.every((n, i) => n === activity.scores?.[i])
  );
}

function resolveCaps(map, night, configured, objectives, plan) {
  const markers = captureMarkers(map, night);
  const groups = Array.from({ length: 5 }, () => []);
  for (const point of markers) {
    const index = Math.floor((plan.horizontal ? point.left : point.top) / 20);
    groups[index]?.push(point);
  }
  // An index, a score change and player density never identify a cap.
  // Require a bijection between configured names and physical sectors.
  const names = new Set((configured || []).map(canonical));
  const chosen = groups.map((group) =>
    group.filter((p) => names.has(canonical(p.name)))
  );
  const full =
    names.size === 5 &&
    chosen.every((hits) => hits.length === 1) &&
    new Set(chosen.map(([p]) => canonical(p.name))).size === 5;
  const first = ["LEFT_TO_RIGHT", "TOP_TO_BOTTOM"].includes(map.direction)
    ? "allies"
    : "axis";
  return groups.map((group, i) => {
    const owner = i === 0 ? first : i === 4 ? opposite[first] : null;
    const manual = owner && objectives?.[owner];
    const confirmed =
      manual && group.find((p) => canonical(p.name) === canonical(manual));
    const point =
      confirmed || (group.length === 1 ? group[0] : full ? chosen[i][0] : null);
    const source =
      group.length === 1
        ? "fixed"
        : confirmed
        ? "confirmed"
        : point
        ? "configured"
        : "unknown";
    return { ...plan.bands[i], group, point, source };
  });
}

// A collector can briefly omit the round summary. Retain only the physical
// layout of this exact layer, never the previous round's score or objectives.
export function withMapGeometry(frame, previous) {
  const b = previous?.battlefield;
  if (
    !frame ||
    frame.battlefield ||
    !b?.area ||
    !frame.map?.id ||
    frame.map.id !== previous.map?.id ||
    frame.map.map?.id?.toLowerCase() !== b.area.id ||
    frame.server_number !== previous.server_number ||
    frame.game !== previous.game ||
    (frame.map.game_mode && frame.map.game_mode !== b.mode)
  )
    return frame;
  return {
    ...frame,
    battlefield: { area: b.area, mode: b.mode, mode_hqs: b.mode_hqs },
  };
}

export function battlefield(
  frame,
  settings,
  activity,
  side,
  { role, showBothHQs = false, fresh = true } = {}
) {
  const b = frame?.battlefield;
  if (
    !b?.area?.id ||
    !frame.map?.id ||
    frame.map.map?.id?.toLowerCase() !== b.area.id ||
    (frame.map.game_mode && frame.map.game_mode !== b.mode)
  )
    return null;
  const ready = Boolean(
    fresh &&
      frame.quality?.round_confirmed &&
      !frame.stale &&
      Array.isArray(b.scores) &&
      b.scores.length === 2 &&
      b.scores.every((n) => Number.isInteger(n) && n >= 0) &&
      (b.mode !== "warfare" || scores.includes(b.scores.join(":")))
  );
  const synced = ready && roundMatches(frame, activity);
  const data = synced ? activity : null;
  const warfare = b.mode === "warfare";
  const small = ["skirmish", "phased", "majority"].includes(b.mode);
  const map = { ...b.area, small, mode_hqs: b.mode_hqs ?? data?.mode_hqs };
  const night =
    frame.map.environment === "night" ||
    frame.map.id.toLowerCase().endsWith("_night");
  const config = settings?.config;
  const state = !config
    ? null
    : !config.enabled
    ? "off"
    : !synced
    ? "waiting"
    : data.seeding
    ? "seeding"
    : config.dry_run
    ? "dry"
    : "on";
  const usable = state === "on" || state === "dry";
  const preset = usable && !small ? config.sector_presets?.[map.id] : null;
  const zones = usable ? liveZones(config.maps[map.id] || [], map, b.mode) : [];
  const own = (team) =>
    ready
      ? (team === "allies" ? b.scores : [...b.scores].reverse()).join(":")
      : null;
  const plan = sectorPlan(
    map,
    preset,
    "allies",
    own("allies"),
    data?.elapsed,
    warfare
  );
  const control =
    warfare &&
    ready &&
    (plan || sectorPlan(map, free, "allies", own("allies"), 0));
  const caps = control
    ? resolveCaps(map, night, b.configured, data?.objectives, control)
    : [];
  const summary = {};
  const hqProtection = [];
  for (const team of ["allies", "axis"]) {
    const owner = opposite[team],
      score = own(team);
    const slot =
      settings?.objectives?.[map.id]?.[owner]?.[data?.objectives?.[owner]];
    const relevant = zones.filter(
      (z) => [team, "both"].includes(z.team) && !z.exempt_roles?.includes(role)
    );
    const pending = (z) => z.dynamic_hq && score === "4:1" && slot == null;
    const blocked = [];
    for (const zone of relevant) {
      const uncertain = pending(zone);
      const active =
        !uncertain &&
        restricted(zone, team, score, {
          role,
          minute: data?.elapsed,
          slot,
        });
      const z = displayedZone(zone, night);
      if (active) blocked.push(z);
      // A rule addresses the visitor. The protected HQ belongs to the
      // opposite team, including when a last objective opens that HQ.
      if (z.hq && (showBothHQs || owner === side)) {
        hqProtection.push({
          zone: z,
          owner,
          status: uncertain ? "hqPaused" : active ? "hqProtected" : "hqOpen",
        });
      }
    }
    const area = plan?.[team]?.blocked;
    const shapes = blocked.flatMap((z) =>
      [...z.rectangles, ...z.cells.map(cellBox)].map((rect) => ({
        rect,
        name: z.name,
        hqOwner: z.hq ? owner : null,
        buffer: z.hq ? ((z.buffer_m || 0) * 10000) / map.width_m : 0,
      }))
    );
    if (area) shapes.unshift({ rect: area, buffer: 0 });
    const observations = shapes.length
      ? previewPlayers(
          frame.players,
          map,
          [
            ...zones.map((z) => displayedZone(z, night)),
            ...previewSectors(plan, team, score, null).map((z) => ({
              ...z,
              name: "",
            })),
          ],
          team,
          score,
          { minute: data.elapsed, slot }
        ).filter((p) => p.zone != null)
      : [];
    summary[team] = {
      observations,
      range: plan?.[team]?.range,
      blocked,
      shapes,
      uncertain: relevant.some(pending),
      count: frame.players.filter((p) => p.team === team).length,
    };
  }
  const hqs =
    small && !map.mode_hqs
      ? []
      : ["allies", "axis"].flatMap((team) =>
          hqSlots(map, team, night).map(([x, y], i) => ({
            team,
            slot: i + 1,
            x: 500 + (x * 1000) / map.width_m,
            y: 500 + (y * 1000) / map.width_m,
          }))
        );
  return {
    mode: b.mode,
    ready,
    scores: ready ? b.scores : null,
    remaining: ready ? b.remaining : null,
    sectors: caps.length ? caps : plan?.bands ?? sectorGrid(map).bands,
    map,
    night,
    small,
    caps,
    hqs,
    side,
    state,
    summary,
    plan,
    data,
    shapes: [
      ...summary[side].shapes.filter((shape) => !shape.hqOwner),
      ...["allies", "axis"].flatMap((visitor) =>
        summary[visitor].shapes.filter(
          (shape) => shape.hqOwner && (showBothHQs || shape.hqOwner === side)
        )
      ),
    ],
    hqProtection,
    known: caps.filter((c) => c.point).length,
  };
}
