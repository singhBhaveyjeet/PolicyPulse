"use client";

import { useState, type ReactNode } from "react";
import {
  Activity, CalendarClock, CheckCircle2, ChevronRight, CloudUpload, FileText, Gauge,
  LayoutDashboard, Menu, Settings as SettingsIcon, ShieldCheck, Users, X, AlertCircle,
} from "lucide-react";
import type { Profile, Theme } from "@/lib/types";
import type { WorkspacePage } from "@/lib/navigation";
import { Avatar } from "./ui";
import { InlineSpinner } from "./Loading";
import Dialog from "./Dialog";

const navigation = [
  { label: "Overview", icon: LayoutDashboard, group: "WORKSPACE" },
  { label: "Policy records", icon: FileText, group: "WORKSPACE" },
  { label: "Customers", icon: Users, group: "WORKSPACE" },
  { label: "Renewal action center", icon: CalendarClock, group: "WORKSPACE" },
  { label: "Import center", icon: CloudUpload, group: "DATA & INSIGHTS" },
  { label: "Analytics", icon: Activity, group: "DATA & INSIGHTS" },
  { label: "Business Analytics", icon: Gauge, group: "DATA & INSIGHTS" },
  { label: "Settings", icon: SettingsIcon, group: "ACCOUNT" },
] as const;

type Props = {
  children: ReactNode;
  page: WorkspacePage;
  onNavigateAction: (page: WorkspacePage) => void;
  profile: Profile;
  userName: string;
  userEmail: string;
  policyCount: number;
  renewalCount: number;
  theme: Theme;
  syncing: boolean;
  saveError: string;
  savedAt: string;
};

export default function WorkspaceShell(props: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const { page, userName, profile, onNavigateAction, syncing, saveError, savedAt } = props;
  const navigate = (next: WorkspacePage) => {
    onNavigateAction(next);
    setMenuOpen(false);
  };
  const sidebar = (
    <>
      <div className="sidebar-brand"><img src="/policypulse-logo.png" alt="PolicyPulse" className="brand-logo" /><span>INSURANCE WORKSPACE</span></div>
      <div className="workspace">
        <span className="workspace-agency"><ShieldCheck size={18} aria-hidden="true" /></span>
        <div><b>{profile.agency || "My workspace"}</b><small>{props.policyCount.toLocaleString("en-IN")} policy records</small></div>
      </div>
      <nav aria-label="Workspace navigation" className="workspace-nav">
        {["WORKSPACE", "DATA & INSIGHTS", "ACCOUNT"].map((group) => (
          <div className="nav-group" key={group}>
            <span className="nav-label">{group}</span>
            {navigation.filter((item) => item.group === group).map((item) => {
              const Icon = item.icon;
              return (
                <button key={item.label} type="button" className={`nav-item ${page === item.label ? "active" : ""}`} onClick={() => navigate(item.label)} aria-current={page === item.label ? "page" : undefined}>
                  <Icon size={18} aria-hidden="true" /><span>{item.label}</span>
                  {item.label === "Renewal action center" && props.renewalCount > 0 && <em aria-label={`${props.renewalCount} upcoming or overdue renewals`}>{props.renewalCount > 99 ? "99+" : props.renewalCount}</em>}
                </button>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="side-bottom">
        <div className="workspace-security"><ShieldCheck size={15} aria-hidden="true" /><span>Private account workspace</span></div>
        <div className="profile">
          <Avatar photo={profile.photo} name={userName} className="profile-avatar" />
          <div><b>{userName}</b><small title={props.userEmail}>{props.userEmail}</small></div>
        </div>
      </div>
    </>
  );
  return (
    <div className="shell" data-theme={props.theme}>
      <a href="#workspace-content" className="skip-link">Skip to workspace content</a>
      <aside className="sidebar">{sidebar}</aside>
      <main className="main">
        <header className="topbar">
          <div className="topbar-location">
            <button type="button" className="icon-button mobile-menu" aria-label="Open workspace navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}><Menu size={20} /></button>
            <div className="crumb"><span>{profile.agency || "Workspace"}</span><ChevronRight size={14} aria-hidden="true" /><b>{page}</b></div>
          </div>
          <div className={`sync-status ${saveError ? "error" : syncing ? "syncing" : ""}`} role="status" title={saveError || "Policy records are saved to your authenticated workspace"}>
            {syncing ? <InlineSpinner /> : saveError ? <AlertCircle size={14} /> : <CheckCircle2 size={14} />}
            <span>{syncing ? "Saving changes" : saveError ? "Changes not saved" : savedAt ? `Saved ${savedAt}` : "Workspace connected"}</span>
          </div>
        </header>
        <div id="workspace-content" tabIndex={-1}>{props.children}</div>
      </main>
      {menuOpen && <Dialog variant="navigation" label="Workspace navigation" onCloseAction={() => setMenuOpen(false)}>
        <button className="icon-button navigation-close" aria-label="Close navigation" onClick={() => setMenuOpen(false)}><X size={20} /></button>
        {sidebar}
      </Dialog>}
    </div>
  );
}
