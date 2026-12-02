const assert = require("node:assert/strict");
const { test } = require("node:test");
const { source } = require("./helpers/source.cjs");
const { TODAY, expiryIn, policy, portfolio, EMPTY_FILTERS } = require("./helpers/fixtures.cjs");
const {
  analyzeDataQuality, buildAnalyticsReport, buildInsights, computeStats, customerKey,
  daysLeft, filterAnalyticsPolicies, groupCustomers, isOpen, isValidISODate,
  rankPriorityRenewals, statusOf,
} = source("lib/analysis.ts");
const { buildBusinessAnalytics } = source("lib/businessAnalytics.ts");

const ids = (policies) => policies.map((item) => item.id);

test("renewal status boundaries and closed states remain exact", () => {
  for (const [days, expected] of [[-1, "Expired"], [0, "Expires Today"], [1, "Critical"], [5, "Critical"], [6, "Urgent"], [14, "Urgent"], [15, "Attention"], [30, "Attention"], [31, "Upcoming"]]) {
    const record = policy({ expiryDate: expiryIn(days) });
    assert.equal(daysLeft(record.expiryDate, TODAY), days);
    assert.equal(statusOf(record, TODAY), expected);
  }
  assert.equal(isOpen(policy({ followUp: "interested" })), true);
  assert.equal(isOpen(policy({ followUp: "renewed" })), false);
  assert.equal(isOpen(policy({ followUp: "lost" })), false);
  assert.equal(isValidISODate("2026-02-29"), false);
  assert.equal(isValidISODate("2024-02-29"), true);
});

test("priority ordering preserves urgency bands, premium points, state and ID tie-breakers", () => {
  const records = [
    policy({ id: "upcoming", expiryDate: expiryIn(31), premium: 1000000 }),
    policy({ id: "attention", expiryDate: expiryIn(30), premium: 0 }),
    policy({ id: "urgent", expiryDate: expiryIn(6), premium: 0 }),
    policy({ id: "critical", expiryDate: expiryIn(5), premium: 0 }),
    policy({ id: "expired", expiryDate: expiryIn(-1), premium: 0 }),
    policy({ id: "closed", expiryDate: expiryIn(-10), followUp: "renewed", premium: 1000000 }),
  ];
  assert.deepEqual(ids(rankPriorityRenewals(records, TODAY)), ["expired", "critical", "urgent", "attention", "upcoming"]);
  const equal = [
    policy({ id: "contacted", followUp: "contacted" }),
    policy({ id: "interested", followUp: "interested" }),
    policy({ id: "pending-b" }),
    policy({ id: "pending-a" }),
  ];
  assert.deepEqual(ids(rankPriorityRenewals(equal, TODAY)), ["pending-a", "pending-b", "interested", "contacted"]);
  assert.equal(records[0].id, "upcoming", "ranking must not mutate its input array");
});

test("customer identity retains phone, then email, then name fallbacks", (context) => {
  context.mock.timers.enable({ apis: ["Date"], now: TODAY.getTime() });
  assert.equal(customerKey(policy({ phone: "+91 9000000101" })), "ph:9000000101");
  assert.equal(customerKey(policy({ phone: "", email: "Test@Example.Test" })), "em:test example test");
  assert.equal(customerKey(policy({ phone: "", email: "", customerName: "Fictional_Customer" })), "nm:fictional customer");
  assert.equal(customerKey(policy({ phone: "", email: "", customerName: "" })), "id:policy-1");
  const groups = groupCustomers(portfolio());
  assert.equal(groups.length, 5);
  assert.equal(groups[0].policies.length, 3);
  assert.equal(groups[0].premium, 1000);
  assert.equal(groups[0].nextExpiry, expiryIn(0));
});

test("overview totals, open renewal windows and insights preserve current portfolio rules", (context) => {
  context.mock.timers.enable({ apis: ["Date"], now: TODAY.getTime() });
  const records = portfolio();
  const report = computeStats(records, TODAY);
  assert.equal(report.total, 8);
  assert.equal(report.customers, 5);
  assert.equal(report.multiPolicyCustomers, 2);
  assert.equal(report.openTotal, 6);
  assert.equal(report.premiumTotal, 3600);
  assert.equal(report.premiumAtRisk, 1400);
  assert.equal(report.premiumLapsed, 100);
  assert.deepEqual(ids(report.due7), ["today", "day7"]);
  assert.deepEqual(ids(report.due30), ["today", "day7", "day15", "day30"]);
  assert.deepEqual(ids(report.expiredOpen), ["expired"]);
  assert.equal(report.timeline.length, 12);
  assert.equal(report.timeline[0].count, 2);
  assert.equal(report.timeline[1].count, 3);
  assert.equal(report.renewed, 1);
  assert.equal(report.lost, 1);
  assert.equal(buildInsights(records, report)[0].tone, "critical");
});

