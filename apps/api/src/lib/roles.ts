import type { admins } from "@sports/database";

export type Role = (typeof admins.$inferSelect)["role"];

const ROLE_LEVEL: Record<Role, number> = {
  rep: 1,
  manager: 2,
  controller: 3,
  super_admin: 4,
};

export const hasRole = (role: Role, required: Role) =>
  ROLE_LEVEL[role] >= ROLE_LEVEL[required];
