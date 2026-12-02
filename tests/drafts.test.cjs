const assert = require("node:assert/strict");
const { test } = require("node:test");
const { source } = require("./helpers/source.cjs");
const { EMPTY_PROFILE, DEFAULT_SETTINGS, reconcileSavedDraft } = source("lib/settings.ts");

test("profile sync preserves fields edited after a save while accepting clean saved fields", () => {
  const baseline = { ...EMPTY_PROFILE, name: "Before", city: "Original city" };
  const draft = { ...baseline, city: "New draft city", specialities: ["Health"] };
  const saved = { ...baseline, name: "Saved name", photo: "data:image/jpeg;base64,photo" };
  const next = reconcileSavedDraft(draft, baseline, saved);
  assert.equal(next.name, "Saved name");
  assert.equal(next.city, "New draft city");
  assert.deepEqual(next.specialities, ["Health"]);
  assert.equal(next.photo, saved.photo);
  assert.equal(baseline.name, "Before");
});

test("theme synchronization never discards unsaved preferences", () => {
  const baseline = { ...DEFAULT_SETTINGS };
  const draft = { ...baseline, pageSize: 25, whatsappTemplate: "Custom draft" };
  const saved = { ...baseline, theme: "dark" };
  const next = reconcileSavedDraft(draft, baseline, saved);
  assert.equal(next.theme, "dark");
  assert.equal(next.pageSize, 25);
  assert.equal(next.whatsappTemplate, "Custom draft");
});

test("save completion adopts normalized fields without losing subsequent edits", () => {
  const submitted = { ...EMPTY_PROFILE, name: " Agent  ", city: "Original city" };
  const saved = { ...submitted, name: "Agent" };
  const typedWhileSaving = { ...submitted, city: "Typed during request" };
  const next = reconcileSavedDraft(typedWhileSaving, submitted, saved);
  assert.equal(next.name, "Agent");
  assert.equal(next.city, "Typed during request");
});
