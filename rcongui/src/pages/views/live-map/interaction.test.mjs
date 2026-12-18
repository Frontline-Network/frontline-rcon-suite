import assert from "node:assert/strict";
import test from "node:test";
import {
  zoomCamera,
  wheelZoomFactor,
  playableView,
  fullView,
  fitCamera,
  sectorCamera,
  sectorSpan,
} from "./interaction.mjs";

test("the fitted view leaves a slim edge and keeps the original map centre", () => {
  const khe = playableView({ x1: 0, x2: 10000, y1: 3000, y2: 7000 });
  const north = playableView({ x1: 2000, x2: 8000, y1: 0, y2: 10000 });
  assert.deepEqual(khe, { x: 0, y: 285, width: 1000, height: 430 });
  assert.deepEqual(north, { x: 185, y: 0, width: 630, height: 1000 });
  assert.equal(playableView(null), fullView);
  assert.equal(playableView({}), fullView);
  for (const view of [khe, north, fullView]) {
    for (const scale of [1, 3, 8]) {
      for (const x of [-10, 10]) {
        const cam = fitCamera({ x, y: -x, scale }, view);
        for (const axis of ["x", "y"]) {
          const margin = view[axis] / 1000;
          assert.ok(cam[axis] <= margin);
          assert.ok(cam[axis] + scale >= 1 - margin - 1e-10);
        }
      }
    }
  }
});

test("external sectors follow zoom and pan and clip at both edges", () => {
  for (const horizontal of [true, false]) {
    const pan = horizontal ? { x: -0.5, y: -0.25 } : { x: -0.25, y: -0.5 };
    const bands = Array.from({ length: 5 }, (_, i) => {
      const start = i * 2000,
        end = start + 2000;
      return sectorSpan(
        { x1: start, y1: start, x2: end, y2: end },
        horizontal,
        { ...pan, scale: 2 },
        fullView
      );
    });
    assert.deepEqual(bands, [
      null,
      { start: 0, end: 0.3 },
      { start: 0.3, end: 0.7 },
      { start: 0.7, end: 1 },
      null,
    ]);
    assert.deepEqual(
      sectorSpan(
        { x1: 4000, y1: 4000, x2: 6000, y2: 6000 },
        horizontal,
        { x: -3.5, y: -3.5, scale: 8 },
        fullView
      ),
      { start: 0, end: 1 }
    );
  }
});

test("sector focus keeps the full unknown area visible in both views", () => {
  for (const b of [
    { x1: 0, x2: 10000, y1: 3000, y2: 7000 },
    { x1: 2000, x2: 8000, y1: 0, y2: 10000 },
  ]) {
    const horizontal = !b.x1;
    for (const view of [playableView(b), fullView]) {
      for (const start of [0, 4000, 8000]) {
        const rect = horizontal
          ? { ...b, x1: start, x2: start + 2000 }
          : { ...b, y1: start, y2: start + 2000 };
        const cam = sectorCamera({ rect }, view);
        assert.ok(cam.scale > 1);
        for (const axis of ["x", "y"]) {
          const margin = view[axis] / 1000;
          assert.ok(
            cam[axis] + (cam.scale * rect[axis + "1"]) / 10000 >= margin - 1e-10
          );
          assert.ok(
            cam[axis] + (cam.scale * rect[axis + "2"]) / 10000 <=
              1 - margin + 1e-10
          );
        }
      }
    }
  }
});

test("zoom keeps the pointed-to world position fixed, including at limits", () => {
  const camera = { x: -0.3, y: 0.2, scale: 2 };
  const anchor = { x: 0.7, y: 0.35 };
  for (const factor of [0.001, 0.5, 1.3, 100]) {
    const next = zoomCamera(camera, factor, anchor);
    assert.ok(next.scale >= 1 && next.scale <= 8);
    for (const axis of ["x", "y"]) {
      const before = (anchor[axis] - camera[axis]) / camera.scale;
      const after = (anchor[axis] - next[axis]) / next.scale;
      assert.ok(Math.abs(before - after) < 1e-12);
    }
  }
});

test("zoom buttons stay centered and wheel modes are normalized and bounded", () => {
  assert.deepEqual(zoomCamera({ x: 0, y: 0, scale: 1 }, 2), {
    x: -0.5,
    y: -0.5,
    scale: 2,
  });
  assert.equal(wheelZoomFactor(0), 1);
  assert.ok(wheelZoomFactor(-120) > 1);
  assert.ok(wheelZoomFactor(120) < 1);
  assert.equal(wheelZoomFactor(3, 1), wheelZoomFactor(48));
  assert.equal(wheelZoomFactor(0.5, 2, 800), wheelZoomFactor(400));
  assert.equal(wheelZoomFactor(-10000), wheelZoomFactor(-600));
});
