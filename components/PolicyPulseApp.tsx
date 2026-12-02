"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  ArrowRight, CalendarClock, Check, CheckCircle2, ChevronRight, CloudUpload, Download,
  FileSpreadsheet, FileText, Gauge, Lightbulb, Pencil, Plus, PlusCircle, Search,
  ShieldCheck, SlidersHorizontal, Trash2, Users, X, AlertTriangle,
} from "lucide-react";
import type { FollowUp, ImportRecord, Policy, Profile, QueueWindow, Settings, Theme, Workspace } from "@/lib/types";
import { loadWorkspace, saveWorkspace } from "@/lib/storage";
import { parseBackup, workspaceFromBackup, type BackupData } from "@/lib/backup";
import { mergePolicyEdit } from "@/lib/policyEdits";
import { DEFAULT_SETTINGS, EMPTY_PROFILE, mergeProfile, mergeSettings } from "@/lib/settings";
import {
  FOLLOW_UP_LABEL, FOLLOW_UP_ORDER, buildInsights, computeStats, dateLabel, daysLeft, dueText, groupCustomers, initials, isOpen, money, rankPriorityRenewals,
  customerKey, statusOf, STATUS_ORDER,
} from "@/lib/analysis";
import type { ImportSummary } from "./ImportModal";
import { InlineSpinner, WorkspaceSkeleton } from "./Loading";
import WorkspaceShell from "./WorkspaceShell";
import ContactActions from "./ContactActions";
import PolicyNote from "./PolicyNote";
import Dialog from "./Dialog";
import { showWorkspaceCreateActions, type WorkspacePage as Page } from "@/lib/navigation";
import { countRecordsByImport, filterPolicyRecords, filterRenewalQueue, matchesPolicySearch, summarizeRenewals, type PolicySort as SortKey } from "@/lib/views";
import Onboarding from "./Onboarding";
import { ColumnChart, Pair, PanelHead, PolicyTable, Stat, StatusPill } from "./ui";

const ImportModal = dynamic(() => import("./ImportModal"), { loading: () => <WorkspacePanelLoading label="Preparing spreadsheet import…" /> });
const PolicyForm = dynamic(() => import("./PolicyForm"), { loading: () => <WorkspacePanelLoading label="Preparing policy editor…" /> });
const AnalyticsDashboard = dynamic(() => import("./AnalyticsDashboard"), { loading: () => <WorkspacePanelLoading label="Loading analytics…" /> });
const BusinessAnalyticsDashboard = dynamic(() => import("./BusinessAnalyticsDashboard"), { loading: () => <WorkspacePanelLoading label="Loading business analytics…" /> });
const SettingsPage = dynamic(() => import("./SettingsPage"), { loading: () => <WorkspacePanelLoading label="Loading workspace settings…" /> });

function WorkspacePanelLoading({ label }: { label: string }) {
  return <div className="panel view-loading" role="status"><InlineSpinner /> {label}</div>;
}

type Window = QueueWindow;
type Toast = { id: number; msg: string; tone: "ok" | "error" };

const prettyName = (email: string) =>
  (email.split("@")[0] || "there").replace(/[._-]+/g, " ").replace(/\w\S*/g, (w) => w[0].toUpperCase() + w.slice(1));

