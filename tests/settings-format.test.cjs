const assert = require("node:assert/strict");
const { test } = require("node:test");
const { source } = require("./helpers/source.cjs");
const { TODAY, policy } = require("./helpers/fixtures.cjs");
const { DEFAULT_SETTINGS, DEFAULT_TEMPLATE, EMPTY_PROFILE, mergeProfile, mergeSettings, renderTemplate } = source("lib/settings.ts");
const { compactMoney, dateLabel, initials, money, whatsappLink } = source("lib/analysis.ts");

test("settings keep defaults and validate queue windows, sizes and themes", () => {
  assert.deepEqual(mergeSettings(), DEFAULT_SETTINGS);
  assert.deepEqual(mergeSettings({ defaultQueueWindow: "60", pageSize: 100, theme: "dark", whatsappTemplate: "  custom {customer}  " }), {
    defaultQueueWindow: "60", pageSize: 100, theme: "dark", whatsappTemplate: "  custom {customer}  ",
  });
  assert.deepEqual(mergeSettings({ defaultQueueWindow: "bad", pageSize: 5, theme: "unknown", whatsappTemplate: "  " }), DEFAULT_SETTINGS);
  assert.equal(mergeSettings({ pageSize: "25" }).pageSize, 25);
});

test("profile merges only compatible types, specialities and image data", () => {
  assert.deepEqual(mergeProfile(), EMPTY_PROFILE);
  const merged = mergeProfile({
    name: "  Fictional Agent ", agency: "Agency", phone: "9000000101", city: "Test City",
    specialities: ["Motor", "Marine", "Health", null], photo: "https://example.test/photo.jpg", onboarded: true,
  });
  assert.equal(merged.name, "  Fictional Agent ");
  assert.deepEqual(merged.specialities, ["Motor", "Health"]);
  assert.equal(merged.photo, "");
  assert.equal(merged.onboarded, true);
  assert.equal(mergeProfile({ photo: "data:image/jpeg;base64,example" }).photo, "data:image/jpeg;base64,example");
});

test("message placeholders, fallbacks, dates and unknown tags retain their text", () => {
  const record = policy({ policyType: "Other", insurer: "Unassigned", expiryDate: "2026-11-19" });
  assert.equal(renderTemplate("Hello {customer}, {type} with {insurer} {due} - {agent} {unknown}", record, "", 1),
    "Hello Fictional Customer, with your insurer is due for renewal on 19 Nov 2026 - your insurance advisor {unknown}");
  assert.equal(renderTemplate("{due}", record, "Agent", -1), "expired on 19 Nov 2026");
  assert.ok(renderTemplate(DEFAULT_TEMPLATE, record, "Agent", 1).endsWith("- Agent"));
});

test("formatting retains Indian locale, currency thresholds and empty fallbacks", () => {
  assert.equal(money(123456.7), "₹1,23,457");
  assert.equal(dateLabel("2026-11-19"), "19 Nov 2026");
  assert.equal(dateLabel(""), "—");
  assert.equal(initials("  Fictional Customer Agent"), "FC");
  assert.equal(initials(""), "?");
  assert.equal(compactMoney(999), "₹999");
  assert.equal(compactMoney(1000), "₹1.0K");
  assert.equal(compactMoney(10000), "₹10K");
  assert.equal(compactMoney(100000), "₹1.0L");
  assert.equal(compactMoney(10000000), "₹1.0Cr");
});

test("WhatsApp URLs use only valid Indian mobile numbers and encoded messages", (context) => {
  context.mock.timers.enable({ apis: ["Date"], now: TODAY.getTime() });
  const record = policy();
  assert.equal(whatsappLink(record, "Hello {customer} & {policy_number}", "Agent"),
    "https://wa.me/919000000101?text=Hello%20Fictional%20Customer%20%26%20TEST-0001");
  assert.equal(whatsappLink(policy({ phone: "invalid" }), DEFAULT_TEMPLATE, "Agent"), "");
});
