import isEqual from "lodash/isEqual.js";
import { artillery, artilleryZone, coversArtillery } from "./artillery.mjs";
import { hqArea, hqSlots, hqZone } from "./headquarters.mjs";
import { opposite, validationError } from "./zones.mjs";

const owners = ["allies", "axis"];
export const frontlines = ["or", "score", "time", "and"];
export const protections = [
  "public",
  "competitive",
  "event",
  "permanent",
  "guns",
];

export function protectionDefaults(type) {
  const values = {
    action: type === "competitive" ? "observe" : "warn",
    grace_seconds: type === "public" ? 60 : 30,
    open_at: type === "competitive" ? ["4:1"] : [],
    open_after_minutes: type === "event" ? 15 : null,
  };
  if (type === "guns") return values;
  return {
    ...values,
    dynamic_hq: type === "public",
    buffer_m: type === "competitive" ? 0 : type === "event" ? 50 : 25,
  };
}

export function hqs(map) {
  return owners.flatMap((owner) =>
    hqSlots(map, owner).map((_, i) => [owner, i + 1])
  );
}

function slotIndex(zones, owner, number) {
  return zones.findIndex((z) => z.team === opposite[owner] && z.hq === number);
}

export const nodeRoles = ["sniper", "spotter"];

// Only change explicitly selected roles. Mixed layouts keep their other settings.
export function withNodeAccess(zone, overrides = {}) {
  if (!zone.hq || !Object.keys(overrides).length) return zone;
  const node_roles = nodeRoles.filter(
    (role) => overrides[role] ?? zone.node_roles?.includes(role)
  );
  const exempt_roles = (zone.exempt_roles || []).filter(
    (role) => !node_roles.includes(role)
  );
  if (isEqual(node_roles, zone.node_roles || [])) return zone;
  return { ...zone, node_roles, exempt_roles };
}

export function applyPreset(zones, map, slots, rules, nodeOverrides) {
  const result = [...zones];
  for (const [owner, number] of slots) {
    const index = slotIndex(result, owner, number);
    const zone = index < 0 ? hqZone(result, map, owner, number) : result[index];
    result[index < 0 ? result.length : index] = withNodeAccess(
      { ...zone, ...rules },
      nodeOverrides
    );
  }
  return result;
}

// An untouched kill option preserves per-HQ choices, including mixed layouts.
export function withHQKills(zones, enabled, nodeOverrides) {
  if (enabled === undefined && !Object.keys(nodeOverrides || {}).length)
    return zones;
  return zones.map((zone) => {
    if (!zone.hq) return zone;
    return withNodeAccess(
      enabled === undefined ? zone : { ...zone, punish_hq_kills: enabled },
      nodeOverrides
    );
  });
}

// Only replace the fields controlled by this preset. Always preserve
// custom positions and role exemptions.
export function buildProtection(
  config,
  targets,
  type,
  rules,
  title,
  onlyMissing = false,
  nodeOverrides
) {
  const maps = { ...config.maps };
  const affectedHQs = [];
  let added = 0,
    updated = 0;
  for (const map of targets) {
    const old = maps[map.id] || [];
    let next;
    if (type === "guns") {
      if (!artillery(map)) return { error: "noGuns", map };
      next = [...old];
      for (const owner of owners) {
        const index = next.findIndex((z) => coversArtillery(z, map, owner));
        if (index < 0)
          next.push({ ...artilleryZone(next, map, owner, title), ...rules });
        else if (!onlyMissing) next[index] = { ...next[index], ...rules };
      }
    } else {
      const slots = hqs(map).filter(
        ([owner, n]) => !onlyMissing || slotIndex(old, owner, n) < 0
      );
      next = applyPreset(old, map, slots, rules, nodeOverrides);
      affectedHQs.push(
        ...(onlyMissing ? next.slice(old.length) : next.filter((z) => z.hq))
      );
    }
    const error = next.length > 32 ? "zoneLimit" : validationError(next);
    if (error) return { error, map };
    added += next.length - old.length;
    old.forEach((zone, i) => {
      if (
        (!isEqual(zone.node_roles, next[i].node_roles) ||
          Object.entries(rules).some(
            ([k, v]) =>
              !isEqual(
                zone[k] ??
                  {
                    dynamic_hq: false,
                    open_after_minutes: null,
                    punish_hq_kills: false,
                  }[k],
                v
              )
          )) &&
        zone !== next[i]
      )
        updated++;
      else next[i] = zone;
    });
    maps[map.id] = next;
  }
  return { config: { ...config, maps }, added, updated, affectedHQs };
}

