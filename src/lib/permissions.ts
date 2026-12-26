export const PERMISSIONS = {
  overview: "See the overview and its figures",
  "users.view": "Look up members",
  "users.moderate": "Warn, restrict, suspend and sign out members",
  "sellers.review": "Review seller applications and badges",
  "listings.moderate": "Hide, feature and remove listings",
  "categories.manage": "Edit categories and listing rules",
  "orders.view": "Look up orders",
  "disputes.resolve": "Decide disputes",
  "finance.view": "See payments, fees and payouts",
  "finance.refund": "Issue refunds",
  "support.manage": "Work the support queue",
  "reports.manage": "Work the report queue",
  "ai.manage": "Join AI chats and edit AI knowledge",
  "audit.view": "Read the audit log",
  "settings.manage": "Change platform settings",
  "system.view": "See system health",
} as const;
export type Permission = keyof typeof PERMISSIONS;
export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as Permission[];
export function hasPermission(u: { role: string; status: string; permissions: string[] } | null | undefined, p: Permission) {
  if (!u || u.status !== "active") return false;
  return u.role === "founder" || u.permissions.includes(p);
}
export const isStaff = (u: { role: string; status: string; permissions: string[] } | null | undefined) =>
  !!u && u.status === "active" && (u.role === "founder" || u.permissions.length > 0);
