const fs = require("node:fs");
const path = require("node:path");
const https = require("node:https");
const crypto = require("node:crypto");
const os = require("node:os");
const root = path.resolve(__dirname, "..");

// Pinned, licensed Inter subset. Downloads are staged separately from code/builds.
const FONT_URL = "https://cdn.jsdelivr.net/npm/@fontsource-variable/inter@5.3.0/files/inter-latin-wght-normal.woff2";
const LICENSE_URL = "https://raw.githubusercontent.com/google/fonts/main/ofl/inter/OFL.txt";
const FONT_SHA256 = "3100e775e8616cd2611beecfa23a4263d7037586789b43f035236a2e6fbd4c62";
const download = (url, filename) => new Promise((resolve, reject) => {
  https.get(url, (response) => {
    if (response.statusCode !== 200) { response.resume(); reject(new Error(`Font download returned ${response.statusCode}`)); return; }
    const chunks = [];
    let size = 0;
    response.on("data", (chunk) => {
      size += chunk.length;
      if (size > 1024 * 1024) response.destroy(new Error("Unexpectedly large font asset"));
      else chunks.push(chunk);
    });
    response.on("error", reject);
    response.on("end", () => {
      const contents = Buffer.concat(chunks);
      fs.writeFileSync(filename, contents, { flag: "wx" });
      resolve(contents);
    });
  }).on("error", reject);
});

async function run() {
  // Each untrusted download gets its own new, empty directory. Never execute it.
  const fontDir = fs.mkdtempSync(path.join(os.tmpdir(), "policypulse-inter-font-"));
  const licenseDir = fs.mkdtempSync(path.join(os.tmpdir(), "policypulse-inter-license-"));
  const fontPath = path.join(fontDir, "InterLatinVariable.woff2");
  const licensePath = path.join(licenseDir, "OFL.txt");
  const [font, license] = await Promise.all([download(FONT_URL, fontPath), download(LICENSE_URL, licensePath)]);
  const checksum = crypto.createHash("sha256").update(font).digest("hex");
  if (font.toString("ascii", 0, 4) !== "wOF2" || checksum !== FONT_SHA256) throw new Error("Downloaded font does not match the pinned WOFF2 asset");
  if (!license.toString("utf8").includes("SIL OPEN FONT LICENSE Version 1.1")) throw new Error("Font license was not recognized");
  const target = path.join(root, "public", "fonts");
  fs.mkdirSync(target, { recursive: true });
  for (const [filename, temporary, contents] of [["InterLatinVariable.woff2", fontPath, font], ["OFL.txt", licensePath, license]]) {
    const destination = path.join(target, filename);
    if (fs.existsSync(destination)) {
      if (!fs.readFileSync(destination).equals(contents)) throw new Error(`Refusing to overwrite a different asset: ${filename}`);
    } else fs.copyFileSync(temporary, destination, fs.constants.COPYFILE_EXCL);
  }
  process.stdout.write(`Inter installed, ${(font.length / 1024).toFixed(1)} KiB, SHA-256 ${checksum}. License saved alongside the font.\n`);
}
run().catch((error) => { console.error(error); process.exitCode = 1; });
