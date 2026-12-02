const assert = require("node:assert/strict");
const { test } = require("node:test");
const { source } = require("./helpers/source.cjs");
const { policy } = require("./helpers/fixtures.cjs");
const { mergePolicyEdit } = source("lib/policyEdits.ts");

test("an untouched editor note preserves a drawer draft saved after the editor opened", () => {
  const original = policy({ note: "Earlier note" });
  const current = { ...original, note: "Latest autosaved note", followUp: "contacted" };
  const submitted = { ...original, customerName: "Edited Customer" };
  const merged = mergePolicyEdit(current, original, submitted);
  assert.equal(merged.note, "Latest autosaved note");
  assert.equal(merged.customerName, "Edited Customer");
  assert.equal(merged.followUp, "contacted");
  assert.equal(merged.id, original.id);
  assert.equal(merged.sourceFile, original.sourceFile);
});

test("explicit editor note/status changes win while a new expiry always restarts follow-up", () => {
  const original = policy({ note: "Old note", followUp: "interested" });
  const current = { ...original, note: "Autosaved note", followUp: "contacted" };
  const explicit = { ...original, note: "Edited in form", followUp: "lost" };
  assert.equal(mergePolicyEdit(current, original, explicit).note, "Edited in form");
  assert.equal(mergePolicyEdit(current, original, explicit).followUp, "lost");
  assert.equal(mergePolicyEdit(current, original, { ...explicit, expiryDate: "2027-12-01" }).followUp, "pending");
});

test("original note whitespace normalization is not mistaken for an explicit editor change", () => {
  const original = policy({ note: " Old note  " });
  const current = { ...original, note: "New drawer draft" };
  const submitted = { ...original, note: original.note.trim() };
  assert.equal(mergePolicyEdit(current, original, submitted).note, "New drawer draft");
});
