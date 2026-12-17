import { capturePoints } from "./capture-points.mjs";
import { hqSlots } from "./headquarters.mjs";
import { indexOfPoint, labels, scale } from "./zones.mjs";

// Use the same world frame as zones and HQs, even for cropped artwork.
export function captureMarkers(map, night) {
  const percent = 100 / map.width_m;
  const markers = (capturePoints[map.id] ?? []).map(([name, x, y, radius]) => {
    const left = 50 + x * percent;
    const top = 50 + y * percent;
    const cell =
      labels[indexOfPoint({ x: (left * scale) / 100, y: (top * scale) / 100 })];
    return {
      name,
      left,
      top,
      r: radius * percent,
      cell,
      label: `${name} · ${cell} · R ${radius} m`,
    };
  });
  // Keep the label below its circle unless it would cover a neighbour or HQ.
  const occupied = markers.map(({ left, top, r }) => ({
    left,
    top,
    w: r,
    h: r,
  }));
  const horizontal = map.orientation === "horizontal";
  for (const owner of ["axis", "allies"]) {
    for (const [x, y] of hqSlots(map, owner, night)) {
      occupied.push({
        left: 50 + x * percent - (horizontal ? Math.sign(x) * 3 : 0),
        top: 50 + y * percent - (horizontal ? 0 : Math.sign(y) * 2),
        w: 4,
        h: 2,
      });
    }
  }
  // Place the bottom row first so labels can shift upwards together.
  for (const m of [...markers].sort((a, b) => b.top - a.top)) {
    // Half-height of one to three lines at the label's 14% width.
    const h = m.name.length > 28 ? 3.2 : m.name.length > 15 ? 2.2 : 1.3;
    const offset = m.r + h + 0.5;
    const overlaps = (y) =>
      occupied.some(
        (item) =>
          Math.abs(item.left - m.left) < item.w + 7 &&
          Math.abs(item.top - y) < item.h + h
      );
    m.above = overlaps(m.top + offset);
    occupied.push({
      left: m.left,
      top: m.top + (m.above ? -offset : offset),
      w: 7,
      h,
    });
  }
  return markers;
}