function sameArea(z, area) {
  return (
    isEqual(z.cells, area.cells) &&
    isEqual(z.rectangles, area.rectangles) &&
    isEqual(z.night_rectangle ?? null, area.night_rectangle ?? null)
  );
}

// A drawn position has meaning only on the source map. Standard locations
// instead follow the new team's HQ number or its actual gun emplacements.
export function templateLayout(item, source, map, gunTitle) {
  const { zones, sectors } = item;
  if (map.id === source.id) return { zones, sectors };
  const result = [];
  for (const zone of zones) {
    const owner = opposite[zone.team];
    let next;
    if (zone.hq && sameArea(zone, hqArea(source, owner, zone.hq))) {
      if (zone.hq > hqSlots(map, owner).length) continue;
      next = hqZone(result, map, owner, zone.hq);
    } else if (
      zone.kind === "artillery" &&
      owner !== "both" &&
      artillery(map) &&
      artillery(source) &&
      sameArea(zone, artilleryZone([], source, owner, gunTitle))
    ) {
      next = artilleryZone(result, map, owner, gunTitle);
    } else return null;
    const mapped = { ...zone, name: next.name, rectangles: next.rectangles };
    if (zone.hq) mapped.night_rectangle = next.night_rectangle;
    result.push(mapped);
  }
  // Do not silently omit the third HQ when copying Khe Sanh to a larger map.
  for (const owner of owners) {
    const sourceSlots = hqSlots(source, owner).length;
    if (sourceSlots >= hqSlots(map, owner).length) continue;
    const side = result.filter((z) => z.hq && z.team === opposite[owner]);
    if (side.length !== sourceSlots) continue;
    const rules = (z) =>
      Object.fromEntries(
        Object.entries(z).filter(
          ([k]) =>
            !["name", "hq", "cells", "rectangles", "night_rectangle"].includes(
              k
            )
        )
      );
    if (!side.every((z) => isEqual(rules(z), rules(side[0])))) return null;
    result.push({ ...hqZone(result, map, owner, 3), ...rules(side[0]) });
  }
  if (!result.length && !sectors) return null;
  return { zones: result, sectors };
}

export function applyTemplate(config, item, source, targets, gunTitle) {
  const maps = { ...config.maps },
    sector_presets = { ...config.sector_presets };
  for (const m of targets) {
    const layout = templateLayout(item, source, m, gunTitle);
    if (!layout) return null;
    if (layout.zones.length) maps[m.id] = layout.zones;
    else delete maps[m.id];
    if (layout.sectors) sector_presets[m.id] = layout.sectors;
    else delete sector_presets[m.id];
  }
  return { ...config, maps, sector_presets };
}

// Derive labels from the effective draft so editing, discard and reload
// never leave a stale preset name over unrelated rules.
export function mapPresets(config, map, maps, gunTitle) {
  const zones = config.maps[map.id] || [];
  const sectors = config.sector_presets?.[map.id] || null;
  const labels = [];
  if (!zones.length && !sectors) return labels;
  for (const item of config.templates || []) {
    const source = maps.find((m) => m.id === item.map_id);
    if (!source || !isEqual(item.sectors, sectors)) continue;
    const layout = templateLayout(item, source, map, gunTitle);
    if (layout && isEqual(layout.zones, zones)) {
      labels.push({ name: item.name });
      break;
    }
  }
  if (sectors) labels.push({ key: sectors.mode });
  const bases = zones.filter((z) => z.hq);
  if (bases.length) {
    const kind = (z) =>
      z.dynamic_hq
        ? "public"
        : z.open_after_minutes != null && !z.open_at.length
        ? "event"
        : z.open_after_minutes == null && z.open_at.length
        ? "competitive"
        : z.open_after_minutes == null && !z.open_at.length
        ? "permanent"
        : "hqs";
    const key = kind(bases[0]);
    labels.push({
      key:
        bases.length === hqs(map).length && bases.every((z) => kind(z) === key)
          ? key
          : "hqs",
    });
  }
  if (
    artillery(map) &&
    owners.every((owner) => zones.some((z) => coversArtillery(z, map, owner)))
  )
    labels.push({ key: "guns" });
  return labels;
}

export function presetTitle(t, key) {
  return t(frontlines.includes(key) ? "frontline." + key : key);
}
