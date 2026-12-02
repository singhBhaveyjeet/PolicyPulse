const assert = require("node:assert/strict");
const childProcess = require("node:child_process");
const Module = require("node:module");
const path = require("node:path");
const ts = require("typescript");

// Validate original business contracts directly from Git, without changing the
// working tree. The user's tests stay on disk; only module loading is replaced.
const root = path.resolve(__dirname, "..");
const originalResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, ...options) {
  return originalResolve.call(this, request.startsWith("@/") ? path.join(root, request.slice(2)) : request, parent, ...options);
};
require.extensions[".ts"] = (module, filename) => {
  const relative = path.relative(root, filename).replaceAll(path.sep, "/");
  const text = childProcess.execFileSync("git", ["show", `HEAD:${relative}`], { cwd: root, encoding: "utf8" });
  module._compile(ts.transpileModule(text, { compilerOptions: { target: ts.ScriptTarget.ES2017, module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText, filename);
};
// helpers/source installs its loader; load it first, then restore the original
// source hook, while retaining helper aliases/mocks used by the user tests.
require("../tests/helpers/source.cjs");
const loader = require.extensions[".ts"];
require.extensions[".ts"] = (module, filename) => {
  if (!filename.startsWith(root + path.sep) || filename.includes(path.sep + "node_modules" + path.sep)) return loader(module, filename);
  const relative = path.relative(root, filename).replaceAll(path.sep, "/");
  const text = childProcess.execFileSync("git", ["show", `HEAD:${relative}`], { cwd: root, encoding: "utf8" });
  module._compile(ts.transpileModule(text, { compilerOptions: { target: ts.ScriptTarget.ES2017, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText, filename);
};
for (const test of ["normalize", "import-build", "analysis", "settings-format", "spreadsheets", "storage"]) require(`../tests/${test}.test.cjs`);
assert.ok(true, "Baseline uses original Git sources without checking out or overwriting files.");
