export type Role = "platform_admin" | "researcher" | "org_admin" | "caseworker" | "viewer" | "rcs_member";

export type Action =
  | "case:read"
  | "case:write"
  | "case:delete"
  | "hold:request"
  | "hold:decide"
  | "guarantee:read"
  | "guarantee:write"
  | "cost:write"
  | "governance:read"
  | "governance:write"
  | "mheg:write"
  | "members:manage"
  | "audit:read"
  | "org_research:read"
  | "platform_research:read"
  | "platform_inbox:read"
  | "accounts:manage";

const ORG_READ: Action[] = ["case:read", "guarantee:read", "governance:read", "org_research:read"];

const GRANTS: Record<Role, Action[]> = {
  viewer: ORG_READ,
  caseworker: [...ORG_READ, "case:write", "hold:request", "cost:write", "governance:write", "mheg:write"],
  org_admin: [
    ...ORG_READ,
    "case:write",
    "case:delete",
    "hold:request",
    "hold:decide",
    "guarantee:write",
    "cost:write",
    "governance:write",
    "mheg:write",
    "members:manage",
    "audit:read",
  ],
  // Researchers see aggregated, anonymised data only — never case details.
  researcher: ["platform_research:read"],
  // Account changes need a second platform admin's approval (src/lib/platform/admin-actions.ts).
  platform_admin: ["platform_research:read", "platform_inbox:read", "accounts:manage"],
  // Research Credit Sharing members act only inside /rcs; see src/lib/rcs/auth.ts.
  rcs_member: [],
};

export function can(role: Role, action: Action): boolean {
  return GRANTS[role]?.includes(action) ?? false;
}

export function isOrgRole(role: Role): boolean {
  return role === "org_admin" || role === "caseworker" || role === "viewer";
}
