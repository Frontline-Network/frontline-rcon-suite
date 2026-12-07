import assert from "node:assert/strict";
import test from "node:test";
import { suggestedForumTags } from "./forum-tags.mjs";

test("matches existing multilingual tag names without inventing tag IDs", () => {
  assert.deepEqual(
    suggestedForumTags([
      { id: "1", name: "CHEAT VERDACHT" },
      { id: "2", name: "Réponse du joueur attendue" },
      { id: "3", name: "Prioritized admin review" },
      { id: "4", name: "Général" },
    ]),
    { cheating: "1", waiting_player: "2", priority_high: "3", default: "4" }
  );
  assert.deepEqual(
    suggestedForumTags([{ id: "5", name: "custom team tag" }]),
    {}
  );
  assert.deepEqual(suggestedForumTags(), {});
});
