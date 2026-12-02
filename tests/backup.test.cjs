const assert = require("node:assert/strict");
const { test } = require("node:test");
const { source } = require("./helpers/source.cjs");
const { policy } = require("./helpers/fixtures.cjs");
const { parseBackup, workspaceFromBackup } = source("lib/backup.ts");
const { DEFAULT_SETTINGS } = source("lib/settings.ts");

test("backup parsing retains policy, imports, profile and settings payloads", () => {
  const original = { app: "PolicyPulse", version: 2, policies: [policy()], imports: [{ id: "import-1" }], profile: { name: "Agent", onboarded: true }, settings: { theme: "dark", pageSize: 25 } };
  const backup = parseBackup(JSON.stringify(original));
  assert.deepEqual(backup, original);
  const restored = workspaceFromBackup(backup);
  assert.equal(restored.policies[0].note, "Call after lunch");
  assert.equal(restored.imports[0].id, "import-1");
  assert.equal(restored.profile.name, "Agent");
  assert.equal(restored.settings.theme, "dark");
  assert.equal(restored.settings.pageSize, 25);
});

test("legacy backups retain defaults and skip onboarding after restoration", () => {
  const restored = workspaceFromBackup(parseBackup(JSON.stringify({ app: "PolicyPulse", policies: [policy()] })));
  assert.deepEqual(restored.imports, []);
  assert.equal(restored.profile.onboarded, true);
  assert.deepEqual(restored.settings, DEFAULT_SETTINGS);
});

test("unrecognized, malformed and incomplete backups remain rejected", () => {
  for (const value of [null, [], {}, { app: "Other", policies: [] }, { app: "PolicyPulse", policies: [null] }, { app: "PolicyPulse", policies: [policy({ id: 1 })] }, { app: "PolicyPulse", policies: [policy({ expiryDate: "bad" })] }]) assert.throws(() => parseBackup(JSON.stringify(value)));
  assert.throws(() => parseBackup("not-json"));
  assert.deepEqual(parseBackup(JSON.stringify({ app: "PolicyPulse", policies: [] })).policies, []);
});
