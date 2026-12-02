const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const childProcess = require("node:child_process");
const { root } = require("../tests/helpers/source.cjs");

const ignored = new Set(["node_modules", ".git", ".next", ".test-output", ".claude"]);
const readFiles = (directory) => fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
  if (ignored.has(entry.name)) return [];
  const filename = path.join(directory, entry.name);
  return entry.isDirectory() ? readFiles(filename) : [filename];
});
const files = readFiles(root);
let ok = true;

const command = (title, args) => {
  process.stdout.write(`\n--- ${title} ---\n`);
  const result = childProcess.spawnSync(process.execPath, args, { cwd: root, stdio: "inherit" });
  if (result.status !== 0) ok = false;
};

command("TypeScript", [path.join(root, "node_modules/typescript/bin/tsc"), "--noEmit", "--incremental", "false"]);
command("Feature regression tests", ["--test", ...files.filter((file) => file.endsWith(".test.cjs"))]);

const cssFiles = files.filter((file) => file.endsWith(".css"));
const postcss = require("postcss");
const allCss = cssFiles.map((filename) => fs.readFileSync(filename, "utf8")).join("\n");
const variables = new Set([...allCss.matchAll(/(--[\w-]+)\s*:/g)].map((match) => match[1]));
variables.add("--font-inter"); // injected by next/font/local
for (const filename of cssFiles) {
  try { postcss.parse(fs.readFileSync(filename, "utf8"), { from: filename }); }
  catch (error) { ok = false; process.stdout.write(`CSS parse failed: ${error.message}\n`); }
  for (const match of fs.readFileSync(filename, "utf8").matchAll(/var\((--[\w-]+)/g)) {
    if (!variables.has(match[1])) { ok = false; process.stdout.write(`Undefined CSS role ${match[1]} in ${path.relative(root, filename)}\n`); }
  }
}
process.stdout.write(`CSS checked: ${cssFiles.length} stylesheets, ${variables.size} defined variables.\n`);

if (process.argv.includes("--palette")) {
  const validatorPath = process.env.POLICYPULSE_PALETTE_VALIDATOR;
  if (!validatorPath) { ok = false; process.stdout.write("Set POLICYPULSE_PALETTE_VALIDATOR to the dataviz validator path.\n"); }
  else {
    // Trusted tool-provided validator only, not downloaded artifacts.
    let text = fs.readFileSync(validatorPath, "utf8");
    text = text.replace(/export /g, "").split("// -- entry")[0];
    const sandbox = { console, process: { argv: [] } };
    vm.createContext(sandbox);
    vm.runInContext(`${text}\n globalThis.paletteValidate = validate;`, sandbox);
    const css = fs.readFileSync(path.join(root, "app/theme.css"), "utf8");
    for (const [mode, surface, colors] of [
      ["light", "#ffffff", ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#6250d6", "#e34948"]],
      ["dark", "#172c36", ["#3987e5", "#d95926", "#199e70", "#c98500", "#d55181", "#0ca30c", "#9085e9", "#e66767"]],
    ]) {
      const result = sandbox.paletteValidate(colors, { mode, surface });
      process.stdout.write(`${mode} categorical palette: ${JSON.stringify(result)}\n`);
      if (!result.ok) ok = false;
      if (!css.includes(surface)) ok = false;
    }
  }
}
process.exitCode = ok ? 0 : 1;
