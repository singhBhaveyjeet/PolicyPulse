const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const XLSX = require("xlsx");
const { root, source } = require("./helpers/source.cjs");
const { policy } = require("./helpers/fixtures.cjs");
const { downloadJSON, downloadRows, downloadTemplate, exportPolicies, readSpreadsheet } = source("lib/importer.ts");
const { autoMapHeaders } = source("lib/normalize.ts");
const { buildPolicies, applyBuild } = source("lib/build.ts");

function workbookFile(workbook) {
  return new File([XLSX.write(workbook, { type: "buffer", bookType: "xlsx" })], "fictional.xlsx");
}

function captureWorkbook(context, operation) {
  let captured;
  context.mock.method(XLSX, "writeFile", (workbook, fileName) => { captured = { workbook, fileName }; });
  operation();
  assert.ok(captured, "the workbook should be offered for download");
  return captured;
}

test("sample spreadsheets retain header detection, normalization, skips and customer fixtures", async () => {
  const files = await Promise.all(["demo-insurer-a.csv", "demo-insurer-b.csv"].map(async (name) => {
    const text = fs.readFileSync(path.join(root, "sample-data", name), "utf8");
    return readSpreadsheet(new File([text], name));
  }));
  assert.equal(files[0][0].headerRow, 3);
  assert.equal(files[0][0].rows.length, 5);
  assert.equal(files[1][0].headerRow, 1);
  let policies = [];
  for (const [index, sheets] of files.entries()) {
    for (const sheet of sheets) {
      const built = buildPolicies(sheet.rows, {
        mapping: autoMapHeaders(sheet.headers), fileName: `demo-insurer-${index ? "b" : "a"}.csv`, sheetName: sheet.name,
        defaultInsurer: index ? "" : "HDFC ERGO", defaultType: "", existing: policies,
      });
      if (!index) {
        assert.equal(built.rejected.length, 1);
        assert.equal(built.rejected[0].rowNumber, 8);
        assert.equal(built.fresh[0].premium, 14500);
        assert.equal(built.fresh[0].phone, "9000000101");
      }
      policies = applyBuild(policies, built, "update", "sample.csv", sheet.name).policies;
    }
  }
  assert.equal(policies.length, 7);
  assert.equal(policies.filter((record) => record.policyNumber === "DEMO-MTR-0005").length, 2, "same number at different insurers remains separate");
});

test("workbooks preserve hidden-sheet exclusion, source offsets and unique header names", async () => {
  const workbook = XLSX.utils.book_new();
  const visible = XLSX.utils.aoa_to_sheet([
    ["Customer Name", "Policy No", "Expiry Date", "Extra", "Extra"],
    ["Fictional Customer", "TEST-1", "2026-11-19", "first", "second"],
  ], { origin: "A3" });
  XLSX.utils.book_append_sheet(workbook, visible, "Visible");
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([["Name", "Policy No", "Expiry Date"], ["Hidden", "HIDDEN", "2026-11-19"]]), "Hidden");
  workbook.Workbook = { Sheets: [{ name: "Visible", Hidden: 0 }, { name: "Hidden", Hidden: 1 }] };
  const sheets = await readSpreadsheet(workbookFile(workbook));
  assert.equal(sheets.length, 1);
  assert.equal(sheets[0].headerRow, 3);
  assert.equal(sheets[0].rows[0].rowNumber, 4);
  assert.deepEqual(sheets[0].headers.slice(3), ["Extra", "Extra (2)"]);
  assert.equal(sheets[0].rows[0].values["Extra (2)"], "second");
});

test("template download keeps its round-trip-compatible header titles and filename", (context) => {
  const { workbook, fileName } = captureWorkbook(context, downloadTemplate);
  assert.equal(fileName, "policypulse-template.xlsx");
  assert.deepEqual(workbook.SheetNames, ["Policies"]);
  const rows = XLSX.utils.sheet_to_json(workbook.Sheets.Policies, { header: 1 });
  assert.deepEqual(rows[0], ["Customer Name", "Mobile No", "Email", "Policy No", "Insurance Company", "Policy Type", "Start Date", "Expiry Date", "Premium"]);
});

test("Excel export retains dates as numeric serial cells, headings and workflow labels", (context) => {
  const record = policy({ followUp: "interested", premium: 1000.5, startDate: "2025-11-19", expiryDate: "2026-11-19" });
  const { workbook, fileName } = captureWorkbook(context, () => exportPolicies([record], () => "Critical", "fictional-export.xlsx"));
  assert.equal(fileName, "fictional-export.xlsx");
  const sheet = workbook.Sheets.Policies;
  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true });
  assert.deepEqual(rows[0], ["Customer Name", "Mobile No", "Email", "Policy No", "Insurance Company", "Policy Type", "Start Date", "Expiry Date", "Premium", "Status", "Follow-up", "Notes", "Source File", "Source Row"]);
  assert.equal(rows[1][10], "Interested / follow-up");
  assert.equal(rows[1][11], record.note);
  assert.equal(sheet.G2.t, "n");
  assert.equal(sheet.G2.z, "dd-mmm-yyyy");
  assert.equal(sheet.H2.v, (Date.UTC(2026, 10, 19) - Date.UTC(1899, 11, 30)) / 86400000);
  assert.equal(sheet.I2.z, "#,##0");
  assert.equal(sheet["!autofilter"].ref, "A1:N2");
  assert.equal(sheet["!cols"].length, 14);
});

test("skipped-row exports keep data and Excel's 31-character sheet-name limit", (context) => {
  const { workbook, fileName } = captureWorkbook(context, () => downloadRows([{ "Excel row": 8, Problem: "Missing customer name" }], "A".repeat(40), "skipped.xlsx"));
  assert.equal(fileName, "skipped.xlsx");
  assert.equal(workbook.SheetNames[0].length, 31);
  assert.equal(XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]])[0].Problem, "Missing customer name");
});

test("JSON downloads retain the payload and revoke the temporary URL after one second", async (context) => {
  const previousDocument = global.document;
  context.after(() => { global.document = previousDocument; });
  context.mock.timers.enable({ apis: ["setTimeout"] });
  let blob;
  const revoked = [];
  context.mock.method(URL, "createObjectURL", (value) => { blob = value; return "blob:fictional"; });
  context.mock.method(URL, "revokeObjectURL", (value) => revoked.push(value));
  const anchor = { clickCount: 0, click() { this.clickCount++; } };
  global.document = { createElement: () => anchor };
  const payload = { app: "PolicyPulse", version: 2, policies: [policy()], imports: [], profile: {}, settings: {} };
  downloadJSON(payload, "backup.json");
  assert.equal(anchor.href, "blob:fictional");
  assert.equal(anchor.download, "backup.json");
  assert.equal(anchor.clickCount, 1);
  assert.equal(blob.type, "application/json");
  assert.deepEqual(JSON.parse(await blob.text()), payload);
  assert.deepEqual(revoked, []);
  context.mock.timers.tick(1000);
  assert.deepEqual(revoked, ["blob:fictional"]);
});
