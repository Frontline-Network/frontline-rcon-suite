export const scores = ["1:4", "2:3", "2:2", "3:2", "4:1"];
export const scale = 10000;
export const columns = "ABCDEFGHIJ";
export const labels = Array.from(
  { length: 100 },
  (_, i) => columns[i % 10] + (1 + Math.floor(i / 10))
);
export const opposite = { allies: "axis", axis: "allies", both: "both" };

export function uniqueName(zones, base) {
  const names = new Set(zones.map((z) => z.name.trim().toLowerCase()));
  for (let i = 1; ; i++) {
    const name = base.slice(0, 46) + " " + i;
    if (!names.has(name.toLowerCase())) return name;
  }
}

export function newZone(zones, base) {
  return {
    name: uniqueName(zones, base),
    team: "both",
    cells: [],
    rectangles: [],
    open_at: [],
    action: "warn",
    grace_seconds: 30,
  };
}

export function mirror(zone, horizontal, name) {
  return {
    ...zone,
    name,
    team: opposite[zone.team],
    cells: zone.cells.map((id) =>
      horizontal
        ? columns[9 - columns.indexOf(id[0])] + id.slice(1)
        : id[0] + (11 - Number(id.slice(1)))
    ),
    rectangles: zone.rectangles.map((r) =>
      horizontal
        ? { ...r, x1: scale - r.x2, x2: scale - r.x1 }
        : { ...r, y1: scale - r.y2, y2: scale - r.y1 }
    ),
  };
}

export function selectedArea(r) {
  return {
    left: r.x1 / 100 + "%",
    top: r.y1 / 100 + "%",
    width: (r.x2 - r.x1) / 100 + "%",
    height: (r.y2 - r.y1) / 100 + "%",
  };
}

export function indexOfPoint({ x, y }) {
  const index = (v) => Math.min(9, Math.floor(v / 1000));
  return index(y) * 10 + index(x);
}

export function draggedArea(a, b) {
  return {
    x1: Math.min(a.x, b.x),
    x2: Math.max(a.x, b.x),
    y1: Math.min(a.y, b.y),
    y2: Math.max(a.y, b.y),
  };
}

export function inside({ x, y }, { x1, y1, x2, y2 }) {
  return x >= x1 && x < x2 && y >= y1 && y < y2;
}

export function clipArea(r, bounds) {
  return {
    x1: Math.max(bounds.x1, r.x1),
    y1: Math.max(bounds.y1, r.y1),
    x2: Math.min(bounds.x2, r.x2),
    y2: Math.min(bounds.y2, r.y2),
  };
}

export function playableCell(id, bounds) {
  const { x1: x, y1: y } = cellBox(id);
  return inside({ x, y }, bounds);
}

export function cellBox(id) {
  const idx = labels.indexOf(id);
  const x1 = (idx % 10) * 1000,
    y1 = Math.floor(idx / 10) * 1000;
  return { x1, y1, x2: x1 + 1000, y2: y1 + 1000 };
}

export function simulationTarget(options, selected) {
  const names = Object.keys(options);
  if (names.length === 1) return names[0];
  return names.includes(selected) ? selected : "";
}

export function zoneAccess(z, team, score, { role, minute, slot } = {}) {
  if (![team, "both"].includes(z.team) || z.exempt_roles?.includes(role))
    return "free";
  const open = z.dynamic_hq
    ? score === "4:1" && slot != null && slot === z.hq
    : z.open_at.includes(score) ||
      (z.open_after_minutes != null &&
        (minute == null || minute >= z.open_after_minutes));
  if (open) return "free";
  return z.hq && z.node_roles?.includes(role) ? "nodeOnly" : "blocked";
}

export function restricted(z, team, score, context) {
  return zoneAccess(z, team, score, context) === "blocked";
}

export function validationError(zones) {
  const names = new Set();
  for (const z of zones) {
    const name = z.name.trim().toLowerCase();
    if (!name || names.has(name)) return "nameError";
    if (!z.cells.length && !z.rectangles.length) return "empty";
    if (
      z.open_after_minutes != null &&
      (!Number.isInteger(z.open_after_minutes) ||
        z.open_after_minutes < 1 ||
        z.open_after_minutes > 180)
    )
      return "minuteError";
    if (
      z.grace_seconds < 10 ||
      z.grace_seconds > 300 ||
      !Number.isInteger(z.grace_seconds)
    )
      return "graceError";
    names.add(name);
  }
  return null;
}
