import { MODULES, type ModuleKey } from "./modules";

export const ROLES = ["admin", "animateur", "manager", "logisticien", "salarie"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  admin: "Administrateur",
  animateur: "Animateur QHSE",
  manager: "Manager",
  logisticien: "Logisticien",
  salarie: "Salarié",
};

export function asRole(r: string | null | undefined): Role {
  return (ROLES as readonly string[]).includes(r ?? "") ? (r as Role) : "salarie";
}

/** Accès de terrain : menu simple, uniquement ses propres déclarations. Le logisticien y ajoute le planning. */
export function accesTerrain(role: Role) {
  return role === "salarie" || role === "logisticien";
}

/** Domaines hors modules génériques : modèles de grilles, grilles remplies (relevés), documents envoyés aux salariés, planning des tournées. */
export type Area = ModuleKey | "grilles" | "releves" | "diffusions" | "planning";
export type Op = "read" | "create" | "update" | "delete";

/** Modules que le manager peut créer et modifier (il lit tout, ne supprime rien). */
const MANAGER_WRITE: Area[] = ["actions", "constats", "echeances", "personnes", "signalements", "evenements", "stopwork", "interventions", "sites", "vehicules", "prestataires", "releves", "diffusions"];

/**
 * Le salarié déclare (signalement, incident, stop work, demande d’intervention), remplit les grilles
 * et consulte les documents diffusés. Il ne voit que ses propres déclarations et relevés.
 */
export function can(role: Role, op: Op, area: Area): boolean {
  if (role === "admin" || role === "animateur") return true;
  if (area === "planning") return role !== "salarie" || op === "read"; // le salarié ne lit que ses propres tournées
  if (role === "manager") {
    if (op === "read") return true;
    if (op === "delete") return false;
    return MANAGER_WRITE.includes(area);
  }
  // salarié et logisticien
  if (area === "releves") return op === "read" || op === "create";
  if (area === "grilles") return false;
  if (area === "diffusions") return op === "read"; // seulement celles qui lui sont adressées
  if (area === "documents") return op === "read";
  if (MODULES[area].reporterFields) return op === "read" || op === "create";
  return false;
}

/** Le salarié ne voit que ce qu’il a lui-même déclaré dans les modules de déclaration. */
export function ownOnly(role: Role, area: Area): boolean {
  if (area === "planning") return role === "salarie";
  if (!accesTerrain(role)) return false;
  if (area === "releves" || area === "diffusions") return true;
  if (area === "grilles" || area === "documents") return false;
  return !!MODULES[area].reporterFields;
}

/** Grilles d’audit (Safe to Load, Safe to Operate…) : réservées à l’encadrement, comme les évaluations de tiers. */
export function peutRemplir(role: Role, structure: { encadrement?: boolean }): boolean {
  return can(role, "create", "releves") && !(structure.encadrement && accesTerrain(role));
}

export function canManageUsers(role: Role) {
  return role === "admin";
}

export function canSeeJournal(role: Role) {
  return role === "admin" || role === "animateur";
}
