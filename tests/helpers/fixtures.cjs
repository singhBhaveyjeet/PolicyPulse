const TODAY = new Date(2026, 10, 18, 12);
const DAY = 24 * 60 * 60 * 1000;

function expiryIn(days) {
  const date = new Date(TODAY.getFullYear(), TODAY.getMonth(), TODAY.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function policy(overrides = {}) {
  return {
    id: "policy-1",
    customerName: "Fictional Customer",
    phone: "9000000101",
    email: "customer@example.test",
    policyNumber: "TEST-0001",
    insurer: "HDFC ERGO",
    policyType: "Motor",
    startDate: "2025-11-19",
    expiryDate: expiryIn(1),
    premium: 1000,
    sourceFile: "fictional.csv",
    sourceSheet: "Policies",
    sourceRow: 2,
    importedAt: "2026-11-18",
    importId: "import-1",
    followUp: "pending",
    note: "Call after lunch",
    ...overrides,
  };
}

const EMPTY_FILTERS = {
  fromDate: "",
  toDate: "",
  insurer: "all",
  policyType: "all",
  followUp: "all",
  minimumPremium: "",
  maximumPremium: "",
};

function portfolio() {
  return [
    policy({ id: "expired", policyNumber: "TEST-EXPIRED", expiryDate: expiryIn(-1), premium: 100 }),
    policy({ id: "today", policyNumber: "TEST-TODAY", expiryDate: expiryIn(0), premium: 200 }),
    policy({ id: "day7", customerName: "Second Customer", phone: "9000000102", email: "second@example.test", policyNumber: "TEST-7", insurer: "Tata AIG", policyType: "Health", expiryDate: expiryIn(7), premium: 300 }),
    policy({ id: "day15", customerName: "Third Customer", phone: "9000000103", email: "third@example.test", policyNumber: "TEST-15", insurer: "Tata AIG", policyType: "Health", expiryDate: expiryIn(15), premium: 400 }),
    policy({ id: "day30", customerName: "Fourth Customer", phone: "9000000104", email: "fourth@example.test", policyNumber: "TEST-30", insurer: "LIC", policyType: "Life", expiryDate: expiryIn(30), premium: 500 }),
    policy({ id: "day31", customerName: "Fifth Customer", phone: "9000000105", email: "fifth@example.test", policyNumber: "TEST-31", insurer: "LIC", policyType: "Life", expiryDate: expiryIn(31), premium: 600 }),
    policy({ id: "renewed", policyNumber: "TEST-RENEWED", expiryDate: expiryIn(0), followUp: "renewed", premium: 700 }),
    policy({ id: "lost", customerName: "Second Customer", phone: "9000000102", email: "second@example.test", policyNumber: "TEST-LOST", insurer: "Tata AIG", policyType: "Health", expiryDate: expiryIn(-2), followUp: "lost", premium: 800 }),
  ];
}

module.exports = { TODAY, DAY, expiryIn, policy, portfolio, EMPTY_FILTERS };
