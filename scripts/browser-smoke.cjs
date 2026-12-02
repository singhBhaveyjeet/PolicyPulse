const { chromium } = require("@playwright/test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const XLSX = require("xlsx");

// All Supabase requests are intercepted. This synthetic workspace never reaches
// the configured project, never emails an account, and never writes customer data.
const USER = { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", role: "authenticated", email: "agent@example.test", email_confirmed_at: "2026-01-01T00:00:00Z", app_metadata: { provider: "email", providers: ["email"] }, user_metadata: {}, identities: [], created_at: "2026-01-01T00:00:00Z" };
const dateIn = (days) => {
  const now = new Date();
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};
const jwt = () => [Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url"), Buffer.from(JSON.stringify({ sub: USER.id, role: "authenticated", aud: "authenticated", exp: Math.floor(Date.now() / 1000) + 86400, iat: Math.floor(Date.now() / 1000) })).toString("base64url"), "synthetic"].join(".");

async function mockSupabase(page, { onboarded = true, initialPolicies = true } = {}) {
  const tables = {
    policy_records: initialPolicies ? Array.from({ length: 65 }, (_, index) => ({
      user_id: USER.id, id: `policy-${index}`, customer_name: index === 0 ? "Aarav Mehta" : index === 1 ? "Simran Kaur" : `Fixture Customer ${String(index).padStart(2, "0")}`, phone: `900000${String(1000 + index).padStart(4, "0")}`, email: `customer${index}@example.test`, policy_number: `TEST-${String(index).padStart(4, "0")}`, insurer: index % 3 === 0 ? "HDFC ERGO" : index % 3 === 1 ? "Tata AIG" : "LIC", policy_type: index % 3 === 0 ? "Motor" : index % 3 === 1 ? "Health" : "Life", start_date: dateIn(-365), expiry_date: dateIn(index === 0 ? -1 : index === 1 ? 5 : index + 7), premium: (index + 1) * 1000, source_file: "fixture.csv", source_sheet: "Policies", source_row: index + 2, imported_at: "2026-11-18T00:00:00Z", import_id: "fixture-import", follow_up: index === 63 ? "renewed" : index === 64 ? "lost" : "pending", note: index === 0 ? "Call after lunch" : "",
    })) : [],
    policy_imports: initialPolicies ? [{ user_id: USER.id, id: "fixture-import", file_name: "fixture.csv", sheet_name: "Policies", added: 65, updated: 0, unchanged: 0, rejected: 0, imported_at: "2026-11-18T00:00:00Z" }] : [],
    agent_workspaces: [{ user_id: USER.id, profile: { name: "Fixture Agent", agency: "Clearview Insurance", phone: "9000000199", city: "Test City", specialities: ["Motor", "Health"], photo: "", onboarded }, settings: { defaultQueueWindow: "14", pageSize: 50, theme: "light", whatsappTemplate: "Hello {customer}, your {policy_number} {due}. - {agent}" } }],
  };
  const requests = [];
  let failNextSave = false;
  let failNextLoad = false;
  let heldSave = null;
  const holdSave = () => {
    assert.equal(heldSave, null, "Only one pending fixture write may be held");
    let release;
    let markStarted;
    const gate = new Promise((resolve) => { release = resolve; });
    const started = new Promise((resolve) => { markStarted = resolve; });
    heldSave = { gate, markStarted };
    return { started, release };
  };
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (!url.pathname.startsWith("/auth/v1/") && !url.pathname.startsWith("/rest/v1/")) {
      // Prevent accidental network access outside the local application, including
      // any unexpected provider/service call. The browser only needs local assets.
      if (!["localhost", "127.0.0.1"].includes(url.hostname)) return route.abort();
      return route.continue();
    }
    const request = route.request();
    requests.push({ method: request.method(), pathname: url.pathname, query: url.search });
    const reply = (json, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(json) });
    if (url.pathname.startsWith("/auth/v1/")) {
      if (url.pathname.endsWith("/user")) return reply({ ...USER });
      if (url.pathname.endsWith("/authorize")) return route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>Mock OAuth initiation</title>" });
      if (url.pathname.endsWith("/token")) return reply({ access_token: jwt(), token_type: "bearer", expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400, refresh_token: "fixture-refresh", user: USER });
      if (url.pathname.endsWith("/signup")) return reply({ user: USER, session: null });
      return reply({});
    }
    const name = url.pathname.split("/").at(-1);
    if (!tables[name]) return reply({ message: "Unexpected fixture table" }, 400);
    if (heldSave && request.method() !== "GET") {
      const held = heldSave;
      heldSave = null;
      held.markStarted();
      await held.gate;
    }
    if (failNextLoad && request.method() === "GET") { failNextLoad = false; return reply({ message: "Simulated load failure" }, 500); }
    if (failNextSave && request.method() !== "GET") { failNextSave = false; return reply({ message: "Simulated save failure" }, 500); }
    if (request.method() === "GET") {
      let rows = tables[name].filter((row) => !url.searchParams.get("user_id") || url.searchParams.get("user_id") === `eq.${row.user_id}`);
      const order = url.searchParams.get("order");
      if (order) { const [field, direction] = order.split("."); rows = [...rows].sort((a, b) => String(a[field]).localeCompare(String(b[field])) * (direction === "desc" ? -1 : 1)); }
      const offset = Number(url.searchParams.get("offset") || 0);
      const limit = Number(url.searchParams.get("limit") || rows.length || 1);
      const accept = request.headers().accept || "";
      if (accept.includes("vnd.pgrst.object")) return reply(rows[0] ?? null);
      return reply(rows.slice(offset, offset + limit));
    }
    if (request.method() === "POST" || request.method() === "PATCH") {
      const payload = request.postDataJSON();
      for (const row of Array.isArray(payload) ? payload : [payload]) {
        const existing = tables[name].findIndex((entry) => entry.user_id === row.user_id && entry.id === row.id);
        if (existing >= 0) tables[name][existing] = { ...tables[name][existing], ...row };
        else tables[name].push(row);
      }
      return route.fulfill({ status: 201, body: "" });
    }
    if (request.method() === "DELETE") {
      const ids = (url.searchParams.get("id") || "").replace(/^in\.\(|\)$/g, "").split(",").map((id) => id.replace(/^"|"$/g, ""));
      tables[name] = tables[name].filter((row) => !ids.includes(row.id));
      return route.fulfill({ status: 204, body: "" });
    }
    return reply({ message: "Unexpected fixture operation" }, 400);
  });
  await page.addInitScript(({ user, accessToken }) => {
    // Supabase derives this key from the first label of its configured host. The
    // actual host is discovered from the public client URL at the first request;
    // use intercepted sign-in instead of guessing or reading local credentials.
    window.__policyPulseFixture = { user, accessToken };
  }, { user: USER, accessToken: jwt() });
  return { tables, requests, holdSave, failSave() { failNextSave = true; }, failLoad() { failNextLoad = true; } };
}

