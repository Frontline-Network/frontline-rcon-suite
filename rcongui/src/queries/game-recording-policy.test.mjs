import { test } from "node:test";
import assert from "node:assert/strict";
import { isRecordedGame, gameDetailStaleTime, gameDetailRefetchInterval } from "./game-recording-policy.mjs";
const query = data => ({ state: { data } });

test("an ended empty header is retried rather than treated as immutable", () => {
  const data = { end: "2026-12-09", result: null, player_stats: [] };
  assert.equal(isRecordedGame(data), false);
  assert.equal(gameDetailStaleTime(query(data)), 0);
  assert.equal(gameDetailRefetchInterval(query(data)), 5000);
});
test("explicit processing takes precedence over any partial score", () => {
  assert.equal(isRecordedGame({ recording_state: "processing", end: "now", result: { allied: 5, axis: 0 } }), false);
});
test("a legitimately empty completed round is final without endless polling", () => {
  const data = { recording_state: "complete", end: "now", result: { allied: 2, axis: 2 }, player_stats: [] };
  assert.equal(isRecordedGame(data), true);
  assert.equal(gameDetailRefetchInterval(query(data)), false);
  assert.equal(gameDetailStaleTime(query(data)), 60000);
});
test("completed legacy responses work while incomplete legacy ones keep polling", () => {
  assert.equal(isRecordedGame({ end: "now", result: { allied: 0, axis: 5 }, player_stats: [] }), true);
  assert.equal(isRecordedGame({ end: null, result: { allied: 0, axis: 5 } }), false);
});
test("initial errors are left to query retry and do not create an extra poll loop", () => {
  assert.equal(gameDetailRefetchInterval(query(undefined)), false);
});
