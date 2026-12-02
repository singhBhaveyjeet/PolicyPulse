const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const { renderToStaticMarkup } = require("react-dom/server");
const React = require("react");
const { source, root } = require("./helpers/source.cjs");
const { policy } = require("./helpers/fixtures.cjs");

const ui = source("components/ui.tsx");
const charts = source("components/charts.tsx");

const render = (Component, props) => renderToStaticMarkup(React.createElement(Component, props));

test("policy tables expose a labelled keyboard action and do not lose row details", () => {
  const html = render(ui.PolicyTable, { policies: [policy()], onSelectAction: () => {} });
  assert.match(html, /View policy TEST-0001 for Fictional Customer/);
  assert.match(html, /<button/);
  assert.match(html, /scope="col"/);
  assert.match(html, /Fictional Customer/);
  assert.match(html, /TEST-0001/);
  assert.match(html, /₹1,000/);
});

test("stat tiles show actual figures without decorative pretend sparklines", () => {
  const html = render(ui.Stat, { title: "Policies", value: "248", tone: "blue", foot: "Across two insurers", icon: null });
  assert.match(html, /248/);
  assert.match(html, /Across two insurers/);
  assert.doesNotMatch(html, /spark/);
});

test("distribution ranking aggregates the tail without cycling identity colors", () => {
  const slices = charts.topSlices([{ label: "A", value: 1 }, { label: "B", value: 4 }, { label: "C", value: 2 }, { label: "Zero", value: 0 }], 2);
  assert.deepEqual(slices, [{ label: "B", value: 4 }, { label: "C", value: 2 }, { label: "Others", value: 1 }]);
  const html = render(charts.DonutChart, { slices, centerValue: "3", centerLabel: "categories" });
  assert.match(html, /View distribution data/);
  assert.match(html, /Category/);
  assert.match(html, /57%/);
  assert.match(html, /tabindex="0"/);
});

test("monthly charts retain count and premium tables and safely handle empty timelines", () => {
  const buckets = [{ key: "2026-11", label: "Nov", full: "November 2026", count: 2, premium: 3000 }];
  const html = render(charts.AreaChart, { buckets, metric: "count" });
  assert.match(html, /November 2026/);
  assert.match(html, /₹3,000/);
  assert.match(html, /View monthly data/);
  assert.doesNotMatch(render(charts.AreaChart, { buckets: [], metric: "count" }), /NaN|Infinity/);
  assert.match(render(charts.ColumnChart, { buckets }), /Monthly renewal values/);
});

test("static source contracts keep heavy paths lazy and destructive actions in Settings", () => {
  const app = fs.readFileSync(path.join(root, "components/PolicyPulseApp.tsx"), "utf8");
  const settings = fs.readFileSync(path.join(root, "components/SettingsPage.tsx"), "utf8");
  const home = fs.readFileSync(path.join(root, "app/page.tsx"), "utf8");
  const auth = fs.readFileSync(path.join(root, "components/AuthForm.tsx"), "utf8");
  const form = fs.readFileSync(path.join(root, "components/PolicyForm.tsx"), "utf8");
  assert.match(form, /data-dialog-autofocus/);
  assert.doesNotMatch(form, /\sautoFocus\b/);
  assert.match(app, /dynamic\(\(\) => import\("\.\/AnalyticsDashboard"\)/);
  assert.match(app, /dynamic\(\(\) => import\("\.\/ImportModal"\)/);
  assert.doesNotMatch(app, /import \{.*\} from "@\/lib\/importer"/);
  assert.doesNotMatch(app, />Delete all data<|>Delete everything<|aria-label="Sign out"/);
  assert.match(settings, /Delete all data/);
  assert.match(settings, /Sign out/);
  const motion = fs.readFileSync(path.join(root, "components/LandingMotion.tsx"), "utf8");
  assert.doesNotMatch(auth, /mousemove|pointermove|setCursor|cursorGlow/);
  assert.doesNotMatch(home, /^\s*["']use client["']/m);
  assert.match(home, /import LandingMotion/);
  assert.match(motion, /prefers-reduced-motion: reduce/);
  assert.match(motion, /\(hover: hover\) and \(pointer: fine\)/);
  assert.match(motion, /requestAnimationFrame/);
  assert.match(motion, /removeEventListener\("pointermove"/);
  assert.doesNotMatch(motion, /useState|preventDefault|cursor:\s*["']?none/);
});
