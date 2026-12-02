const { chromium } = require("@playwright/test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { mockSupabase, signIn, waitForSaved, assertEventually } = require("./browser-smoke.cjs");

const root = path.resolve(__dirname, "..");
const base = process.env.POLICYPULSE_BASE_URL || "http://localhost:3000";
const output = path.join(root, ".test-output/browser");
fs.mkdirSync(output, { recursive: true });

async function assertNoOverflow(page, label) {
  const size = await page.evaluate(() => ({ width: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }));
  assert.equal(size.scroll <= size.width, true, `${label}: root overflow (${size.scroll} > ${size.width})`);
}

async function navigate(page, name) {
  if (await page.getByRole("button", { name: "Open workspace navigation" }).isVisible()) {
    await page.getByRole("button", { name: "Open workspace navigation" }).click();
    await page.getByRole("dialog", { name: "Workspace navigation" }).getByRole("button", { name, exact: typeof name === "string" }).click();
  } else {
    await page.getByRole("button", { name, exact: typeof name === "string" }).click();
  }
}

async function run() {
  const browser = await chromium.launch({ channel: process.env.POLICYPULSE_BROWSER_CHANNEL || "chrome", headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, reducedMotion: "reduce", acceptDownloads: true });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const pageErrors = [];
  const consoleErrors = [];
  const failed = [];
  const chunks = new Set();
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") consoleErrors.push(message.text()); });
  page.on("requestfailed", (request) => { if (!request.failure()?.errorText.includes("ABORTED")) failed.push(`${request.url()}: ${request.failure()?.errorText}`); });
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname.includes("/_next/static/chunks/")) chunks.add(url.pathname.replace(/^\/_next\//, ""));
  });
  const fixture = await mockSupabase(page);
  const manifest = JSON.parse(fs.readFileSync(path.join(root, ".next/react-loadable-manifest.json"), "utf8"));
  const filesFor = (name) => Object.entries(manifest).find(([key]) => key.endsWith(` -> ${name}`))?.[1].files || [];
  try {
    await page.goto(base);
    await page.getByRole("heading", { name: /Less spreadsheet work/ }).waitFor();
    await assertNoOverflow(page, "Landing desktop");
    await page.setViewportSize({ width: 375, height: 812 });
    await page.getByRole("button", { name: "Open menu" }).click();
    await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Platform", exact: true }).waitFor();
    await page.keyboard.press("Escape");
    assert.equal(await page.getByRole("button", { name: "Open menu" }).getAttribute("aria-expanded"), "false");
    await assertNoOverflow(page, "Landing mobile");
    await page.screenshot({ path: path.join(output, "landing-mobile.png"), fullPage: true });
    await page.goto(`${base}/login`);
    await assertNoOverflow(page, "Login mobile");
    await page.screenshot({ path: path.join(output, "login-mobile.png"), fullPage: true });
    await page.setViewportSize({ width: 1440, height: 960 });
    await signIn(page, base);
    await waitForSaved(page);
    for (const name of ["./ImportModal", "./PolicyForm", "./AnalyticsDashboard", "./BusinessAnalyticsDashboard", "./SettingsPage", "@/lib/importer"]) {
      const files = filesFor(name);
      assert(files.length, `Missing optional chunk entry: ${name}`);
      assert(files.every((file) => !chunks.has(file)), `${name} must not be fetched by the initial overview`);
    }
    assert.equal(await page.evaluate(() => [...document.querySelectorAll("style")].some((style) => style.textContent.includes("fonts.googleapis"))), false);
    await page.keyboard.press("Tab");
    // The skip target remains keyboard-focusable; it must not be visibility:hidden.
    await page.locator(".skip-link").focus();
    assert.equal(await page.locator(".skip-link").evaluate((element) => getComputedStyle(element).opacity), "1");
    await page.keyboard.press("Enter");
    assert.equal(await page.locator("#workspace-content").evaluate((element) => element === document.activeElement), true);
    await navigate(page, "Policy records");
    await page.getByLabel("Filter by insurer").selectOption("Tata AIG");
    await page.getByLabel("Filter by follow-up status").selectOption("lost");
    await navigate(page, "Customers");
    assert.equal(await page.locator(".customer-card-wrap").count(), 60, "Record filters must not silently hide customers after navigation");
    await navigate(page, "Analytics");
    await page.getByRole("heading", { name: "Data Quality Center" }).waitFor();
    await assertEventually(() => filesFor("./AnalyticsDashboard").every((file) => chunks.has(file)));
    await page.getByLabel("Insurance company").selectOption("HDFC ERGO");
    const policiesKPI = page.locator(".analytics-kpi").filter({ has: page.getByText("Total policies", { exact: true }) });
    await assertEventually(async () => (await policiesKPI.locator("b").innerText()) === "22");
    await page.getByRole("button", { name: "Reset filters" }).click();
    await assertEventually(async () => (await policiesKPI.locator("b").innerText()) === "65");
    const point = page.locator(".chart-focus").first();
    await point.focus();
    await page.locator(".chart-tooltip").first().waitFor();
    assert.match(await page.locator(".chart-tooltip").first().innerText(), /policies/);
    await page.getByRole("button", { name: "Premium", exact: true }).click();
    await point.focus();
    assert.match(await page.locator(".chart-tooltip").first().innerText(), /₹/);
    const distribution = page.locator(".distribution-row").first();
    await distribution.focus();
    await page.locator(".distribution-tooltip").waitFor();
    await page.getByRole("button", { name: "Policies", exact: true }).focus();
    await page.locator(".distribution-tooltip").waitFor({ state: "hidden" });
    await page.locator("details").first().locator("summary").click();
    assert.equal(await page.locator("details").first().locator("tbody tr").count() > 0, true);
    await page.screenshot({ path: path.join(output, "analytics-tooltip-desktop.png"), fullPage: true });
    await navigate(page, "Import center");
    await page.getByRole("button", { name: "Add files", exact: true }).click();
    const importer = page.getByRole("dialog", { name: "Add your policy files" });
    await importer.waitFor();
    await assertEventually(() => filesFor("./ImportModal").every((file) => chunks.has(file)));
    const heldImport = fixture.holdSave();
    await importer.locator('input[type="file"]').setInputFiles({ name: "busy.csv", mimeType: "text/csv", buffer: Buffer.from("Customer Name,Policy No,Expiry Date\nBusy Fixture,BUSY-01,2027-12-01\n") });
    await importer.getByRole("button", { name: "Import & analyse" }).click();
    await heldImport.started;
    await page.keyboard.press("Escape");
    assert.equal(await importer.count(), 1, "An importing dialog must not dismiss on Escape");
    await page.locator(".modal-overlay").click({ position: { x: 2, y: 2 } });
    assert.equal(await importer.count(), 1, "An importing dialog must not dismiss outside");
    heldImport.release();
    await importer.getByRole("status").filter({ hasText: /^Import complete$/ }).waitFor();
    await importer.getByRole("button", { name: "Done", exact: true }).click();
    await navigate(page, "Import center");
    const historyRow = page.locator(".history-row").filter({ hasText: "busy.csv" });
    const beforeRemove = fixture.tables.policy_records.length;
    page.once("dialog", (dialog) => dialog.accept());
    await historyRow.getByRole("button", { name: "Remove 1 records" }).click();
    await assertEventually(() => fixture.tables.policy_records.length === beforeRemove - 1);
    await historyRow.waitFor({ state: "hidden" });
    await navigate(page, "Policy records");
    await page.getByRole("button", { name: "Add policy", exact: true }).click();
    const form = page.getByRole("dialog", { name: "Add a new policy" });
    await form.getByRole("button", { name: "Add policy", exact: true }).click();
    await form.getByText("Enter the customer's name", { exact: true }).waitFor();
    await form.getByLabel("Customer name").fill("Busy Manual Fixture");
    await form.getByLabel("Policy number").fill("BUSY-MANUAL");
    await form.getByLabel("Expiry / renewal date").fill("2027-12-01");
    const heldForm = fixture.holdSave();
    await form.getByRole("button", { name: "Add policy", exact: true }).click();
    await heldForm.started;
    await page.keyboard.press("Escape");
    assert.equal(await form.count(), 1, "A saving editor must remain open");
    assert.equal(await form.getByLabel("Customer name").isEnabled(), false);
    heldForm.release();
    await form.waitFor({ state: "hidden" });
    await page.getByRole("dialog").getByRole("button", { name: "Done", exact: true }).click();
    for (const theme of ["light", "dark"]) {
      await navigate(page, "Settings");
      await page.getByRole("radio", { name: theme === "light" ? /Light/ : /Dark/ }).click();
      await page.waitForFunction((value) => document.querySelector(".shell")?.dataset.theme === value, theme);
      for (const [width, height] of [[1440, 960], [768, 1024], [375, 812]]) {
        await page.setViewportSize({ width, height });
        for (const [name, heading, slug] of [
          ["Overview", /Good (morning|afternoon|evening), Fixture/, "overview"],
          ["Policy records", "All policy records", "records"],
          ["Customers", "Customer directory", "customers"],
          ["Import center", "Import history", "imports"],
          [/^Renewal action center/, "Priority renewal queue", "renewals"],
          ["Analytics", "Data Quality Center", "analytics"],
          ["Business Analytics", "Top business opportunities", "business"],
          ["Settings", "Appearance", "settings"],
        ]) {
          await navigate(page, name);
          await page.getByRole("heading", { name: heading, exact: typeof heading === "string" }).waitFor();
          await assertNoOverflow(page, `${slug} ${theme} ${width}px`);
          if (width === 375 && ["overview", "analytics", "business"].includes(slug) || width === 768 && slug === "overview") {
            await page.screenshot({ path: path.join(output, `${slug}-${theme}-${width}px.png`), fullPage: false });
          }
        }
      }
    }
    assert.deepEqual(pageErrors, [], "No application exceptions");
    assert.deepEqual(consoleErrors, [], "No console/hydration errors");
    assert.deepEqual(failed, [], "No unexpected failed requests");
    process.stdout.write("Visual/runtime checks passed: all 8 views × 3 viewport sizes × 2 themes, accessible chart inspection, busy dialogs, and on-demand chunks.\n");
    fs.writeFileSync(path.join(output, "runtime-verification.json"), JSON.stringify({ themes: 2, viewports: [1440, 768, 375], views: 8, pageErrors, consoleErrors, failed, optionalChunks: Object.fromEntries(["./AnalyticsDashboard", "./BusinessAnalyticsDashboard", "./ImportModal", "./PolicyForm", "./SettingsPage", "@/lib/importer"].map((name) => [name, filesFor(name)])) }, null, 2));
  } catch (error) {
    await page.screenshot({ path: path.join(output, "visual-failure.png"), fullPage: true }).catch(() => {});
    fs.writeFileSync(path.join(output, "visual-failure.html"), await page.content().catch(() => ""));
    throw error;
  } finally { await browser.close(); }
}

if (require.main === module || process.env.POLICYPULSE_RUN_BROWSER_VISUALS === "1") run().catch((error) => { console.error(error); process.exitCode = 1; });
