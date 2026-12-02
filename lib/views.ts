import type { Policy, QueueWindow } from "./types";
import { daysLeft, isOpen, statusOf } from "./analysis";

export type PolicySort = "urgent" | "latest" | "premium" | "name" | "imported";

export type RecordFilters = {
  search: string;
  insurer: string;
  policyType: string;
  status: string;
  followUp: string;
  sort: PolicySort;
};

/** One search contract for records, customers, and the renewal queue. */
export function matchesPolicySearch(policy: Policy, query: string): boolean {
  if (!query) return true;
  const digits = query.replace(/\D/g, "");
  if (digits.length >= 3 && policy.phone.replace(/\D/g, "").includes(digits)) return true;
  return [policy.customerName, policy.email, policy.policyNumber, policy.insurer, policy.policyType, policy.phone]
    .some((value) => value.toLowerCase().includes(query));
}

const byExpiry = (a: Policy, b: Policy) => a.expiryDate.localeCompare(b.expiryDate);
const sorters: Record<PolicySort, (a: Policy, b: Policy) => number> = {
  urgent: (a, b) => Number(!isOpen(a)) - Number(!isOpen(b)) || byExpiry(a, b),
  latest: (a, b) => byExpiry(b, a),
  premium: (a, b) => b.premium - a.premium,
  name: (a, b) => a.customerName.localeCompare(b.customerName),
  imported: (a, b) => b.importedAt.localeCompare(a.importedAt) || a.sourceRow - b.sourceRow,
};

export function filterPolicyRecords(policies: Policy[], filters: RecordFilters, today: Date): Policy[] {
  const query = filters.search.trim().toLowerCase();
  return policies.filter((policy) =>
    matchesPolicySearch(policy, query) &&
    (filters.insurer === "All insurers" || policy.insurer === filters.insurer) &&
    (filters.policyType === "All types" || policy.policyType === filters.policyType) &&
    (filters.status === "All statuses" || (
      filters.status === "Renewed" ? policy.followUp === "renewed" :
      filters.status === "Lost" ? policy.followUp === "lost" :
      isOpen(policy) && statusOf(policy, today) === filters.status
    )) &&
    (filters.followUp === "All follow-ups" || policy.followUp === filters.followUp),
  ).sort(sorters[filters.sort]);
}

/** The cumulative windows intentionally overlap, matching the existing queue. */
export function summarizeRenewals(policies: Policy[], today: Date) {
  const open: Policy[] = [];
  const daysById = new Map<string, number>();
  const counts: Record<QueueWindow, number> = { overdue: 0, "7": 0, "14": 0, "30": 0, "60": 0 };
  let urgentCount = 0;
  for (const policy of policies) {
    if (!isOpen(policy)) continue;
    const days = daysLeft(policy.expiryDate, today);
    open.push(policy);
    daysById.set(policy.id, days);
    if (days <= 5) urgentCount++;
    if (days < 0) counts.overdue++;
    else if (days >= 0) {
      for (const window of ["7", "14", "30", "60"] as const) {
        if (days <= Number(window)) counts[window]++;
      }
    }
  }
  return { open, daysById, counts, urgentCount };
}

export function filterRenewalQueue(
  summary: ReturnType<typeof summarizeRenewals>,
  window: QueueWindow,
  search: string,
  insurer: string,
): Policy[] {
  const query = search.trim().toLowerCase();
  return summary.open.filter((policy) => {
    const days = summary.daysById.get(policy.id) ?? Number.NaN;
    return (window === "overdue" ? days < 0 : days >= 0 && days <= Number(window)) &&
      matchesPolicySearch(policy, query) && (insurer === "All insurers" || policy.insurer === insurer);
  }).sort((a, b) => byExpiry(a, b) || b.premium - a.premium);
}

/** Avoid an entire policy scan for every row of import history. */
export function countRecordsByImport(policies: Policy[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const policy of policies) counts.set(policy.importId, (counts.get(policy.importId) ?? 0) + 1);
  return counts;
}
