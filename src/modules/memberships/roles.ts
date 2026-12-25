/** Wedding member roles (PRD 9.4). Shared by server and browser code. */
export const ROLES = ["ADMIN", "MANAGER"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = { ADMIN: "Admin", MANAGER: "Manager" };

/** One-line explanations shown under the role choice (Stitch Wedding Members). */
export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  MANAGER: "Manager: can plan events, guests, tasks and expenses.",
  ADMIN: "Admin: can also invite and manage members.",
};
