/**
 * Permission catalogue. Roles are editable bundles of these keys; the server checks
 * the key on every action (hiding a button is never the only protection).
 */
export const PERMISSIONS = {
  "dashboard.view": "View dashboards",
  "finance.view_amounts": "See money amounts, costs and prices",
  "livestock.view": "View animals and groups",
  "livestock.manage": "Create and edit animals, groups, weights and transfers",
  "feed.view": "View feeding plans and runs",
  "feed.manage": "Create feeding plans and post feeding runs",
  "inventory.view": "View inventory",
  "inventory.manage": "Create items and post receipts, issues and transfers",
  "inventory.adjust": "Post stock adjustments and counts",
  "stock.override_negative": "Allow stock to go below zero with a reason",
  "purchasing.view": "View suppliers and purchases",
  "purchasing.manage": "Create and post purchases",
  "sales.view": "View customers and sales",
  "sales.manage": "Create and post sales",
  "finance.view": "View accounts, journal and balances",
  "finance.manage": "Record payments and expenses",
  "finance.journal": "Post manual journal entries",
  "finance.reverse": "Reverse posted documents",
  "finance.close_period": "Close and reopen accounting periods",
  "veterinary.view": "View veterinary records",
  "veterinary.manage": "Record veterinary events and schedules",
  "land.view": "View fields, plots and crops",
  "land.manage": "Manage fields, plots, crops and operations",
  "payroll.view": "View employees and payroll",
  "payroll.manage": "Manage employees, attendance and payroll",
  "reports.view": "View and export reports",
  "imports.manage": "Import data from Excel/CSV",
  "data.verify": "Verify historical and imported records",
  "settings.manage": "Change farm settings and reference data",
  "users.manage": "Manage users and roles",
} as const;

export type PermissionKey = keyof typeof PERMISSIONS;
export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as PermissionKey[];

const VIEW_ALL = ALL_PERMISSIONS.filter((p) => p.endsWith(".view"));

/** Starting roles. The owner can edit these or create new ones later. */
export const DEFAULT_ROLES: { key: string; name: string; description: string; permissions: PermissionKey[] }[] = [
  { key: "owner", name: "Owner", description: "Full access", permissions: ALL_PERMISSIONS },
  {
    key: "manager", name: "Farm manager", description: "All operations and approvals, no user management",
    permissions: ALL_PERMISSIONS.filter((p) => !["users.manage", "finance.close_period"].includes(p)),
  },
  {
    key: "accountant", name: "Accountant", description: "Financial records and reports",
    permissions: [...VIEW_ALL, "dashboard.view", "finance.view_amounts", "purchasing.manage", "sales.manage",
      "finance.manage", "finance.journal", "payroll.manage", "reports.view"],
  },
  {
    key: "livestock_supervisor", name: "Livestock supervisor", description: "Animals, weights, feeding and vet; no money figures",
    permissions: ["dashboard.view", "livestock.view", "livestock.manage", "feed.view", "feed.manage",
      "veterinary.view", "veterinary.manage", "inventory.view"],
  },
  {
    key: "storekeeper", name: "Storekeeper", description: "Stock movements without values",
    permissions: ["inventory.view", "inventory.manage", "feed.view"],
  },
  { key: "viewer", name: "Viewer", description: "Read-only", permissions: [...VIEW_ALL, "dashboard.view", "reports.view", "finance.view_amounts"] },
];