test("analytics filters preserve date, status, premium bounds and source order", () => {
  const records = portfolio();
  const filter = (overrides) => ids(filterAnalyticsPolicies(records, { ...EMPTY_FILTERS, ...overrides }));
  assert.deepEqual(filter({ fromDate: expiryIn(0), toDate: expiryIn(7) }), ["today", "day7", "renewed"]);
  assert.deepEqual(filter({ insurer: "Tata AIG" }), ["day7", "day15", "lost"]);
  assert.deepEqual(filter({ policyType: "Life" }), ["day30", "day31"]);
  assert.deepEqual(filter({ followUp: "lost" }), ["lost"]);
  assert.deepEqual(filter({ minimumPremium: "300", maximumPremium: "500" }), ["day7", "day15", "day30"]);
  assert.deepEqual(filter({ minimumPremium: "invalid" }), []);
  assert.deepEqual(filter({ fromDate: expiryIn(7), toDate: expiryIn(0) }), []);
  assert.deepEqual(filter({ minimumPremium: "600", maximumPremium: "500" }), []);
});

test("filtered analytics retains KPIs, funnel, rates, grouping and timeline limits", (context) => {
  context.mock.timers.enable({ apis: ["Date"], now: TODAY.getTime() });
  const report = buildAnalyticsReport(portfolio(), EMPTY_FILTERS, TODAY);
  assert.deepEqual(report.kpis, {
    totalPolicies: 8, activePolicies: 5, expiringThisMonth: 2,
    totalPremium: 3600, averagePremium: 450, uniqueCustomers: 5,
    renewalRate: 0.5, upcomingRenewalValue: 1400, due7: 2, due15: 3, due30: 4,
  });
  assert.deepEqual(report.funnel.map((step) => [step.key, step.count, step.conversion]), [
    ["due", 8, null], ["contacted", 1, 1 / 8], ["interested", 1, 1], ["renewed", 1, 1],
  ]);
  assert.equal(report.insurers[0].name, "Tata AIG");
  assert.equal(report.insurers[0].premium, 1500);
  assert.equal(report.quality.recordsWithIssues, 0);
  const limited = buildAnalyticsReport(portfolio(), { ...EMPTY_FILTERS, fromDate: "2020-01-01", toDate: "2030-01-01" }, TODAY);
  assert.equal(limited.timelineLimited, true);
  assert.equal(limited.timeline.length, 36);
  assert.equal(limited.timeline[0].key, "2027-02");
  assert.equal(buildAnalyticsReport([], EMPTY_FILTERS, TODAY).kpis.renewalRate, null);
});

test("quality checks retain duplicate identity, missing/invalid fields and affected-record order", () => {
  const records = [
    policy({ id: "first" }),
    policy({ id: "duplicate", phone: "invalid", email: "wrong", startDate: "2026-02-30" }),
    policy({ id: "missing", policyNumber: "", customerName: "", phone: "", email: "", insurer: "Unassigned", policyType: "", premium: 0, expiryDate: "", startDate: "" }),
  ];
  const report = analyzeDataQuality(records);
  assert.equal(report.totalRecords, 3);
  assert.equal(report.validRecords, 1);
  assert.equal(report.recordsWithIssues, 2);
  assert.equal(report.duplicateRecords, 1);
  assert.equal(report.missingValues, 9);
  assert.equal(report.invalidDates, 2);
  assert.deepEqual(report.affectedRecords.map((record) => record.policy.id), ["duplicate", "missing"]);
  assert.equal(report.issues.find((issue) => issue.code === "duplicate").policyIds[0], "duplicate");
});

test("business analytics keeps exposure totals, percentile and independent forecast labels", (context) => {
  context.mock.timers.enable({ apis: ["Date"], now: TODAY.getTime() });
  const report = buildBusinessAnalytics(portfolio(), TODAY);
  assert.equal(report.totalPolicies, 8);
  assert.equal(report.totalPremium, 3600);
  assert.equal(report.renewalRate, 0.5);
  assert.deepEqual(report.risk, {
    due7Count: 2, due7Premium: 500, due30Count: 4, due30Premium: 1400,
    expiredCount: 1, expiredPremium: 100, totalCount: 5, totalPremium: 1500,
  });
  assert.equal(report.highValueThreshold, 600);
  assert.equal(report.highValueOpportunityCount, 0);
  assert.equal(report.forecast.length, 12);
  assert.equal(report.forecast[0].label, "Nov");
  assert.equal(report.forecast[0].count, 2);
  assert.equal(report.multiPolicyCustomers, 2);
  assert.equal(report.insurers[0].name, "Tata AIG");
  assert.deepEqual(ids(report.priorityPolicies), ["expired", "today", "day7", "day30", "day15", "day31"]);
});

test("safe-premium report handling remains separate from overview raw sums", (context) => {
  context.mock.timers.enable({ apis: ["Date"], now: TODAY.getTime() });
  const records = [policy({ premium: -10 }), policy({ id: "nan", policyNumber: "NAN", premium: Number.NaN }), policy({ id: "valid", policyNumber: "VALID", premium: 100 })];
  assert.ok(Number.isNaN(computeStats(records, TODAY).premiumTotal));
  assert.equal(buildAnalyticsReport(records, EMPTY_FILTERS, TODAY).kpis.totalPremium, 100);
  assert.equal(buildBusinessAnalytics(records, TODAY).totalPremium, 100);
});