export default function PolicyPulseApp({ userId, userEmail, onSignOutAction }: { userId: string; userEmail: string; onSignOutAction: () => Promise<void> }) {
  // ---- workspace (saved to the signed-in Supabase account) ----
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [imports, setImports] = useState<ImportRecord[]>([]);
  const [profile, setProfile] = useState<Profile>(EMPTY_PROFILE);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const userName = profile.name.trim() || prettyName(userEmail);
  const PAGE_SIZE = settings.pageSize;
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [savedAt, setSavedAt] = useState("");
  const [syncCount, setSyncCount] = useState(0);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [exportCount, setExportCount] = useState(0);
  const [savingPolicyIds, setSavingPolicyIds] = useState<string[]>([]);
  const [deletingPolicyId, setDeletingPolicyId] = useState("");
  const [removingImportIds, setRemovingImportIds] = useState<string[]>([]);
  const [signingOut, setSigningOut] = useState(false);
  const [priorityToday, setPriorityToday] = useState(() => new Date());

  // ---- view state ----
  const [page, setPage] = useState<Page>("Overview");
  const [search, setSearch] = useState("");
  const [insurerF, setInsurerF] = useState("All insurers");
  const [typeF, setTypeF] = useState("All types");
  const [statusF, setStatusF] = useState("All statuses");
  const [followF, setFollowF] = useState("All follow-ups");
  const [sortBy, setSortBy] = useState<SortKey>("urgent");
  const [pageNum, setPageNum] = useState(1);
  const [windowF, setWindowF] = useState<Window>("14");
  const [customerLimit, setCustomerLimit] = useState(60);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showImport, setShowImport] = useState(false);
  const [form, setForm] = useState<{ editing: Policy | null } | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [banner, setBanner] = useState<ImportSummary | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const workspaceRef = useRef<Workspace>({ policies, imports, profile, settings });
  const lastSavedWorkspaceRef = useRef<Workspace | null>(null);
  const workspaceWriteQueueRef = useRef<Promise<void>>(Promise.resolve());
  const syncing = syncCount > 0;

  useEffect(() => {
    let alive = true;
    setLoaded(false);
    setLoadError("");
    loadWorkspace(userId)
      .then((ws) => {
        if (!alive) return;
        const st = mergeSettings(ws.settings);
        setPolicies(ws.policies); setImports(ws.imports); setProfile(mergeProfile(ws.profile)); setSettings(st); setWindowF(st.defaultQueueWindow);
      })
      .catch((error: unknown) => {
        if (!alive) return;
        setLoadError(error instanceof Error ? error.message : "Could not load your Supabase workspace.");
      })
      .finally(() => { if (alive) setLoaded(true); });
    return () => { alive = false; };
  }, [userId, loadAttempt]);

  useEffect(() => {
    workspaceRef.current = { policies, imports, profile, settings };
  }, [policies, imports, profile, settings]);

  useEffect(() => {
    if (!loaded || loadError) return;
    const savedWorkspace = lastSavedWorkspaceRef.current;
    if (savedWorkspace && savedWorkspace.policies === policies && savedWorkspace.imports === imports &&
      savedWorkspace.profile === profile && savedWorkspace.settings === settings) {
      lastSavedWorkspaceRef.current = null;
      return;
    }
    lastSavedWorkspaceRef.current = null;
    const t = setTimeout(() => {
      setSyncCount((count) => count + 1);
      saveWorkspace(userId, { policies, imports, profile, settings })
        .then(() => { setSaveError(""); setSavedAt(new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })); })
        .catch((error: unknown) => setSaveError(error instanceof Error ? error.message : "Could not save your Supabase workspace. Export a backup to keep a copy."))
        .finally(() => setSyncCount((count) => Math.max(0, count - 1)));
    }, 400);
    saveTimer.current = t;
    return () => clearTimeout(t);
  }, [policies, imports, profile, settings, loaded, loadError, userId]);

  async function persistWorkspace(workspace: Workspace): Promise<void> {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    setSyncCount((count) => count + 1);
    setSaveError("");
    try {
      await saveWorkspace(userId, workspace);
      workspaceRef.current = workspace;
      lastSavedWorkspaceRef.current = workspace;
      setSavedAt(new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }));
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not save your Supabase workspace.";
      setSaveError(message);
      throw new Error(message);
    } finally {
      setSyncCount((count) => Math.max(0, count - 1));
    }
  }

  function updateWorkspace(update: (current: Workspace) => Workspace): Promise<Workspace> {
    const operation = workspaceWriteQueueRef.current.then(async () => {
      const next = update(workspaceRef.current);
      await persistWorkspace(next);
      workspaceRef.current = next;
      setPolicies(next.policies);
      setImports(next.imports);
      setProfile(next.profile ?? EMPTY_PROFILE);
      setSettings(next.settings ?? DEFAULT_SETTINGS);
      return next;
    });
    workspaceWriteQueueRef.current = operation.then(() => undefined, () => undefined);
    return operation;
  }

  async function retryWorkspaceSave() {
    try {
      await updateWorkspace((current) => current);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not save your workspace.", "error");
    }
  }

  function retryWorkspaceLoad() {
    setLoadError("");
    setLoaded(false);
    setLoadAttempt((attempt) => attempt + 1);
  }

  useEffect(() => { setPageNum(1); }, [search, insurerF, typeF, statusF, followF, sortBy, page]);
  useEffect(() => { setCustomerLimit(60); }, [search, page]);
  useEffect(() => {
    document.documentElement.dataset.appTheme = settings.theme;
    return () => { delete document.documentElement.dataset.appTheme; };
  }, [settings.theme]);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const refreshAtMidnight = () => {
      const now = new Date();
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      timer = setTimeout(() => {
        setPriorityToday(new Date());
        refreshAtMidnight();
      }, midnight.getTime() - now.getTime());
    };
    refreshAtMidnight();
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => () => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
  }, []);

  // ---- analysis ----
  const stats = useMemo(() => computeStats(policies, priorityToday), [policies, priorityToday]);
  const insights = useMemo(() => buildInsights(policies, stats), [policies, stats]);
  const customers = useMemo(() => groupCustomers(policies, priorityToday), [policies, priorityToday]);
  const insurerNames = useMemo(() => stats.byInsurer.map((b) => b.name), [stats]);
  const typeNames = useMemo(() => stats.byType.map((b) => b.name), [stats]);
  const selected = policies.find((p) => p.id === selectedId) ?? null;

  const filtered = useMemo(() => filterPolicyRecords(policies, {
    search, insurer: insurerF, policyType: typeF, status: statusF, followUp: followF, sort: sortBy,
  }, priorityToday), [policies, search, insurerF, typeF, statusF, followF, sortBy, priorityToday]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(pageNum, pages);
  const pageRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const renewals = useMemo(() => summarizeRenewals(policies, priorityToday), [policies, priorityToday]);
  const queueCounts = renewals.counts;
  const queue = useMemo(() => filterRenewalQueue(renewals, windowF, search, insurerF), [renewals, windowF, search, insurerF]);
  const priorityRenewals = useMemo(() => rankPriorityRenewals(renewals.open, priorityToday).slice(0, 20), [renewals, priorityToday]);
  const importCounts = useMemo(() => countRecordsByImport(policies), [policies]);
  const recentPolicies = useMemo(() => [...policies].sort((a, b) => b.importedAt.localeCompare(a.importedAt)).slice(0, 5), [policies]);
  const customerRecords = useMemo(() => {
    const query = search.trim().toLowerCase();
    return customers.filter((customer) => !query || customer.policies.some((policy) => matchesPolicySearch(policy, query)))
      .sort((a, b) => b.policies.length - a.policies.length || a.name.localeCompare(b.name));
  }, [customers, search]);

  // ---- actions ----
  async function setFollowUp(id: string, followUp: FollowUp) {
    if (savingPolicyIds.includes(id)) return;
    setSavingPolicyIds((current) => [...current, id]);
    try {
      await updateWorkspace((current) => ({
        ...current,
        policies: current.policies.map((policy) => policy.id === id ? { ...policy, followUp } : policy),
      }));
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not update the renewal status.", "error");
    } finally {
      setSavingPolicyIds((current) => current.filter((policyId) => policyId !== id));
    }
  }
  async function saveNote(id: string, note: string) {
    try {
      await updateWorkspace((current) => ({
        ...current,
        policies: current.policies.map((policy) => policy.id === id ? { ...policy, note } : policy),
      }));
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not save the policy note.", "error");
      throw error;
    }
  }
  async function deletePolicy(p: Policy) {
    if (!window.confirm(`Delete ${p.customerName}'s policy ${p.policyNumber}? This cannot be undone.`)) return;
    setDeletingPolicyId(p.id);
    try {
      await updateWorkspace((current) => ({ ...current, policies: current.policies.filter((policy) => policy.id !== p.id) }));
      setSelectedId(null);
      notify(`Deleted ${p.customerName}'s policy.`);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not delete the policy.", "error");
    } finally {
      setDeletingPolicyId("");
    }
  }
  async function deleteCustomer(name: string, ids: string[]) {
    const n = ids.length;
    if (!window.confirm(`Delete ${name} and ${n === 1 ? "their 1 policy" : `all ${n} of their policies`}? This cannot be undone.`)) return;
    const gone = new Set(ids);
    setDeletingPolicyId(ids.find((id) => id === selectedId) ?? ids[0] ?? "");
    try {
      await updateWorkspace((current) => ({ ...current, policies: current.policies.filter((policy) => !gone.has(policy.id)) }));
      setSelectedId(null);
      notify(`Deleted ${name} and ${n} ${n === 1 ? "policy" : "policies"}.`);
    } catch (error) {
      notify(error instanceof Error ? error.message : `Could not delete ${name}'s policies.`, "error");
    } finally {
      setDeletingPolicyId("");
    }
  }
  async function removeImport(rec: ImportRecord) {
    if (removingImportIds.includes(rec.id)) return;
    const n = policies.filter((p) => p.importId === rec.id).length;
    if (!window.confirm(`Remove the ${n} records last imported from ${rec.fileName} (${rec.sheetName})? This cannot be undone.`)) return;
    setRemovingImportIds((current) => [...current, rec.id]);
    try {
      await updateWorkspace((current) => ({
        ...current,
        policies: current.policies.filter((policy) => policy.importId !== rec.id),
        imports: current.imports.filter((record) => record.id !== rec.id),
      }));
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not remove the imported records.", "error");
    } finally {
      setRemovingImportIds((current) => current.filter((id) => id !== rec.id));
    }
  }
  async function clearAll() {
    if (!window.confirm("Delete ALL policies and import history from your workspace? Download a backup or Excel file first if you need one.")) return;
    try {
      await updateWorkspace((current) => ({ ...current, policies: [], imports: [] }));
      setBanner(null); setPage("Overview");
      notify("All policy and import data deleted from your workspace.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not delete your workspace data.", "error");
      throw error;
    }
  }
  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    try { await onSignOutAction(); }
    finally { setSigningOut(false); }
  }
  async function onImported(next: Policy[], records: ImportRecord[], summary: ImportSummary) {
    await updateWorkspace((current) => ({ ...current, policies: next, imports: [...records].reverse().concat(current.imports) }));
    setBanner(summary);
    setPage("Overview");
    setSearch(""); setInsurerF("All insurers"); setTypeF("All types"); setStatusF("All statuses"); setFollowF("All follow-ups");
  }
  function notify(msg: string, tone: "ok" | "error" = "ok") {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, msg, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }
  async function saveOnboardingProfile(nextProfile: Profile) {
    await updateWorkspace((current) => ({ ...current, profile: nextProfile }));
  }
  const stamp = () => new Date().toISOString().slice(0, 10);
  const fileBase = () => `PolicyPulse_${(profile.agency || profile.name || "policies").trim().replace(/[^\w]+/g, "-").replace(/^-|-$/g, "") || "policies"}`;
  async function exportRows(list: Policy[], name?: string) {
    if (!list.length) {
      const message = "There are no policies to download yet.";
      notify(message, "error");
      throw new Error(message);
    }
    setExportCount((count) => count + 1);
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    try {
      const { exportPolicies } = await import("@/lib/importer");
      exportPolicies(list, (p) => (isOpen(p) ? statusOf(p) : FOLLOW_UP_LABEL[p.followUp]), name ?? `${fileBase()}_${stamp()}.xlsx`);
      notify(`Downloaded ${list.length.toLocaleString("en-IN")} policies as Excel.`);
    } catch (error) {
      notify(error instanceof Error ? `Could not export policies: ${error.message}` : "Could not export policies.", "error");
      throw error;
    } finally {
      setExportCount((count) => Math.max(0, count - 1));
    }
  }
  async function savePolicy(p: Policy, original: Policy | null) {
    const isEdit = policies.some((x) => x.id === p.id);
    if (savingPolicyIds.includes(p.id)) return;
    setSavingPolicyIds((current) => [...current, p.id]);
    try {
      await updateWorkspace((current) => ({
        ...current,
        policies: current.policies.some((policy) => policy.id === p.id)
          ? current.policies.map((policy) => policy.id === p.id ? (original ? mergePolicyEdit(policy, original, p) : p) : policy)
          : [p, ...current.policies],
      }));
      setForm(null);
      notify(isEdit ? `Saved changes to ${p.customerName}'s policy.` : `Added ${p.customerName}'s policy. Your analysis is updated.`);
      if (!isEdit) { setBanner(null); setSelectedId(p.id); }
    } finally {
      setSavingPolicyIds((current) => current.filter((id) => id !== p.id));
    }
  }
  async function downloadBackup() {
    setExportCount((count) => count + 1);
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    try {
      const { downloadJSON } = await import("@/lib/importer");
      downloadJSON({ app: "PolicyPulse", version: 2, exportedAt: new Date().toISOString(), policies, imports, profile, settings }, `${fileBase()}_backup_${stamp()}.json`);
      notify("Backup downloaded. Keep the file somewhere safe.");
    } catch (error) {
      notify(error instanceof Error ? `Could not download backup: ${error.message}` : "Could not download the backup.", "error");
      throw error;
    } finally {
      setExportCount((count) => Math.max(0, count - 1));
    }
  }
  async function restoreBackup(file: File) {
    let data: BackupData;
    try {
      data = parseBackup(await file.text());
    } catch (error) {
      notify(error instanceof Error ? `Could not read the backup: ${error.message}` : "That file could not be read as a backup.", "error");
      throw error;
    }
    if (!window.confirm(`Replace your Supabase workspace with this backup (${data.policies.length} policies)?`)) return null;
    const next = workspaceFromBackup(data);
    try {
      await updateWorkspace(() => next);
      setWindowF(next.settings.defaultQueueWindow);
      notify(`Restored ${next.policies.length.toLocaleString("en-IN")} policies from backup.`);
      return { profile: next.profile, settings: next.settings };
    } catch (error) {
      notify(error instanceof Error ? `Could not restore the backup: ${error.message}` : "Could not restore the backup.", "error");
      throw error;
    }
  }
  const downloadSample = async () => {
    setExportCount((count) => count + 1);
    try {
      const { downloadTemplate } = await import("@/lib/importer");
      downloadTemplate();
    } catch (error) {
      notify(error instanceof Error ? `Could not download sample: ${error.message}` : "Could not download the sample format.", "error");
    } finally {
      setExportCount((count) => Math.max(0, count - 1));
    }
  };
  const resetFilters = () => { setSearch(""); setInsurerF("All insurers"); setTypeF("All types"); setStatusF("All statuses"); setFollowF("All follow-ups"); };
  const navigate = (nextPage: Page) => {
    setPage(nextPage);
    // Fields not present in a destination should not hide data there silently.
    setSearch("");
    setInsurerF("All insurers");
    setTypeF("All types");
    setStatusF("All statuses");
    setFollowF("All follow-ups");
  };
  const openCustomer = (name: string, phone: string) => { resetFilters(); setSearch(phone || name); setPage("Policy records"); };

  if (!loaded || loadError) return <WorkspaceSkeleton message="Loading your insurance portfolio…" error={loadError || undefined} onRetryAction={retryWorkspaceLoad} />;

  if (!profile.onboarded) {
    return (
      <Onboarding
        userEmail={userEmail}
        initial={{ ...profile, name: profile.name || prettyName(userEmail) }}
        theme={settings.theme}
        onThemeChangeAction={(t: Theme) => setSettings((s) => ({ ...s, theme: t }))}
        onDoneAction={async (p) => {
          await saveOnboardingProfile(p);
          notify(`Welcome, ${p.name.split(" ")[0]}! Add your first Excel or CSV file to get started.`);
        }}
        onSkipAction={async () => {
          await saveOnboardingProfile({ ...profile, onboarded: true });
          notify("Setup skipped. You can complete your profile later in Settings.");
        }}
      />
    );
  }

  const empty = policies.length === 0;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const todayLabel = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).toUpperCase();
  const subtitle: Record<Page, string> = {
    Overview: empty ? "Add your Excel or CSV files and PolicyPulse will analyse them for you." : "Here’s what your data says about your portfolio today.",
    "Policy records": "Search, filter and inspect every policy from every file.",
    Customers: "Customers grouped by phone number, with all of their policies.",
    "Import center": "Bring your spreadsheets into one searchable, traceable data layer.",
    "Renewal action center": "Work through renewals from most to least urgent and track each follow-up.",
    Analytics: "Understand premium, exposure and data quality across your book.",
    "Business Analytics": "See where your premium is concentrated, what renewals are at risk, and which relationships need attention.",
    Settings: "Edit your profile, set preferences and back up your data.",
  };
  const startImport = () => setShowImport(true);

  const emptyState = (
    <section className="panel empty-hero">
      <div className="hero-icon big"><CloudUpload size={28} /></div>
      <h2>Start with your own spreadsheets</h2>
      <p>Add the Excel or CSV files you already use. PolicyPulse cleans the data, finds duplicates, ranks renewals by urgency and builds your analysis in seconds. Imported records are saved to your private Supabase workspace.</p>
      <div className="empty-actions">
        <button className="btn primary" onClick={startImport}><CloudUpload size={16} /> Add Excel / CSV files</button>
        <button className="btn secondary" onClick={() => setForm({ editing: null })}><PlusCircle size={15} /> Add a policy manually</button>
        <button className="btn secondary" disabled={exportCount > 0} onClick={() => { void downloadSample(); }}><Download size={15} /> Download sample format</button>
      </div>
      <div className="steps">
        <div><b>01</b><strong>Add files</strong><small>Any insurer, any column order</small></div><ArrowRight size={17} />
        <div><b>02</b><strong>Check the match</strong><small>Confirm column suggestions</small></div><ArrowRight size={17} />
        <div><b>03</b><strong>Act on insights</strong><small>Renewals ranked by urgency</small></div>
      </div>
    </section>
  );

  return (
    <WorkspaceShell
      page={page} onNavigateAction={navigate} profile={profile} userName={userName} userEmail={userEmail}
      policyCount={policies.length} renewalCount={queueCounts["14"] + queueCounts.overdue}
      theme={settings.theme} syncing={syncing} saveError={saveError} savedAt={savedAt}
    >
        <div className="content page-transition" key={page}>
          <section className="welcome">
            <div>
              <div className="eyebrow"><span /> {todayLabel}</div>
              <h1>{page === "Overview" ? `${greeting}, ${userName.split(" ")[0]}` : page}</h1>
              <p>{subtitle[page]}</p>
            </div>
            {showWorkspaceCreateActions(page, empty) && <div className="welcome-actions">
              <button className="btn secondary" onClick={() => setForm({ editing: null })}><PlusCircle size={16} /> Add policy</button>
              <button className="btn primary" onClick={startImport}><Plus size={17} /> Add files</button>
            </div>}
          </section>

          {saveError && <div className="import-warning"><AlertTriangle size={15} /><span>{saveError}</span><button className="text-action" disabled={syncing} onClick={() => { void retryWorkspaceSave(); }}>{syncing ? <><InlineSpinner /> Retrying…</> : "Retry save"}</button></div>}

          {banner && page === "Overview" && (
            <div className="success-banner">
              <CheckCircle2 size={18} />
              <div>
                <b>Import complete — your analysis is ready below.</b>
                <span>
                  {banner.added.toLocaleString("en-IN")} new {banner.added === 1 ? "policy" : "policies"}
                  {banner.updated ? ` · ${banner.updated} updated` : ""}{banner.unchanged ? ` · ${banner.unchanged} already up to date` : ""}
                  {banner.rejected ? ` · ${banner.rejected} rows skipped (see Import center)` : ""}
                </span>
              </div>
              <button className="icon-button small" onClick={() => setBanner(null)} aria-label="Dismiss"><X size={14} /></button>
            </div>
          )}

          {/* ---------------- OVERVIEW ---------------- */}
          {page === "Overview" && empty && emptyState}
          {page === "Overview" && !empty && (
            <>
              <section className="stats">
                <Stat title="Total policies" value={stats.total.toLocaleString("en-IN")} icon={<FileText size={18} />} tone="blue" foot={`Across ${stats.byInsurer.length} insurer${stats.byInsurer.length === 1 ? "" : "s"}`} />
                <Stat title="Unique customers" value={stats.customers.toLocaleString("en-IN")} icon={<Users size={18} />} tone="purple" foot={`${stats.multiPolicyCustomers} with multiple policies`} />
                <Stat title="Expiring in 30 days" value={stats.due30.length.toLocaleString("en-IN")} icon={<CalendarClock size={18} />} tone="amber" foot={stats.expiredOpen.length ? `${stats.expiredOpen.length} already expired` : "Requires follow-up"} />
                <Stat title="Premium at risk" value={money(stats.premiumAtRisk)} icon={<Gauge size={18} />} tone="green" foot="Due within 30 days" />
              </section>
              {insights.length > 0 && (
                <section className="panel insights">
                  <PanelHead title="What your data says" subtitle="Generated from your files, updated as you work" tag="AUTO ANALYSIS" />
                  <ul>{insights.map((i, k) => <li key={k} className={`insight ${i.tone}`}><Lightbulb size={14} /><span>{i.text}</span></li>)}</ul>
                </section>
              )}
              <section className="panel priority-panel">
                <PanelHead
                  title="Top 20 Priority Renewals"
                  subtitle="Expiry urgency first, then premium and follow-up status. Renewed and lost policies are excluded."
                  action={<button className="text-action" onClick={() => navigate("Renewal action center")}>Open action center <ArrowRight size={13} /></button>}
                />
                <div className="priority-list">
                  {priorityRenewals.map((policy, index) => {
                    const days = daysLeft(policy.expiryDate, priorityToday);
                    const band = days < 0 ? "expired" : days <= 5 ? "critical" : days <= 14 ? "urgent" : days <= 30 ? "attention" : "upcoming";
                    const bandLabel = band === "expired" ? "Expired" : band[0].toUpperCase() + band.slice(1);
                    return (
                      <div className="priority-row" key={policy.id}>
                        <span className="priority-rank">{String(index + 1).padStart(2, "0")}</span>
                        <button className="priority-customer" onClick={() => setSelectedId(policy.id)}>
                          <b>{policy.customerName}</b><small>Policy {policy.policyNumber}</small>
                        </button>
                        <div className="priority-company"><b>{policy.insurer}</b><small>{policy.policyType}</small></div>
                        <div className="priority-expiry">
                          <span className={`priority-band ${band}`}>{bandLabel}</span>
                          <b>{dateLabel(policy.expiryDate)}</b>
                          <small>{days < 0 ? `${Math.abs(days)} day${days === -1 ? "" : "s"} overdue` : days === 0 ? "Due today" : `${days} day${days === 1 ? "" : "s"} remaining`}</small>
                        </div>
                        <div className="priority-premium"><small>Premium</small><b>{policy.premium ? money(policy.premium) : "—"}</b></div>
                        <div className="priority-followup">
                          <span className={`priority-followup-status ${policy.followUp}`}>{FOLLOW_UP_LABEL[policy.followUp]}</span>
                          {policy.followUp === "pending" && <button className="priority-contact" disabled={savingPolicyIds.includes(policy.id)} onClick={() => { void setFollowUp(policy.id, "contacted"); }}>
                            {savingPolicyIds.includes(policy.id) ? <><InlineSpinner /> Updating…</> : "Mark contacted"}
                          </button>}
                        </div>
                        <div className="priority-actions">
                          <ContactActions policy={policy} template={settings.whatsappTemplate} agent={userName} />
                          <button className="action-btn" onClick={() => setSelectedId(policy.id)} title="View details and follow-up notes" aria-label={`View ${policy.customerName} details and notes`}><Pencil size={15} /></button>
                        </div>
                      </div>
                    );
                  })}
                  {!priorityRenewals.length && <div className="priority-empty"><CheckCircle2 size={21} /><b>You’re all caught up!</b><span>There are no policies requiring immediate renewal action.</span></div>}
                </div>
              </section>
              <section className="two-col">
                <div className="panel">
                  <PanelHead title="Portfolio by insurer" subtitle="Policies and renewals due in 30 days" />
                  <div className="insurer-list">
                    {stats.byInsurer.slice(0, 8).map((x, i) => (
                      <button className="insurer-row" key={x.name} onClick={() => { resetFilters(); setInsurerF(x.name); setPage("Policy records"); }}>
                        <div className={`insurer-mark mark-${i % 5}`}>{x.name.split(" ").map((s) => s[0]).join("").slice(0, 3).toUpperCase()}</div>
                        <div className="insurer-main"><div className="between"><b>{x.name}</b><span>{x.count.toLocaleString("en-IN")} policies</span></div><div className="track"><i style={{ width: `${(x.count / stats.total) * 100}%` }} /></div></div>
                        <div className="due-count"><b>{x.due30}</b><small>due in 30d</small></div><ChevronRight size={15} />
                      </button>
                    ))}
                  </div>
                  <button className="panel-link" onClick={() => setPage("Analytics")}>See full analytics <ArrowRight size={14} /></button>
                </div>
                <div className="panel">
                  <PanelHead title="Renewal snapshot" subtitle="Your next workload at a glance" tag="LIVE" />
                  <div className="renewal-snapshot">
                    <div><b>{stats.expiredOpen.length}</b><span>Expired and still open</span></div>
                    <div><b>{stats.due7.length}</b><span>Expiring in 7 days</span></div>
                    <div><b>{stats.due30.length}</b><span>Expiring in 30 days</span></div>
                    <div><b>{money(stats.premiumAtRisk)}</b><span>Premium at risk</span></div>
                  </div>
                  <button className="panel-link" onClick={() => navigate("Renewal action center")}>Open action center <ArrowRight size={14} /></button>
                </div>
              </section>
              <section className="panel" style={{ marginBottom: 17 }}>
                <PanelHead title="Renewals by month" subtitle="Open policies expiring over the next 12 months" />
                <ColumnChart buckets={stats.timeline} />
              </section>
              <section className="lower">
                <div className="panel table-panel">
                  <PanelHead title="Most recently imported" subtitle="Latest records from your files" action={<button className="text-action" onClick={() => { setSortBy("imported"); setPage("Policy records"); }}>View all <ArrowRight size={13} /></button>} />
                  <PolicyTable policies={recentPolicies} onSelectAction={(p) => setSelectedId(p.id)} />
                </div>
                <div className="panel">
                  <PanelHead title="Recent imports" subtitle="Files you have added" />
                  <div className="recent-imports">
                    {imports.slice(0, 4).map((x) => (
                      <div className="import-item" key={x.id}><div className="file-icon"><FileSpreadsheet size={17} /></div><div className="import-copy"><b>{x.fileName}</b><span>{(x.added + x.updated).toLocaleString("en-IN")} records · {new Date(x.importedAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}</span></div><span className="check"><Check size={13} /></span></div>
                    ))}
                  </div>
                  <button className="panel-link" onClick={() => setPage("Import center")}>View import history <ArrowRight size={14} /></button>
                </div>
              </section>
            </>
          )}

          {/* ---------------- ANALYTICS ---------------- */}
          {page === "Analytics" && (
            <AnalyticsDashboard
              policies={policies}
              today={priorityToday}
              insurers={insurerNames}
              policyTypes={typeNames}
              onSelectPolicyAction={setSelectedId}
            />
          )}

          {/* ---------------- BUSINESS ANALYTICS ---------------- */}
          {page === "Business Analytics" && (
            <BusinessAnalyticsDashboard
              policies={policies}
              today={priorityToday}
              onSelectPolicyAction={setSelectedId}
              onImportAction={startImport}
            />
          )}

          {/* ---------------- SETTINGS ---------------- */}
          {page === "Settings" && (
            <SettingsPage
              userEmail={userEmail} profile={profile} settings={settings} policies={policies}
              onSaveProfileAction={async (p) => {
                await updateWorkspace((current) => ({ ...current, profile: p }));
                notify("Profile saved.");
              }}
              onSaveSettingsAction={async (st) => {
                const nextSettings = { ...st, theme: settings.theme };
                await updateWorkspace((current) => ({ ...current, settings: { ...nextSettings, theme: current.settings?.theme ?? nextSettings.theme } }));
                setWindowF(nextSettings.defaultQueueWindow);
                notify("Preferences saved.");
              }}
              onThemeChangeAction={(t) => setSettings((prev) => ({ ...prev, theme: t }))}
              onDownloadExcelAction={() => exportRows(policies)} onDownloadBackupAction={downloadBackup} onRestoreBackupAction={restoreBackup}
              onClearAllAction={clearAll} onSignOutAction={signOut} notifyAction={notify}
            />
          )}

          {/* ---------------- CUSTOMERS ---------------- */}
          {page === "Customers" && (empty ? emptyState : (
            <section className="panel directory">
              <PanelHead title="Customer directory" subtitle="Policies are grouped by mobile number (or email, then name)" tag={`${customerRecords.length.toLocaleString("en-IN")} customers`} />
              <div className="toolbar"><div className="search"><Search size={16} aria-hidden="true" /><input aria-label="Search customers" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search customers…" /></div></div>
              {(() => {
                const list = customerRecords;
                return (
                  <>
                    <div className="customer-grid">
                      {list.slice(0, customerLimit).map((c, i) => (
                        <div className="customer-card-wrap" key={c.key}>
                          <button className="customer-card" onClick={() => openCustomer(c.name, c.phone)}>
                            <div className={`customer-avatar avatar-${i % 5}`}>{initials(c.name)}</div>
                            <div><b>{c.name}</b><span>{c.phone || c.email || "No contact details"}</span><small>{c.policies.length} polic{c.policies.length === 1 ? "y" : "ies"} · {money(c.premium)}{c.nextExpiry ? ` · next ${dateLabel(c.nextExpiry)}` : ""}</small></div>
                            <ArrowRight size={15} />
                          </button>
                          <button className="customer-delete" disabled={deletingPolicyId !== ""} onClick={() => { void deleteCustomer(c.name, c.policies.map((p) => p.id)); }} aria-label={`Delete ${c.name}`} title="Delete customer and all their policies"><Trash2 size={14} /></button>
                        </div>
                      ))}
                    </div>
                    {list.length > customerLimit && <button className="panel-link" onClick={() => setCustomerLimit((n) => n + 60)}>Show more ({list.length - customerLimit} remaining)</button>}
                    {!list.length && <div className="empty"><Search size={20} /><b>No matching customers</b></div>}
                  </>
                );
              })()}
            </section>
          ))}

          {/* ---------------- IMPORT CENTER ---------------- */}
          {page === "Import center" && (
            <section className="panel import-center">
              <div className="import-hero">
                <div className="hero-icon"><CloudUpload size={25} /></div>
                <div><h2>Add insurance data</h2><p>Upload XLSX, XLS or CSV files from any insurer. Re-upload whenever you get fresh sheets — matching policies are updated, not duplicated.</p></div>
                <button className="btn secondary" disabled={exportCount > 0} onClick={() => { void downloadSample(); }}><Download size={15} /> Sample format</button>
                <button className="btn primary" onClick={startImport}><CloudUpload size={16} /> Add files</button>
              </div>
              <div className="steps">
                <div><b>01</b><strong>Add files</strong><small>Several at once</small></div><ArrowRight size={17} />
                <div><b>02</b><strong>Match columns</strong><small>Auto-suggested</small></div><ArrowRight size={17} />
                <div><b>03</b><strong>Analyse</strong><small>Instant insights</small></div>
              </div>
              <PanelHead title="Import history" subtitle="Files imported into your Supabase workspace" />
              {!imports.length && <div className="empty"><FileSpreadsheet size={20} /><b>No files imported yet</b><span>Your imports will be listed here.</span></div>}
              {imports.map((x) => {
                const live = importCounts.get(x.id) ?? 0;
                return (
                  <div className="history-row" key={x.id}>
                    <div className="file-icon"><FileSpreadsheet size={17} /></div>
                    <div className="import-copy"><b>{x.fileName} <small>· {x.sheetName}</small></b><span>{x.added} new · {x.updated} updated · {x.unchanged} unchanged{x.rejected ? ` · ${x.rejected} skipped` : ""} · {new Date(x.importedAt).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</span></div>
                    <button className="btn secondary small-btn" disabled={!live || removingImportIds.includes(x.id)} onClick={() => { void removeImport(x); }}>
                      {removingImportIds.includes(x.id) ? <><InlineSpinner /> Removing…</> : <><Trash2 size={13} /> Remove {live} records</>}
                    </button>
                  </div>
                );
              })}
              <div className="import-data-note"><ShieldCheck size={16} /><p>Imported records belong to your account. Full exports, backups, restores and workspace deletion are managed in <button className="text-action" onClick={() => setPage("Settings")}>Settings → Data & backup</button>.</p></div>
            </section>
          )}

          {/* ---------------- RENEWAL ACTION CENTER ---------------- */}
          {page === "Renewal action center" && (empty ? emptyState : (
            <section className="panel directory">
              <PanelHead title="Priority renewal queue" subtitle="Call, message and mark each renewal as you go. Closed items leave the queue." action={
                <button className="btn secondary" disabled={exportCount > 0 || !queue.length} onClick={() => { void exportRows(queue, "renewal-queue.xlsx").catch(() => undefined); }}>
                  {exportCount ? <><InlineSpinner /> Exporting…</> : <><Download size={14} /> Export</>}
                </button>
              } />
              <div className="chips queue-chips">
                {([["overdue", "Overdue"], ["7", "Next 7 days"], ["14", "Next 14 days"], ["30", "Next 30 days"], ["60", "Next 60 days"]] as [Window, string][]).map(([k, label]) => (
                  <button key={k} aria-pressed={windowF === k} className={`chip-btn ${windowF === k ? "active" : ""} ${k === "overdue" ? "late" : ""}`} onClick={() => setWindowF(k)}>{label} <b>{queueCounts[k]}</b></button>
                ))}
              </div>
              <div className="toolbar">
                <div className="search"><Search size={16} aria-hidden="true" /><input aria-label="Search policies" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, phone, policy number…" /></div>
                <select aria-label="Filter by insurer" value={insurerF} onChange={(e) => setInsurerF(e.target.value)}><option>All insurers</option>{insurerNames.map((i) => <option key={i}>{i}</option>)}</select>
              </div>
              <div className="queue">
                {queue.slice(0, 100).map((p) => {
                  const d = daysLeft(p.expiryDate, priorityToday);
                  return (
                    <div className="queue-row" key={p.id}>
                      <div className={`days-badge ${d <= 5 ? "critical" : d <= 14 ? "urgent" : "attention"}`}><b>{Math.abs(d)}</b><small>{d < 0 ? "LATE" : d === 1 ? "DAY" : "DAYS"}</small></div>
                      <button className="queue-main" onClick={() => setSelectedId(p.id)}>
                        <b>{p.customerName}</b>
                        <span>{p.policyType} · {p.insurer} · <code>{p.policyNumber}</code></span>
                        <small>{dateLabel(p.expiryDate)} · {dueText(p.expiryDate)}{p.premium ? ` · ${money(p.premium)}` : ""}</small>
                      </button>
                      <div className="queue-actions">
                        <ContactActions policy={p} template={settings.whatsappTemplate} agent={userName} />
                        <select className="followup-select" value={p.followUp} disabled={savingPolicyIds.includes(p.id)} onChange={(e) => { void setFollowUp(p.id, e.target.value as FollowUp); }} aria-label={`Follow-up status for ${p.customerName}`}>
                          {FOLLOW_UP_ORDER.map((k) => <option key={k} value={k}>{FOLLOW_UP_LABEL[k]}</option>)}
                        </select>
                        {savingPolicyIds.includes(p.id) && <InlineSpinner label="Updating renewal status" />}
                      </div>
                    </div>
                  );
                })}
                {!queue.length && <div className="empty"><CheckCircle2 size={22} /><b>All clear</b><span>No open renewals in this window.</span></div>}
              </div>
              <div className="table-footer">Showing <b>{Math.min(queue.length, 100)}</b> of <b>{queue.length}</b>{queue.length > 100 ? " — narrow the window or search to see the rest" : ""}</div>
            </section>
          ))}

          {/* ---------------- POLICY RECORDS ---------------- */}
          {page === "Policy records" && (empty ? emptyState : (
            <section className="panel directory">
              <PanelHead title="All policy records" subtitle="Search, filter and inspect source records across your files." action={<button className="btn secondary" disabled={exportCount > 0 || !filtered.length} onClick={() => { void exportRows(filtered).catch(() => undefined); }}>
                {exportCount ? <><InlineSpinner /> Exporting…</> : <><Download size={14} /> Export</>}
              </button>} />
              <div className="toolbar">
                <div className="search"><Search size={16} aria-hidden="true" /><input aria-label="Search policies" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, phone, policy number…" /></div>
                <select aria-label="Filter by insurer" value={insurerF} onChange={(e) => setInsurerF(e.target.value)}><option>All insurers</option>{insurerNames.map((i) => <option key={i}>{i}</option>)}</select>
                <select aria-label="Filter by policy type" value={typeF} onChange={(e) => setTypeF(e.target.value)}><option>All types</option>{typeNames.map((t) => <option key={t}>{t}</option>)}</select>
                <select aria-label="Filter by renewal urgency" value={statusF} onChange={(e) => setStatusF(e.target.value)}><option>All statuses</option>{STATUS_ORDER.map((s) => <option key={s}>{s}</option>)}<option>Renewed</option><option>Lost</option></select>
                <select aria-label="Filter by follow-up status" value={followF} onChange={(e) => setFollowF(e.target.value)}><option>All follow-ups</option>{FOLLOW_UP_ORDER.map((k) => <option key={k} value={k}>{FOLLOW_UP_LABEL[k]}</option>)}</select>
                <select value={sortBy} onChange={(e) => setSortBy(e.target.value as SortKey)} aria-label="Sort">
                  <option value="urgent">Most urgent first</option><option value="latest">Latest expiry first</option><option value="premium">Highest premium</option><option value="name">Customer A–Z</option><option value="imported">Recently imported</option>
                </select>
                <button className="btn secondary" onClick={resetFilters}><SlidersHorizontal size={14} /> Reset</button>
              </div>
              <PolicyTable policies={pageRows} onSelectAction={(p) => setSelectedId(p.id)} />
              <div className="table-footer">
                Showing <b>{filtered.length ? (safePage - 1) * PAGE_SIZE + 1 : 0}–{Math.min(filtered.length, safePage * PAGE_SIZE)}</b> of <b>{filtered.length.toLocaleString("en-IN")}</b> matching ({policies.length.toLocaleString("en-IN")} total)
                <span className="pager">
                  <button className="btn secondary small-btn" disabled={safePage <= 1} onClick={() => setPageNum(safePage - 1)}>Previous</button>
                  <em>Page {safePage} of {pages}</em>
                  <button className="btn secondary small-btn" disabled={safePage >= pages} onClick={() => setPageNum(safePage + 1)}>Next</button>
                </span>
              </div>
            </section>
          ))}

          <footer className="footer"><span>© 2026 PolicyPulse · Insurance data intelligence</span><span><i /> Private Supabase workspace</span></footer>
        </div>

      {/* ---------------- POLICY DRAWER ---------------- */}
      {selected && (
        <Dialog variant="drawer" label={`Policy details for ${selected.customerName}`} busy={deletingPolicyId === selected.id} onCloseAction={() => setSelectedId(null)}>
            <div className="drawer-head"><div><small>POLICY RECORD</small><h2>Policy details</h2></div><button className="icon-button" disabled={deletingPolicyId === selected.id} onClick={() => setSelectedId(null)} aria-label="Close"><X size={18} /></button></div>
            <div className="customer-summary"><div className="large-avatar">{initials(selected.customerName)}</div><div><h3>{selected.customerName}</h3><p>{selected.phone || "No phone number"}</p><span>{selected.email || "No email provided"}</span></div></div>
            <div className="status-row"><StatusPill policy={selected} /><span>{isOpen(selected) ? dueText(selected.expiryDate) : FOLLOW_UP_LABEL[selected.followUp]}</span></div>

            <div className="drawer-section">
              <h4>FOLLOW-UP</h4>
              <fieldset className="form-fieldset" disabled={deletingPolicyId === selected.id}>
              <div className="contact-row"><ContactActions policy={selected} template={settings.whatsappTemplate} agent={userName} variant="buttons" emailSubject={false} /></div>
              <label className="field-label">Status
                <select aria-label="Follow-up status" value={selected.followUp} disabled={savingPolicyIds.includes(selected.id)} onChange={(e) => { void setFollowUp(selected.id, e.target.value as FollowUp); }}>
                  {FOLLOW_UP_ORDER.map((k) => <option key={k} value={k}>{FOLLOW_UP_LABEL[k]}</option>)}
                </select>
                {savingPolicyIds.includes(selected.id) && <InlineSpinner label="Updating renewal status" />}
              </label>
              <PolicyNote key={selected.id} policy={selected} onSaveAction={saveNote} />
              </fieldset>
            </div>

            <div className="drawer-section">
              <h4>POLICY INFORMATION</h4>
              <Pair label="Policy number" value={selected.policyNumber} />
              <Pair label="Insurance company" value={selected.insurer} />
              <Pair label="Policy type" value={selected.policyType} />
              <Pair label="Annual premium" value={selected.premium ? money(selected.premium) : "—"} />
              <Pair label="Start date" value={dateLabel(selected.startDate)} />
              <Pair label="Expiry date" value={dateLabel(selected.expiryDate)} />
            </div>

            <div className="drawer-section">
              <div className="source-title"><h4>SOURCE PROVENANCE</h4><span><ShieldCheck size={12} /> TRACEABLE</span></div>
              <div className="source-card"><div className="file-icon"><FileSpreadsheet size={18} /></div>{selected.sourceSheet === "Manual entry" ? <div><b>Entered manually</b><span>Added inside PolicyPulse</span></div> : <div><b>{selected.sourceFile}</b><span>Worksheet: {selected.sourceSheet}</span><span>Excel row: {selected.sourceRow}</span></div>}</div>
              <p className="source-note">{selected.sourceSheet === "Manual entry" ? "You typed this record in yourself. Use Edit to correct any detail." : "This record came from the file above. If a number looks wrong, open that file at the row shown, or use Edit to fix it here."}</p>
            </div>

            {(() => {
              const others = policies.filter((p) => p.id !== selected.id && customerKey(p) === customerKey(selected));
              return others.length > 0 && (
                <div className="drawer-section">
                  <h4>OTHER POLICIES OF THIS CUSTOMER</h4>
                  {others.slice(0, 5).map((o) => <button key={o.id} className="mini-link" onClick={() => setSelectedId(o.id)}><span>{o.policyType} · {o.insurer}</span><small>{dateLabel(o.expiryDate)}</small></button>)}
                </div>
              );
            })()}

            <div className="drawer-actions">
              <button className="btn secondary danger" disabled={deletingPolicyId === selected.id} onClick={() => { void deletePolicy(selected); }}>
                {deletingPolicyId === selected.id ? <><InlineSpinner /> Deleting…</> : <><Trash2 size={14} /> Delete policy</>}
              </button>
              <button className="btn secondary" onClick={() => setForm({ editing: selected })} disabled={deletingPolicyId === selected.id}><Pencil size={14} /> Edit</button>
              <button className="btn primary" onClick={() => setSelectedId(null)} disabled={deletingPolicyId === selected.id}>Done</button>
            </div>
        </Dialog>
      )}

      {showImport && <ImportModal existing={policies} onDoneAction={onImported} onCloseAction={() => setShowImport(false)} />}
      {form && <PolicyForm editing={form.editing} existing={policies} onSaveAction={savePolicy} onCloseAction={() => setForm(null)} />}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => <div key={t.id} className={`toast ${t.tone}`}>{t.tone === "ok" ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}<span>{t.msg}</span></div>)}
      </div>
    </WorkspaceShell>
  );
}
