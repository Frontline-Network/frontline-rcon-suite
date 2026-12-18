export const fullView = { x: 0, y: 0, width: 1000, height: 1000 };

// Keep a slim margin at the playable edge for the outline and markers.
// The centred view keeps the zoom anchor and player tracking at (0.5, 0.5).
export function playableView(area) {
  if (!area) return fullView;
  const x = Math.max(0, Math.min(area.x1, 10000 - area.x2) / 10 - 15);
  const y = Math.max(0, Math.min(area.y1, 10000 - area.y2) / 10 - 15);
  if (!(x >= 0 && x < 500 && y >= 0 && y < 500) || (!x && !y)) return fullView;
  return { x, y, width: 1000 - 2 * x, height: 1000 - 2 * y };
}

// Project a physical sector onto the visible part of its external rail.
// The SVG translates *after* scaling and then applies its viewBox.
export function sectorSpan(rect, horizontal, camera, view) {
  const axis = horizontal ? "x" : "y";
  const size = horizontal ? view.width : view.height;
  const offset = camera[axis] * 1000 - view[axis];
  const edge = (v) =>
    Math.min(1, Math.max(0, ((v * camera.scale) / 10 + offset) / size));
  const start = edge(rect[axis + "1"]);
  const end = edge(rect[axis + "2"]);
  return end - start > 1e-9 ? { start, end } : null;
}

export function fitCamera(camera, view) {
  // Panning can still reveal the rest of the artwork, up to the image edges.
  const limit = (offset, margin) =>
    Math.min(margin / 1000, Math.max(1 - margin / 1000 - camera.scale, offset));
  return { ...camera, x: limit(camera.x, view.x), y: limit(camera.y, view.y) };
}

export function sectorCamera({ point, rect }, view) {
  const scale = point
    ? 3
    : Math.min(
        2.5,
        (9.8 * view.width) / (rect.x2 - rect.x1),
        (9.8 * view.height) / (rect.y2 - rect.y1)
      );
  const x = point ? point.left / 100 : (rect.x1 + rect.x2) / 20000;
  const y = point ? point.top / 100 : (rect.y1 + rect.y2) / 20000;
  return fitCamera({ x: 0.5 - scale * x, y: 0.5 - scale * y, scale }, view);
}

export function zoomCamera(camera, factor, anchor = { x: 0.5, y: 0.5 }) {
  const scale = Math.max(1, Math.min(8, camera.scale * factor));
  return {
    scale,
    x: anchor.x - ((anchor.x - camera.x) * scale) / camera.scale,
    y: anchor.y - ((anchor.y - camera.y) * scale) / camera.scale,
  };
}

export function wheelZoomFactor(delta, mode = 0, pageHeight = 800) {
  const pixels = delta * (mode === 1 ? 16 : mode === 2 ? pageHeight : 1);
  return Math.exp(-Math.max(-600, Math.min(600, pixels)) * 0.002);
}

// The root SVG matrix includes its letterboxing, CSS sizing and page scroll.
// Use root coordinates, never the transformed player/camera group's matrix.
export function pointerOnMap(svg, clientX, clientY) {
  const matrix = svg?.getScreenCTM();
  if (!matrix) return null;
  const point = svg.createSVGPoint();
  point.x = clientX;
  point.y = clientY;
  const local = point.matrixTransform(matrix.inverse());
  return { x: local.x / 1000, y: local.y / 1000 };
}
