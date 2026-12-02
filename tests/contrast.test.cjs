const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const { root } = require("./helpers/source.cjs");

const css = fs.readFileSync(path.join(root, "app/theme.css"), "utf8");
const blocks = css.split('[data-theme="dark"] {');
const roles = (block) => Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[a-f\d]{6})/g)].map((match) => [match[1], match[2]]));
const luminance = (hex) => {
  const values = hex.slice(1).match(/../g).map((channel) => parseInt(channel, 16) / 255)
    .map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
};
const contrast = (a, b) => {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

for (const [mode, block] of [["light", blocks[0]], ["dark", blocks[1]]]) {
  test(`${mode} semantic text/status roles meet readable contrast on their surfaces`, () => {
    const colors = roles(block);
    for (const text of ["ink", "ink-secondary", "muted"]) {
      for (const surface of ["surface", "surface-page", "surface-subtle", "surface-hover"]) {
        assert(contrast(colors[text], colors[surface]) >= 4.5, `${mode} ${text} on ${surface}`);
      }
    }
    for (const status of ["positive", "warning", "danger", "info"]) {
      assert(contrast(colors[status], colors[`${status}-bg`]) >= 4.5, `${mode} ${status} label`);
    }
    assert(contrast(colors.focus, colors.surface) >= 3, `${mode} focus outline`);
  });
}
