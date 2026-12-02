const fs = require("node:fs");
const path = require("node:path");
const https = require("node:https");
const crypto = require("node:crypto");
const os = require("node:os");

const root = path.resolve(__dirname, "..");
// Versioned assets, not a runtime CDN dependency. Never execute downloaded content.
const VERSION = "5.2.5";
const ORIGIN = `https://cdn.jsdelivr.net/npm/@fontsource/instrument-serif@${VERSION}`;
const assets = [
  ["InstrumentSerif-Regular.woff2", `${ORIGIN}/files/instrument-serif-latin-400-normal.woff2`],
  ["InstrumentSerif-Italic.woff2", `${ORIGIN}/files/instrument-serif-latin-400-italic.woff2`],
  ["InstrumentSerif-OFL.txt", `${ORIGIN}/LICENSE`],
];

const download = (url, destination) => new Promise((resolve, reject) => {
  const request = https.get(url, (response) => {
    if (response.statusCode !== 200) {
      response.resume();
      reject(new Error(`Font asset request returned ${response.statusCode}: ${url}`));
      return;
    }
    const chunks = [];
    let size = 0;
    response.on("data", (chunk) => {
      size += chunk.length;
      if (size > 1024 * 1024) response.destroy(new Error("Font asset exceeded its size limit"));
      else chunks.push(chunk);
    });
    response.on("error", reject);
    response.on("end", () => {
      const bytes = Buffer.concat(chunks);
      fs.writeFileSync(destination, bytes, { flag: "wx" });
      resolve(bytes);
    });
  });
  request.setTimeout(30000, () => request.destroy(new Error("Font download timed out")));
  request.on("error", reject);
});

async function run() {
  const staged = await Promise.all(assets.map(async ([filename, url]) => {
    // Each asset gets a new empty directory, separate from this script and cwd.
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "policypulse-display-"));
    const temporary = path.join(directory, filename);
    const bytes = await download(url, temporary);
    if (filename.endsWith(".woff2")) {
      if (bytes.toString("ascii", 0, 4) !== "wOF2" || bytes.length < 1000) throw new Error(`Invalid WOFF2 asset: ${filename}`);
    } else if (!bytes.toString("utf8").includes("SIL OPEN FONT LICENSE Version 1.1")) throw new Error("Instrument Serif license was not recognized");
    return { filename, url, temporary, bytes, sha256: crypto.createHash("sha256").update(bytes).digest("hex") };
  }));
  const target = path.join(root, "public", "fonts");
  fs.mkdirSync(target, { recursive: true });
  // Inspect every target before writing any; never replace a different local asset.
  for (const asset of staged) {
    const destination = path.join(target, asset.filename);
    if (fs.existsSync(destination) && !fs.readFileSync(destination).equals(asset.bytes)) throw new Error(`Refusing to overwrite a different font asset: ${asset.filename}`);
  }
  for (const asset of staged) {
    const destination = path.join(target, asset.filename);
    if (!fs.existsSync(destination)) fs.copyFileSync(asset.temporary, destination, fs.constants.COPYFILE_EXCL);
    process.stdout.write(`${asset.filename}: ${asset.bytes.length} bytes, SHA-256 ${asset.sha256}\n`);
  }
  const provenance = { package: `@fontsource/instrument-serif@${VERSION}`, license: "SIL Open Font License 1.1", files: staged.map(({ filename, url, sha256, bytes }) => ({ filename, url, sha256, bytes: bytes.length })) };
  const manifest = path.join(target, "InstrumentSerif-provenance.json");
  const text = `${JSON.stringify(provenance, null, 2)}\n`;
  if (fs.existsSync(manifest)) {
    if (fs.readFileSync(manifest, "utf8") !== text) throw new Error("Refusing to overwrite different display-font provenance");
  } else fs.writeFileSync(manifest, text, { flag: "wx" });

  const cssPath = path.join(root, "app", "page.module.css");
  const css = fs.readFileSync(cssPath, "utf8");
  const marker = /\/\* display-font:start \*\/[\s\S]*?\/\* display-font:end \*\//;
  if (!marker.test(css)) throw new Error("Landing display-font marker is missing; font files were installed but CSS was not changed");
  const fontFaces = `/* display-font:start */
@font-face {
  font-family: "PolicyPulse Display";
  src: url("/fonts/InstrumentSerif-Regular.woff2") format("woff2");
  font-weight: 400;
  font-style: normal;
  font-display: swap;
}
@font-face {
  font-family: "PolicyPulse Display";
  src: url("/fonts/InstrumentSerif-Italic.woff2") format("woff2");
  font-weight: 400;
  font-style: italic;
  font-display: swap;
}
/* display-font:end */`;
  const updatedCss = css.replace(marker, fontFaces);
  if (updatedCss !== css) fs.writeFileSync(cssPath, updatedCss);
  process.stdout.write("Verified display fonts are active in the landing stylesheet.\n");
}

run().catch((error) => { console.error(error); process.exitCode = 1; });
