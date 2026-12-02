const assert = require("node:assert/strict");
const { test } = require("node:test");
const { source } = require("./helpers/source.cjs");
const { policy } = require("./helpers/fixtures.cjs");
const { buildPolicies, applyBuild } = source("lib/build.ts");
const { autoMapHeaders } = source("lib/normalize.ts");

const mapping = autoMapHeaders(["Customer Name", "Mobile No", "Email", "Policy No", "Insurance Company", "Policy Type", "Start Date", "Expiry Date", "Premium"]);
const options = { mapping, fileName: "fictional.csv", sheetName: "Policies", defaultInsurer: "", defaultType: "", existing: [] };
const row = (rowNumber, overrides = {}) => ({
  rowNumber,
  values: {
    "Customer Name": "Fictional Customer",
    "Mobile No": "+91 9000000101",
    Email: "customer@example.test",
    "Policy No": "TEST-0001",
    "Insurance Company": "HDFC ERGO",
    "Policy Type": "Two Wheeler",
    "Start Date": "19/11/2025",
    "Expiry Date": "19/11/2026",
    Premium: "Rs. 1,000/-",
    ...overrides,
  },
});

test("build preserves required mapping, rejection reasons, and source row numbers", () => {
  const missing = buildPolicies([row(2)], { ...options, mapping: {} });
  assert.deepEqual(missing.missingRequired, ["customerName", "policyNumber", "expiryDate"]);
  assert.deepEqual(missing.fresh, []);
  const built = buildPolicies([
    row(2),
    row(3, { "Customer Name": "" }),
    row(4, { "Policy No": "" }),
    row(5, { "Expiry Date": "31/02/2026" }),
    row(6, { "Expiry Date": "" }),
  ], options);
  assert.equal(built.fresh.length, 1);
  assert.deepEqual(built.rejected.map(({ rowNumber, reason }) => ({ rowNumber, reason })), [
    { rowNumber: 3, reason: "Missing customer name" },
    { rowNumber: 4, reason: "Missing policy number" },
    { rowNumber: 5, reason: 'Unreadable expiry date "31/02/2026"' },
    { rowNumber: 6, reason: "Missing expiry date" },
  ]);
  const record = built.fresh[0];
  assert.equal(record.sourceRow, 2);
  assert.equal(record.sourceFile, "fictional.csv");
  assert.equal(record.phone, "9000000101");
  assert.equal(record.policyType, "Motor");
  assert.equal(record.premium, 1000);
  assert.equal(record.followUp, "pending");
});

test("repeated policies keep newest expiry and preserve the first record on equal expiry", () => {
  const built = buildPolicies([
    row(2),
    row(3, { "Expiry Date": "19/11/2027", Premium: "2000" }),
    row(4, { "Expiry Date": "19/11/2027", Premium: "3000" }),
    row(5, { "Insurance Company": "Tata AIG" }),
  ], options);
  assert.equal(built.repeatedInFile, 2);
  assert.equal(built.fresh.length, 2);
  assert.equal(built.fresh[0].premium, 2000);
  assert.equal(built.fresh[0].sourceRow, 3);
  assert.equal(built.fresh[1].insurer, "Tata AIG");
});

test("existing insurer spelling and fallback fields are retained", () => {
  const existing = policy({ insurer: "HDFC ERGO" });
  const built = buildPolicies([row(2, { "Insurance Company": "hdfc ergo" })], { ...options, existing: [existing] });
  assert.equal(built.matches.length, 1);
  assert.equal(built.matches[0].incoming.insurer, "HDFC ERGO");
  const fallback = buildPolicies([row(2, { "Insurance Company": "", "Policy Type": "" })], { ...options, defaultInsurer: "Tata AIG", defaultType: "Mediclaim" });
  assert.equal(fallback.fresh[0].insurer, "Tata AIG");
  assert.equal(fallback.fresh[0].policyType, "Health");
});

test("update keeps IDs and notes, merges only populated fields, and resets new-term follow-up", () => {
  const existing = policy({ followUp: "interested", note: "Keep this follow-up note", premium: 2000 });
  const built = buildPolicies([row(2, { "Expiry Date": "19/11/2027", "Mobile No": "", Email: "", Premium: "" })], { ...options, existing: [existing] });
  const outcome = applyBuild([existing], built, "update", options.fileName, options.sheetName);
  assert.equal(outcome.record.updated, 1);
  assert.equal(outcome.record.unchanged, 0);
  const merged = outcome.policies[0];
  assert.equal(merged.id, existing.id);
  assert.equal(merged.phone, existing.phone);
  assert.equal(merged.email, existing.email);
  assert.equal(merged.premium, 2000);
  assert.equal(merged.note, existing.note);
  assert.equal(merged.followUp, "pending");
  assert.equal(merged.importId, outcome.record.id);
  assert.equal(merged.sourceFile, options.fileName);
});

test("skip and unchanged reimports preserve the original record and provenance", () => {
  const existing = policy({ followUp: "contacted", importedAt: "2026-01-01", importId: "original-import" });
  const built = buildPolicies([row(2)], { ...options, existing: [existing] });
  for (const mode of ["skip", "update"]) {
    const outcome = applyBuild([existing], built, mode, "reimport.csv", "Updated");
    assert.equal(outcome.policies[0], existing);
    assert.equal(outcome.record.updated, 0);
    assert.equal(outcome.record.unchanged, 1);
    assert.equal(outcome.policies[0].followUp, "contacted");
  }
});

test("fresh records precede existing records and share the new import identifier", () => {
  const existing = policy();
  const built = buildPolicies([row(2, { "Policy No": "TEST-NEW" })], { ...options, existing: [existing] });
  const outcome = applyBuild([existing], built, "update", options.fileName, options.sheetName);
  assert.equal(outcome.record.added, 1);
  assert.equal(outcome.policies[0].policyNumber, "TEST-NEW");
  assert.equal(outcome.policies[0].importId, outcome.record.id);
  assert.equal(outcome.policies[1], existing);
});
