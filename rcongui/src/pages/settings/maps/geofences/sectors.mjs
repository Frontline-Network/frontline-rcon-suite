import { columns, scores } from "./zones.mjs";

export const sectorColors = { allies: "#1969b0", axis: "#a54315", both: "#08774f" };

export const defaultSectors = {
  mode: "or",
  near: { minute: 10, scores: ["3:2", "4:1"] },
  far: { minute: 20, scores: ["4:1"] },
  action: "warn",
  grace_seconds: 60,
};

export function validMinute(value) {
  return Number.isInteger(value) && value >= 1 && value <= 180;
}

export function sectorError({ mode, near, far, grace_seconds }) {
  if (mode !== "score") {
    if ([near, far].some((s) => !validMinute(s.minute))) return "minuteError";
    if (near.minute > far.minute) return "sectorTimeOrder";
  }
  if (mode !== "time") {
    if (!near.scores.length || !far.scores.length) return "sectorNeedScore";
    if (far.scores.some((s) => !near.scores.includes(s)))
      return "sectorScoreOrder";
  }
  if (
    !Number.isInteger(grace_seconds) ||
    grace_seconds < 10 ||
    grace_seconds > 300
  )
    return "graceError";
  return null;
}

function released(stage, mode, score, minute) {
  const match = stage.scores.includes(score);
  if (mode === "score") return match;
  if (minute == null) return true;
  const reached = minute >= stage.minute;
  if (mode === "time") return reached;
  return mode === "and" ? match && reached : match || reached;
}

// The physical grid is independent of scores, access rules and capture mode.
export function sectorGrid(map) {
  const horizontal = map.orientation === "horizontal";
  const bounds = map.small
    ? { x1: 0, y1: 0, x2: 10000, y2: 10000 }
    : map.playable;
  const range = (start, end) =>
    horizontal
      ? columns[start * 2] + "–" + columns[end * 2 - 1]
      : start * 2 + 1 + "–" + end * 2;
  function rect(start, end) {
    return horizontal
      ? { ...bounds, x1: start * 2000, x2: end * 2000 }
      : { ...bounds, y1: start * 2000, y2: end * 2000 };
  }
  const bands = Array.from({ length: 5 }, (_, i) => ({
    range: range(i, i + 1),
    rect: rect(i, i + 1),
  }));
  return { horizontal, range, rect, bands };
}

// All intervals are half-open, in physical order from west or north.
export function sectorPlan(map, preset, team, score, minute, warfare = true) {
  if (!preset || !score || !map.direction || map.small) return null;
  if (warfare && !scores.includes(score)) return null;
  const { horizontal, range, rect, bands: grid } = sectorGrid(map);
  const first = ["LEFT_TO_RIGHT", "TOP_TO_BOTTOM"].includes(map.direction)
    ? "allies"
    : "axis";
  const reverse = score.split(":").reverse().join(":");
  function access(side) {
    const own = side === team ? score : reverse;
    const count = released(preset.far, preset.mode, own, minute)
      ? 5
      : released(preset.near, preset.mode, own, minute)
      ? 4
      : 3;
    const start = side === first ? 0 : 5 - count;
    const end = start + count;
    return {
      start,
      end,
      range: range(start, end),
      points: warfare ? Number(own[0]) : 0,
      allowed: rect(start, end),
      blocked: count === 5 ? null : start ? rect(0, start) : rect(end, 5),
    };
  }
  const allies = access("allies"),
    axis = access("axis");
  const last = first === "allies" ? "axis" : "allies";
  const sides = { allies, axis };
  const sharedStart = Math.max(allies.start, axis.start);
  const sharedEnd = Math.min(allies.end, axis.end);
  const bands = grid.map((band, i) => ({
    ...band,
    access: i < sharedStart ? first : i >= sharedEnd ? last : "both",
    owner:
      i < sides[first].points
        ? first
        : i >= 5 - sides[last].points
        ? last
        : null,
  }));
  return {
    allies,
    axis,
    bands,
    horizontal,
    shared: range(sharedStart, sharedEnd),
    control: warfare
      ? [
          { side: first, range: range(0, sides[first].points) },
          ...(sides[first].points + sides[last].points < 5
            ? [
                {
                  side: null,
                  range: range(sides[first].points, 5 - sides[last].points),
                },
              ]
            : []),
          { side: last, range: range(5 - sides[last].points, 5) },
        ]
      : [],
  };
}

export function previewSectors(plan, team, score, name) {
  if (!plan) return [];
  const { allowed, blocked } = plan[team];
  const base = { name, team, cells: [] };
  const result = [{ ...base, open_at: [score], rectangles: [allowed] }];
  if (blocked) result.push({ ...base, open_at: [], rectangles: [blocked] });
  return result;
}

export function updateSectors(current, maps, preset) {
  const next = { ...current };
  for (const { id } of maps) {
    if (preset) next[id] = preset;
    else delete next[id];
  }
  return next;
}
