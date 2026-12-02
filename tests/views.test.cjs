const assert = require("node:assert/strict");
const { test } = require("node:test");
const { source } = require("./helpers/source.cjs");
const { TODAY, policy, portfolio, expiryIn } = require("./helpers/fixtures.cjs");
const { countRecordsByImport, filterPolicyRecords, filterRenewalQueue, matchesPolicySearch, summarizeRenewals } = source("lib/views.ts");
const { WORKSPACE_PAGES, showWorkspaceCreateActions } = source("lib/navigation.ts");
const { groupCustomers } = source("lib/analysis.ts");

const ids = (records) => records.map((record) => record.id);
const FILTERS = { search: "", insurer: "All insurers", policyType: "All types", status: "All statuses", followUp: "All follow-ups", sort: "urgent" };

test("shared search retains name, contact, numeric phone and policy matching", () => {
  const record = policy();
  for (const query of ["", "fictional", "example.test", "test-0001", "hdfc", "motor", "0000101", "900-000-0101"]) assert.equal(matchesPolicySearch(record, query), true);
  assert.equal(matchesPolicySearch(record, "missing"), false);
  assert.equal(matchesPolicySearch(record, "1-0"), false, "short digit searches must retain existing text matching");
});

test("record selectors retain filters, sorting, closure exclusion and stable input", () => {
  const records = portfolio();
  const filter = (overrides) => ids(filterPolicyRecords(records, { ...FILTERS, ...overrides }, TODAY));
  assert.deepEqual(filter({}), ["expired", "today", "day7", "day15", "day30", "day31", "lost", "renewed"]);
  assert.deepEqual(filter({ status: "Expired" }), ["expired"]);
  assert.deepEqual(filter({ status: "Renewed" }), ["renewed"]);
  assert.deepEqual(filter({ status: "Lost" }), ["lost"]);
  assert.deepEqual(filter({ insurer: "Tata AIG", followUp: "pending" }), ["day7", "day15"]);
  assert.deepEqual(filter({ policyType: "Life", sort: "premium" }), ["day31", "day30"]);
  assert.deepEqual(filter({ search: "  SECOND  " }), ["day7", "lost"]);
  assert.deepEqual(ids(records), ["expired", "today", "day7", "day15", "day30", "day31", "renewed", "lost"]);
});

test("renewal summaries preserve overlapping windows and queue order", () => {
  const summary = summarizeRenewals(portfolio(), TODAY);
  assert.deepEqual(summary.counts, { overdue: 1, "7": 2, "14": 2, "30": 4, "60": 5 });
  assert.equal(summary.urgentCount, 2);
  assert.deepEqual(ids(filterRenewalQueue(summary, "overdue", "", "All insurers")), ["expired"]);
  assert.deepEqual(ids(filterRenewalQueue(summary, "30", "", "All insurers")), ["today", "day7", "day15", "day30"]);
  assert.deepEqual(ids(filterRenewalQueue(summary, "30", "", "Tata AIG")), ["day7", "day15"]);
  assert.deepEqual(ids(filterRenewalQueue(summary, "60", "TEST-31", "All insurers")), ["day31"]);
});

test("date-sensitive record, queue and customer summaries advance across midnight", () => {
  const records = [policy({ expiryDate: expiryIn(0) })];
  const tomorrow = new Date(TODAY.getFullYear(), TODAY.getMonth(), TODAY.getDate() + 1);
  assert.equal(filterPolicyRecords(records, { ...FILTERS, status: "Expired" }, TODAY).length, 0);
  assert.equal(filterPolicyRecords(records, { ...FILTERS, status: "Expired" }, tomorrow).length, 1);
  assert.equal(summarizeRenewals(records, TODAY).counts["7"], 1);
  assert.equal(summarizeRenewals(records, tomorrow).counts.overdue, 1);
  assert.equal(groupCustomers(records, TODAY)[0].nextExpiry, expiryIn(0));
  assert.equal(groupCustomers(records, tomorrow)[0].nextExpiry, "");
});

test("import counts preserve the current last-import ownership semantics", () => {
  const counts = countRecordsByImport([policy({ importId: "a" }), policy({ id: "b", importId: "a" }), policy({ id: "c", importId: "b" }), policy({ id: "d", importId: "manual" })]);
  assert.deepEqual([...counts], [["a", 2], ["b", 1], ["manual", 1]]);
  assert.equal(counts.get("absent") ?? 0, 0);
});

test("all eight destinations remain and action placement avoids duplicate creation controls", () => {
  assert.equal(WORKSPACE_PAGES.length, 8);
  assert.ok(WORKSPACE_PAGES.includes("Analytics"));
  assert.ok(WORKSPACE_PAGES.includes("Business Analytics"));
  assert.ok(WORKSPACE_PAGES.includes("Renewal action center"));
  assert.equal(showWorkspaceCreateActions("Overview", false), true);
  assert.equal(showWorkspaceCreateActions("Policy records", false), true);
  assert.equal(showWorkspaceCreateActions("Customers", false), true);
  for (const page of WORKSPACE_PAGES) assert.equal(showWorkspaceCreateActions(page, true), false);
  for (const page of ["Import center", "Analytics", "Business Analytics", "Settings", "Renewal action center"]) assert.equal(showWorkspaceCreateActions(page, false), false);
});