async function signIn(page, base) {
  await page.goto(`${base}/login`);
  await page.getByLabel("Email address").fill(USER.email);
  await page.getByLabel("Password", { exact: true }).fill("fixture-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("heading", { name: /Fixture/ }).waitFor();
}

async function waitForSaved(page) {
  await page.getByText(/Saved \d/).waitFor();
}

async function run() {
  const base = process.env.POLICYPULSE_BASE_URL || "http://localhost:3000";
  const browser = await chromium.launch({ channel: process.env.POLICYPULSE_BROWSER_CHANNEL || "chrome", headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: "reduce", acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const output = path.join(root, ".test-output", "browser");
  fs.mkdirSync(output, { recursive: true });
  const fixture = await mockSupabase(page);
  try {
    await page.goto(base);
    await page.getByRole("heading", { name: /Less spreadsheet work/ }).waitFor();
    await page.screenshot({ path: path.join(output, "landing-desktop.png"), fullPage: true });
    await signIn(page, base);
    await waitForSaved(page);
    await page.screenshot({ path: path.join(output, "overview-light.png"), fullPage: true });
    assert.equal(await page.getByRole("button", { name: "Settings", exact: true }).count(), 1);
    assert.equal(await page.getByRole("button", { name: "Add files", exact: true }).count(), 1);
    await page.getByRole("button", { name: "Policy records", exact: true }).click();
    await page.getByRole("heading", { name: "All policy records" }).waitFor();
    await page.getByLabel("Search policies").fill("Aarav");
    assert.equal(await page.locator(".policy-table tbody tr").count(), 1);
    await page.getByRole("button", { name: /View policy TEST-0000/ }).click();
    const drawer = page.getByRole("dialog", { name: "Policy details for Aarav Mehta" });
    await drawer.waitFor();
    assert.match(await drawer.innerText(), /fixture.csv/);
    await drawer.getByLabel("Notes", { exact: true }).fill("Browser smoke note");
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector(".drawer"));
    // Wait on the intercepted database state, not an arbitrary sleep.
    await assertEventually(() => fixture.tables.policy_records[0].note === "Browser smoke note");
    await page.getByRole("button", { name: /View policy TEST-0000/ }).click();
    await drawer.getByRole("button", { name: "Edit", exact: true }).click();
    const editor = page.getByRole("dialog", { name: "Edit policy", exact: true });
    await editor.waitFor();
    await editor.getByLabel("Customer name").fill("Aarav Edited");
    await editor.getByRole("button", { name: "Save changes" }).click();
    await editor.waitFor({ state: "hidden" });
    await page.getByRole("dialog").getByRole("button", { name: "Done", exact: true }).click();
    assert.equal(fixture.tables.policy_records.find((row) => row.id === "policy-0").customer_name, "Aarav Edited");
    await page.getByLabel("Search policies").fill("");
    await page.getByRole("button", { name: "Next", exact: true }).click();
    assert.match(await page.locator(".table-footer").innerText(), /Page 2 of 2/);
    await page.getByRole("button", { name: "Add policy", exact: true }).click();
    const form = page.getByRole("dialog", { name: "Add a new policy" });
    await form.getByLabel("Customer name").fill("Manual Fixture");
    await form.getByLabel("Policy number").fill("MANUAL-001");
    await form.getByLabel("Expiry / renewal date").fill(dateIn(10));
    await form.getByLabel("Premium (₹)").fill("8500");
    await form.getByRole("button", { name: "Add policy", exact: true }).click();
    await form.waitFor({ state: "hidden" });
    await page.getByRole("dialog").getByRole("button", { name: "Done", exact: true }).click();
    assert.equal(fixture.tables.policy_records.length, 66);
    await page.getByLabel("Search policies").fill("Manual Fixture");
    await page.waitForFunction(() => document.querySelector(".policy-table tbody")?.querySelectorAll("tr").length === 1 && document.querySelector(".policy-table tbody")?.textContent.includes("MANUAL-001"));
    const downloadEvent = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export", exact: true }).click();
    const download = await downloadEvent;
    const excelPath = path.join(output, "filtered.xlsx");
    await download.saveAs(excelPath);
    const workbook = XLSX.readFile(excelPath);
    assert.equal(XLSX.utils.sheet_to_json(workbook.Sheets.Policies).length, 1);
    await page.getByRole("button", { name: /^Renewal action center/ }).click();
    await page.getByRole("heading", { name: "Priority renewal queue" }).waitFor();
    await page.getByRole("button", { name: /Next 7 days/ }).click();
    const followUp = page.getByLabel("Follow-up status for Simran Kaur");
    await followUp.selectOption("interested");
    await assertEventually(() => fixture.tables.policy_records.find((row) => row.id === "policy-1").follow_up === "interested");
    assert.match(await page.getByRole("link", { name: "WhatsApp Simran Kaur" }).getAttribute("href"), /^https:\/\/wa.me\//);
    await page.getByRole("button", { name: "Analytics", exact: true }).click();
    await page.getByRole("heading", { name: "Data Quality Center" }).waitFor();
    await page.locator("details").first().locator("summary").click();
    await page.screenshot({ path: path.join(output, "analytics-light.png"), fullPage: true });
    await page.getByRole("button", { name: "Business Analytics", exact: true }).click();
    await page.getByRole("heading", { name: "Top business opportunities" }).waitFor();
    await page.screenshot({ path: path.join(output, "business-light.png"), fullPage: true });
    await page.getByRole("button", { name: "Import center", exact: true }).click();
    await page.getByRole("button", { name: "Add files", exact: true }).click();
    const csv = "Customer Name,Mobile No,Policy No,Insurance Company,Policy Type,Expiry Date,Premium\nImport Fixture,9000000200,IMPORT-001,HDFC ERGO,Motor," + dateIn(8) + ",15400\n,9000000201,REJECTED,HDFC ERGO,Motor," + dateIn(8) + ",100\n";
    await page.locator('input[type="file"][accept=".xlsx,.xls,.csv"]').setInputFiles({ name: "synthetic.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
    await page.getByRole("button", { name: "Import & analyse" }).waitFor();
    await page.getByRole("button", { name: "Import & analyse" }).click();
    await page.getByRole("status").filter({ hasText: /^Import complete$/ }).waitFor();
    await page.getByRole("dialog").getByRole("button", { name: "Done", exact: true }).click();
    assert.equal(fixture.tables.policy_records.length, 67);
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.getByRole("heading", { name: "Appearance", exact: true }).waitFor();
    await page.getByRole("radio", { name: /Dark/ }).click();
    await page.waitForFunction(() => document.querySelector(".shell")?.dataset.theme === "dark");
    await page.screenshot({ path: path.join(output, "settings-dark.png"), fullPage: true });
    const backupEvent = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download backup", exact: true }).click();
    const backup = await backupEvent;
    const backupPath = path.join(output, "backup.json");
    await backup.saveAs(backupPath);
    const backupData = JSON.parse(fs.readFileSync(backupPath, "utf8"));
    assert.equal(backupData.policies.length, 67);
    assert.equal(backupData.settings.theme, "dark");
    await page.getByRole("button", { name: "Overview", exact: true }).click();
    await page.screenshot({ path: path.join(output, "overview-dark.png"), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.join(output, "overview-mobile-dark.png"), fullPage: true });
    const overflow = await page.evaluate(() => {
      const width = document.documentElement.clientWidth;
      return { overflow: document.documentElement.scrollWidth > width, width, scrollWidth: document.documentElement.scrollWidth, elements: [...document.querySelectorAll("body *")].filter((element) => element.getBoundingClientRect().right > width + 1 || element.scrollWidth > element.clientWidth + 2).slice(0, 30).map((element) => ({ tag: element.tagName, class: element.className, scrollWidth: element.scrollWidth, clientWidth: element.clientWidth, overflow: getComputedStyle(element).overflowX, rect: { width: element.getBoundingClientRect().width, right: element.getBoundingClientRect().right } })) };
    });
    if (overflow.overflow) console.log("Mobile overflow details:", JSON.stringify(overflow));
    assert.equal(overflow.overflow, false, "mobile page must not overflow horizontally");
    await page.getByRole("button", { name: "Open workspace navigation" }).click();
    await page.getByRole("dialog", { name: "Workspace navigation" }).getByRole("button", { name: "Settings", exact: true }).click();
    await page.getByRole("heading", { name: "Account", exact: true }).waitFor();
    await page.getByRole("radio", { name: /Light/ }).click();
    await page.screenshot({ path: path.join(output, "settings-mobile-light.png"), fullPage: true });
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await page.getByRole("heading", { name: "Welcome back", exact: true }).waitFor();
    assert.deepEqual(errors, [], "browser must not throw application errors");
    process.stdout.write(`Browser smoke passed. ${fixture.requests.length} Supabase requests intercepted; screenshots in ${output}.\n`);
  } catch (error) {
    await page.screenshot({ path: path.join(output, "failure.png"), fullPage: true }).catch(() => {});
    fs.writeFileSync(path.join(output, "failure.html"), await page.content().catch(() => ""));
    throw error;
  } finally { await browser.close(); }
}

async function assertEventually(condition) {
  const deadline = Date.now() + 10000;
  while (!(await condition())) {
    if (Date.now() > deadline) throw new Error("Fixture persistence condition timed out");
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}
module.exports = { mockSupabase, signIn, waitForSaved, assertEventually };
if (require.main === module || process.env.POLICYPULSE_RUN_BROWSER_SMOKE === "1") run().catch((error) => { console.error(error); process.exitCode = 1; });
