const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const { root } = require("./helpers/source.cjs");

const home = fs.readFileSync(path.join(root, "app/page.tsx"), "utf8");
const motion = fs.readFileSync(path.join(root, "components/LandingMotion.tsx"), "utf8");
const css = fs.readFileSync(path.join(root, "app/page.module.css"), "utf8");
const navigation = fs.readFileSync(path.join(root, "components/MarketingNav.tsx"), "utf8");

const luminance = (hex) => {
  const channels = hex.slice(1).match(/../g).map((part) => parseInt(part, 16) / 255)
    .map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
};
const contrast = (a, b) => (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05);

test("landing keeps the server-rendered content and existing navigation contracts", () => {
  assert.doesNotMatch(home, /^\s*["']use client["']/m);
  assert.match(home, /Less spreadsheet work\./);
  for (const id of ["platform", "how-it-works", "security"]) {
    assert(home.includes(`id="${id}"`), `Missing landing destination ${id}`);
    assert(navigation.includes(`href="#${id}"`), `Missing navigation anchor ${id}`);
  }
  for (const route of ["/signup", "/login", "/"]) assert(home.includes(`href="${route}"`), `Missing ${route} link`);
  assert.match(navigation, /aria-expanded=\{open\}/);
  assert.match(navigation, /event\.key === "Escape"/);
  assert.match(navigation, /button\.current\?\.focus\(\)/);
  assert.match(home, /tabIndex=\{-1\}/);
  assert.match(home, /<details/);
  assert.match(home, /<summary/);
});

test("landing accurately labels previews and preserves data-transparency caveats", () => {
  assert.match(home, /Illustrative data/);
  assert.match(home, /Illustrative preview/);
  assert.match(home, /Source files read in your browser/);
  assert.match(home, /configured Supabase workspace/);
  assert.match(home, /privacy depends on correctly configured authentication and database access policies/);
  assert.match(home, /does not certify regulatory compliance/);
  assert.match(home, /Scheduled reminder delivery is not currently included/);
  assert.doesNotMatch(home, /⌘ K|Ctrl\+K|trusted by \d|SOC 2|bank-grade|guaranteed renewal/i);
});

test("landing motion stays progressive, preference-gated and disposable", () => {
  assert.match(motion, /IntersectionObserver/);
  assert.match(motion, /ResizeObserver/);
  assert.match(motion, /\(prefers-reduced-motion: reduce\)/);
  assert.match(motion, /\(hover: hover\) and \(pointer: fine\)/);
  assert.match(motion, /pointerType !== "mouse"/);
  assert.match(motion, /document\.hidden/);
  assert.match(motion, /removeAttribute\("data-landing-motion"\)/);
  assert.match(motion, /revealObserver\?\.disconnect\(\)/);
  assert.match(motion, /resizeObserver\?\.disconnect\(\)/);
  assert.match(motion, /cancelAnimationFrame/);
  assert.match(motion, /passive: true/);
  assert.doesNotMatch(motion, /useState|preventDefault|addEventListener\(["']wheel|setInterval/);
  assert.match(css, /data-reveal="waiting"/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /pointer-events: none/);
  assert.doesNotMatch(css, /cursor:\s*none|fonts\.googleapis|@import url/);
});

test("landing text and action roles have readable contrast on their own surfaces", () => {
  const colors = Object.fromEntries([...css.matchAll(/(--marketing-[\w-]+):\s*(#[a-f\d]{6})/g)].map((match) => [match[1], match[2]]));
  for (const surface of ["--marketing-paper", "--marketing-soft"]) {
    for (const text of ["--marketing-ink", "--marketing-muted"]) {
      assert(contrast(colors[text], colors[surface]) >= 4.5, `${text} on ${surface}`);
    }
  }
  assert(contrast("#ffffff", colors["--marketing-accent"]) >= 4.5, "CTA text on accent");
  assert(contrast(colors["--marketing-accent"], colors["--marketing-paper"]) >= 3, "focus on paper");
  for (const text of ["--marketing-on-dark", "--marketing-dark-muted"]) {
    assert(contrast(colors[text], colors["--marketing-dark"]) >= 4.5, `${text} on dark section`);
  }
});
