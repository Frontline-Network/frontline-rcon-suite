import assert from "node:assert/strict";
import test from "node:test";
import {
  setupCopy,
  isProfileApproved,
  hasProfileContent,
} from "./setup-copy.mjs";

test("setup labels cover the same tasks in every supported language", () => {
  for (const copy of Object.values(setupCopy)) {
    assert.deepEqual(
      Object.keys(copy).sort(),
      Object.keys(setupCopy.en).sort()
    );
    assert.ok(
      Object.values(copy).every(
        (value) => typeof value === "string" && value.trim()
      )
    );
  }
});

test("legacy empty approval is never presented as a usable approved profile", () => {
  const profile = { version: 1, public_knowledge: [], internal_rules: [] };
  const settings = { profile, approved_by: "Admin", approved_digest: "legacy" };
  assert.equal(hasProfileContent(profile), false);
  assert.equal(isProfileApproved(profile, settings), false);
  assert.equal(isProfileApproved(null, settings), false);
});

test("drafts need explicit approval and edits require another review", () => {
  const profile = {
    version: 1,
    public_knowledge: [{ question: "Rules?", answer: "Website" }],
    internal_rules: [],
  };
  assert.equal(hasProfileContent(profile), true);
  assert.equal(isProfileApproved(profile, { profile }), false);
  const settings = {
    profile,
    approved_by: "Admin",
    approved_digest: "approved",
  };
  assert.equal(isProfileApproved(structuredClone(profile), settings), true);
  const edited = structuredClone(profile);
  edited.public_knowledge[0].answer = "Unreviewed change";
  assert.equal(isProfileApproved(edited, settings), false);
});
