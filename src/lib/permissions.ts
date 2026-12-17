import type { ModuleKey } from "./modules";

export const ROLES = ["admin", "animateur", "manager", "salarie"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  admin: "Administrateur",
  animateur: "Animateur QHSE",
  manager: "Manager",
  salarie: "Salarié",
};

export function asRole(r: string | null | undefined): Role {
  return (ROLES as readonly string[]).includes(r ?? "") ? (r as Role) : "salarie";
}

/** Le salarié signale et consulte les documents diffusés. Le manager lit tout et pilote les actions. */
export function can(role: Role, op: "read" | "create" | "update" | "delete", mod: ModuleKey): boolean {
  if (role === "admin" || role === "animateur") return true;
  if (role === "manager") {
    if (op === "read") return true;
    if (op === "delete") return false;
    return ["actions", "signalements", "evenements"].includes(mod);
  }
  // salarié
  if (mod === "signalements") return op === "read" || op === "create";
  if (mod === "documents") return op === "read";
  return false;
}

export function canManageUsers(role: Role) {
  return role === "admin";
}

export function canSeeJournal(role: Role) {
  return role === "admin" || role === "animateur";
}
