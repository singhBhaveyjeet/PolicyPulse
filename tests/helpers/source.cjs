const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

const root = path.resolve(__dirname, "../..");
const resolveFilename = Module._resolveFilename;

// The app's @/ alias belongs to the Next.js bundler. Resolve it only in this
// test process; transpile first-party TypeScript in memory, without build files.
Module._resolveFilename = function (request, parent, ...options) {
  return resolveFilename.call(
    this,
    request.startsWith("@/") ? path.join(root, request.slice(2)) : request,
    parent,
    ...options,
  );
};

for (const extension of [".ts", ".tsx"]) {
  const previousLoader = require.extensions[extension];
  require.extensions[extension] = (module, filename) => {
    if (!filename.startsWith(`${root}${path.sep}`) || filename.includes(`${path.sep}node_modules${path.sep}`)) {
      if (previousLoader) return previousLoader(module, filename);
      throw new Error(`The test loader only handles project source: ${filename}`);
    }
    const { outputText } = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      fileName: filename,
      compilerOptions: {
        target: ts.ScriptTarget.ES2017,
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    });
    module._compile(outputText, filename);
  };
}

function source(relativePath) {
  return require(path.join(root, relativePath));
}

function mockSource(relativePath, exports) {
  const filename = path.join(root, relativePath);
  const module = new Module(filename);
  module.filename = filename;
  module.loaded = true;
  module.exports = exports;
  require.cache[filename] = module;
}

module.exports = { root, source, mockSource };
