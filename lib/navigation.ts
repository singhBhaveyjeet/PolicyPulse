export const WORKSPACE_PAGES = [
  "Overview", "Policy records", "Customers", "Import center",
  "Renewal action center", "Analytics", "Business Analytics", "Settings",
] as const;

export type WorkspacePage = typeof WORKSPACE_PAGES[number];

/** The empty state and Import center own their actions; never duplicate them above. */
export function showWorkspaceCreateActions(page: WorkspacePage, empty: boolean): boolean {
  return !empty && (page === "Overview" || page === "Policy records" || page === "Customers");
}
