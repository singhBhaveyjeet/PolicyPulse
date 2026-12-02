const assert = require("node:assert/strict");
const { test } = require("node:test");
const { source, mockSource } = require("./helpers/source.cjs");
const { policy } = require("./helpers/fixtures.cjs");

class MemoryDatabase {
  constructor() {
    this.tables = { policy_records: [], policy_imports: [], agent_workspaces: [] };
    this.calls = [];
    this.failure = null;
  }

  from(table) {
    const query = { table, action: "select", filters: {}, order: "", ascending: true };
    const builder = {
      select: (columns) => { query.columns = columns; return builder; },
      eq: (key, value) => { query.filters[key] = value; return builder; },
      order: (key, options) => { query.order = key; query.ascending = options?.ascending !== false; return builder; },
      range: (from, to) => { query.range = [from, to]; return builder; },
      maybeSingle: () => { query.single = true; return builder; },
      upsert: (rows, options) => { query.action = "upsert"; query.rows = rows; query.options = options; return builder; },
      delete: () => { query.action = "delete"; return builder; },
      in: (key, values) => { query.ids = { key, values }; return builder; },
      then: (resolve, reject) => Promise.resolve().then(() => this.execute(query)).then(resolve, reject),
    };
    return builder;
  }

  execute(query) {
    this.calls.push(structuredClone(query));
    if (this.failure && this.failure.table === query.table && this.failure.action === query.action) {
      this.failure = null;
      return { data: null, error: { message: "Simulated connection failure" } };
    }
    const table = this.tables[query.table];
    if (query.action === "upsert") {
      for (const row of Array.isArray(query.rows) ? query.rows : [query.rows]) {
        const index = table.findIndex((previous) => previous.user_id === row.user_id && previous.id === row.id);
        if (index < 0) table.push(structuredClone(row));
        else table[index] = { ...table[index], ...structuredClone(row) };
      }
      return { data: null, error: null };
    }
    const matches = (row) => Object.entries(query.filters).every(([key, value]) => row[key] === value);
    if (query.action === "delete") {
      this.tables[query.table] = table.filter((row) => !(matches(row) && query.ids.values.includes(row[query.ids.key])));
      return { data: null, error: null };
    }
    let rows = table.filter(matches);
    if (query.order) rows = [...rows].sort((a, b) => String(a[query.order]).localeCompare(String(b[query.order])) * (query.ascending ? 1 : -1));
    if (query.range) rows = rows.slice(query.range[0], query.range[1] + 1);
    return { data: query.single ? structuredClone(rows[0] ?? null) : structuredClone(rows), error: null };
  }
}

const database = new MemoryDatabase();
mockSource("lib/supabase.ts", { getSupabaseClient: () => database });
const { loadWorkspace, saveWorkspace } = source("lib/storage.ts");

function policyRow(userId, overrides = {}) {
  return {
    user_id: userId, id: "policy-1", customer_name: "Fictional Customer", phone: "9000000101", email: "customer@example.test",
    policy_number: "TEST-0001", insurer: "HDFC ERGO", policy_type: "Motor", start_date: null, expiry_date: "2026-11-19",
    premium: "1000.50", source_file: "fictional.csv", source_sheet: "Policies", source_row: 2,
    imported_at: "2026-11-18T00:00:00Z", import_id: "import-1", follow_up: "interested", note: "Keep this note", ...overrides,
  };
}

const importRow = (userId) => ({ user_id: userId, id: "import-1", file_name: "fictional.csv", sheet_name: "Policies", added: 1, updated: 0, unchanged: 0, rejected: 0, imported_at: "2026-11-18T00:00:00Z" });

test("workspace loads retain owner filters, database mapping, defaults and pagination", async () => {
  const userId = "load-user";
  database.tables.policy_records.push(...Array.from({ length: 1001 }, (_, index) => policyRow(userId, { id: `row-${String(index).padStart(4, "0")}` })), policyRow("someone-else"));
  database.tables.policy_imports.push(importRow(userId));
  database.calls.length = 0;
  const workspace = await loadWorkspace(userId);
  assert.equal(workspace.policies.length, 1001);
  assert.equal(workspace.policies[0].premium, 1000.5);
  assert.equal(workspace.policies[0].startDate, "");
  assert.equal(workspace.policies[0].followUp, "interested");
  assert.equal(workspace.imports[0].fileName, "fictional.csv");
  assert.equal(workspace.settings.pageSize, 50);
  assert.equal(workspace.profile.onboarded, false);
  const policyQueries = database.calls.filter((call) => call.table === "policy_records");
  assert.deepEqual(policyQueries.map((call) => call.range), [[0, 999], [1000, 1999]]);
  assert.ok(database.calls.every((call) => call.filters.user_id === userId));
});

test("unchanged saves avoid record writes; edited and removed records keep database contracts", async () => {
  const userId = "edit-user";
  database.tables.policy_records.push(policyRow(userId));
  database.tables.policy_imports.push(importRow(userId));
  const workspace = await loadWorkspace(userId);
  database.calls.length = 0;
  await saveWorkspace(userId, workspace);
  assert.deepEqual(database.calls.map((call) => [call.table, call.action]), [["agent_workspaces", "upsert"]]);
  database.calls.length = 0;
  const changed = { ...workspace, policies: [{ ...workspace.policies[0], followUp: "renewed", note: "Updated note" }], imports: [] };
  await saveWorkspace(userId, changed);
  assert.deepEqual(database.calls.map((call) => [call.table, call.action]), [["policy_records", "upsert"], ["policy_imports", "delete"], ["agent_workspaces", "upsert"]]);
  assert.deepEqual(database.calls[0].options, { onConflict: "user_id,id" });
  assert.equal(database.calls[0].rows[0].user_id, userId);
  assert.equal(database.calls[0].rows[0].follow_up, "renewed");
  assert.equal(database.calls[0].rows[0].start_date, null);
  assert.equal(database.calls[1].filters.user_id, userId);
  assert.deepEqual(database.calls[1].ids.values, ["import-1"]);
});

test("save batching remains at 500 rows with unchanged write order", async () => {
  const userId = "batch-user";
  await loadWorkspace(userId);
  database.calls.length = 0;
  await saveWorkspace(userId, { policies: Array.from({ length: 1001 }, (_, index) => policy({ id: `batch-${index}`, policyNumber: `BATCH-${index}` })), imports: [] });
  const upserts = database.calls.filter((call) => call.table === "policy_records" && call.action === "upsert");
  assert.deepEqual(upserts.map((call) => call.rows.length), [500, 500, 1]);
  assert.equal(database.calls.at(-1).table, "agent_workspaces");
});

test("concurrent saves serialize per user and can recover after a failed save", async () => {
  const userId = "queue-user";
  await loadWorkspace(userId);
  database.calls.length = 0;
  const first = { policies: [policy({ note: "First write" })], imports: [] };
  const second = { policies: [policy({ note: "Second write" })], imports: [] };
  await Promise.all([saveWorkspace(userId, first), saveWorkspace(userId, second)]);
  assert.deepEqual(database.calls.filter((call) => call.table === "policy_records" && call.action === "upsert").map((call) => call.rows[0].note), ["First write", "Second write"]);
  database.failure = { table: "policy_records", action: "upsert" };
  await assert.rejects(saveWorkspace(userId, { ...second, policies: [policy({ note: "Failed write" })] }), /Could not save policy records: Simulated connection failure/);
  await saveWorkspace(userId, { ...second, policies: [policy({ note: "Recovered write" })] });
  assert.equal(database.tables.policy_records.find((row) => row.user_id === userId).note, "Recovered write");
});
