// Menu en 5 entrées : Accueil, Déclarer, Suivre, Conformité, Ressources (+ Réglages en bas).
// Chaque rubrique regroupe plusieurs écrans, affichés en onglets en haut de page.
import { MODULES, type ModuleKey } from "./modules";
import { accesTerrain, can, canManageUsers, canSeeJournal, type Area, type Role } from "./permissions";

export type RubriqueKey = "suivre" | "conformite" | "ressources" | "reglages";

type Entree = { href: string; label: string; area?: Area; module?: ModuleKey; ok?: (role: Role) => boolean };

const m = (k: ModuleKey, label?: string): Entree => ({ href: `/${k}`, label: label ?? MODULES[k].title, area: k, module: k });

export const RUBRIQUES: Record<RubriqueKey, { label: string; entrees: Entree[] }> = {
  suivre: {
    label: "Suivre",
    entrees: [
      m("actions"),
      m("constats"),
      { href: "/controles", label: "Contrôles", area: "releves" },
      { href: "/petrole", label: "Contrôles pétroliers", ok: (r) => !accesTerrain(r) },
      { href: "/departs", label: "Départs", ok: (role) => role !== "salarie" },
      { href: "/planning", label: "Planning", area: "planning" },
      m("stopwork"),
      m("evenements", "Incidents"),
      m("signalements"),
      m("interventions", "Interventions"),
    ],
  },
  conformite: {
    label: "Conformité",
    entrees: [m("risques", "DUER"), m("exigences", "Veille"), m("documents", "Documents"), { href: "/diffusions", label: "Diffusion", area: "diffusions" }, m("prevention", "Plans de prévention"), m("expositions", "Expositions")],
  },
  ressources: {
    label: "Ressources",
    entrees: [
      m("vehicules"),
      m("echeances", "Échéances parc"),
      m("sites"),
      m("personnes"),
      m("societes", "Sociétés"),
      m("prestataires", "Partenaires"),
      m("equipements", "Équipements"),
      m("stock"),
    ],
  },
  reglages: {
    label: "Réglages",
    entrees: [
      { href: "/grilles", label: "Grilles", area: "grilles" },
      { href: "/utilisateurs", label: "Utilisateurs", ok: canManageUsers },
      { href: "/journal", label: "Journal d’activité", ok: canSeeJournal },
      { href: "/affichage", label: "Écran d’affichage", ok: (r) => !accesTerrain(r) },
    ],
  },
};

export type Onglet = { href: string; label: string; module?: ModuleKey; count?: number; hot?: boolean };
export type Rubrique = { key: RubriqueKey; label: string; href: string; onglets: Onglet[]; count?: number; hot?: boolean };

/** Rubriques et onglets visibles pour un rôle. Le salarié et le logisticien ont un menu simple, sans rubriques. */
export function rubriquesPour(role: Role): Rubrique[] {
  if (accesTerrain(role)) return [];
  return (Object.keys(RUBRIQUES) as RubriqueKey[])
    .map((key) => {
      const onglets = RUBRIQUES[key].entrees
        .filter((e) => (e.ok ? e.ok(role) : can(role, "read", e.area!)))
        .map((e) => ({ href: e.href, label: e.label, module: e.module }));
      return { key, label: RUBRIQUES[key].label, href: onglets[0]?.href ?? "/", onglets };
    })
    .filter((r) => r.onglets.length > 0);
}

/** Rubrique de la page courante (« /actions/123 » appartient à « Suivre »). */
export function rubriqueDe(rubriques: Rubrique[], path: string) {
  const seg = "/" + (path.split("/")[1] ?? "");
  return rubriques.find((r) => r.onglets.some((o) => o.href === seg));
}
