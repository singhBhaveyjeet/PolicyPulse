const assert = require("node:assert/strict");
const { test } = require("node:test");
const { source } = require("./helpers/source.cjs");
const normalize = source("lib/normalize.ts");

const {
  autoMapHeaders, cleanEmail, cleanPhone, cleanText, guessInsurerFromName,
  guessTypeFromName, makePolicyKey, mappedCount, normalizeHeader,
  normalizePolicyType, parsePremium, textKey, toISODate,
} = normalize;

test("header matching keeps field order, exact aliases, and unique column ownership", () => {
  const mapped = autoMapHeaders([
    "Customer Mobile Number", "Name", "E-mail", "Policy No.",
    "Insurance Company", "Policy Type", "From Date", "Risk End Date", "Gross Premium",
  ]);
  assert.deepEqual(mapped, {
    customerName: "Name",
    phone: "Customer Mobile Number",
    email: "E-mail",
    policyNumber: "Policy No.",
    insurer: "Insurance Company",
    policyType: "Policy Type",
    startDate: "From Date",
    expiryDate: "Risk End Date",
    premium: "Gross Premium",
  });
  assert.equal(mappedCount(mapped), 9);
  assert.equal(normalizeHeader("  POLICY_no. "), "policy no");
  assert.equal(autoMapHeaders(["Name", "Insured Name"]).customerName, "Name");
  assert.equal(autoMapHeaders(["Customer Reference"]).customerName, "");
  assert.equal(autoMapHeaders(["Annual Premium Amount", "Premium"]).premium, "Premium");
});

test("dates preserve day-first formats, Excel serials, and supported year bounds", () => {
  for (const [input, expected] of [
    ["20/10/2026", "2026-10-20"],
    ["10/20/2026", "2026-10-20"],
    ["03/04/26", "2026-04-03"],
    ["20-Oct-2026", "2026-10-20"],
    ["October 20, 2026", "2026-10-20"],
    ["2026-10-20T12:00:00Z", "2026-10-20"],
    ["20261020", "2026-10-20"],
    ["20102026", "2026-10-20"],
    ["29/02/2024", "2024-02-29"],
    ["29/02/2026", ""],
    ["31/04/2026", ""],
    ["1989-12-31", ""],
    ["2101-01-01", ""],
    [null, ""],
    ["not a date", ""],
  ]) assert.equal(toISODate(input), expected, String(input));
  const serial = (Date.UTC(2026, 9, 20) - Date.UTC(1899, 11, 30)) / 86400000;
  assert.equal(toISODate(serial + 0.5), "2026-10-20");
  assert.equal(toISODate(String(serial)), "2026-10-20");
  assert.equal(toISODate(new Date(2026, 9, 20)), "2026-10-20");
  assert.equal(toISODate(new Date(Number.NaN)), "");
});

test("phone cleanup keeps the first number and existing invalid-number display", () => {
  assert.deepEqual(cleanPhone("+91 90000-00101 / 9000000102"), { display: "9000000101", key: "9000000101", valid: true });
  assert.deepEqual(cleanPhone("09000000101"), { display: "9000000101", key: "9000000101", valid: true });
  assert.deepEqual(cleanPhone("0919000000101"), { display: "9000000101", key: "9000000101", valid: true });
  assert.equal(cleanPhone("9.000000101E9").display, "9000000101");
  assert.deepEqual(cleanPhone("1234567"), { display: "1234567", key: "1234567", valid: false });
  assert.deepEqual(cleanPhone("unknown"), { display: "unknown", key: "", valid: false });
});

test("text, email, premium, category and insurer normalization stay compatible", () => {
  assert.equal(cleanText("  Fictional\n  Customer "), "Fictional Customer");
  assert.equal(cleanEmail(" Customer@Example.Test "), "customer@example.test");
  assert.equal(cleanEmail("not an email"), "");
  assert.equal(textKey("HDFC_ERGO!"), "hdfc ergo");
  assert.equal(parsePremium("Rs. 1,23,456.789/-"), 123456.79);
  assert.equal(parsePremium(-100), 0);
  assert.equal(parsePremium(Number.NaN), 0);
  assert.equal(parsePremium("unavailable"), 0);
  assert.equal(normalizePolicyType("Two Wheeler"), "Motor");
  assert.equal(normalizePolicyType("Mediclaim"), "Health");
  assert.equal(normalizePolicyType("custom COVER"), "Custom Cover");
  assert.equal(guessInsurerFromName("HDFC_Motor_Nov.xlsx"), "HDFC ERGO");
  assert.equal(guessTypeFromName("HDFC_Motor_Nov.xlsx"), "Motor");
  assert.equal(makePolicyKey("HDFC ERGO", "pol-0001"), makePolicyKey("hdfc ergo", "POL 0001"));
  assert.notEqual(makePolicyKey("HDFC ERGO", "POL-1"), makePolicyKey("Tata AIG", "POL-1"));
  assert.equal(makePolicyKey("Unassigned", "POL-1"), "|POL1");
});
