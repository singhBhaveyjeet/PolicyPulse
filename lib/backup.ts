import type { ImportRecord, Policy, Profile, Settings } from "./types";
import { mergeProfile, mergeSettings } from "./settings";

export type BackupData = {
  app: "PolicyPulse";
  version?: number;
  policies: Policy[];
  imports?: ImportRecord[];
  profile?: Profile;
  settings?: Settings;
};

/** Keep the existing backup acceptance contract, now independently testable. */
export function parseBackup(text: string): BackupData {
  const data: unknown = JSON.parse(text);
  if (!data || typeof data !== "object") throw new Error("That does not look like a PolicyPulse backup file.");
  const backup = data as Partial<BackupData>;
  if (backup.app !== "PolicyPulse" || !Array.isArray(backup.policies) ||
    !backup.policies.every((policy) => policy && typeof policy.id === "string" &&
      typeof policy.customerName === "string" && typeof policy.policyNumber === "string" && /^\d{4}-\d{2}-\d{2}$/.test(policy.expiryDate))) {
    throw new Error("That does not look like a PolicyPulse backup file.");
  }
  return backup as BackupData;
}

export function workspaceFromBackup(backup: BackupData) {
  return {
    policies: backup.policies,
    imports: Array.isArray(backup.imports) ? backup.imports : [],
    profile: { ...mergeProfile(backup.profile), onboarded: true },
    settings: mergeSettings(backup.settings),
  };
}
