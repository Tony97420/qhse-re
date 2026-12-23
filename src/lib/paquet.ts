import "server-only";
import type { Ctx } from "./context";
import { prisma } from "./db";
import { prisesDePoste, responsablesDepart } from "./depart";
import { isoDate } from "./format";
import type { Paquet } from "./hors-connexion/types";
import { can, peutRemplir } from "./permissions";
import { jourPlanning } from "./planning";
import { lireStructure, nomsAnnuaire, referentiel } from "./releves";
import { sceller } from "./sceau";

/** Ce que l’appareil garde pour remplir une fiche sans réseau : seulement ce que cette personne voit déjà. */
export async function preparerPaquet(ctx: Ctx): Promise<Paquet> {
  const vide = { utilisateur: { id: ctx.userId, orgId: ctx.orgId, nom: ctx.userName }, prepareLe: Date.now(), grilles: [], vehicules: [], sites: [], noms: [], departs: [], responsables: [] };
  if (!can(ctx.role, "create", "releves")) return vide;
  const [toutes, { vehicules, sites }, prises, { liste }] = await Promise.all([
    prisma.grille.findMany({ where: { organizationId: ctx.orgId, actif: true }, orderBy: [{ categorie: "asc" }, { titre: "asc" }] }),
    referentiel(ctx),
    prisesDePoste(ctx.orgId, [jourPlanning(), jourPlanning(1)], ctx.userId),
    responsablesDepart(ctx.orgId),
  ]);
  const grilles = toutes.map((g) => ({ ...g, structure: lireStructure(g.structure) })).filter((g) => peutRemplir(ctx.role, g.structure));
  const emails = liste.map((r) => r.email);
  const [noms, fiches] = await Promise.all([
    grilles.some((g) => g.structure.entete.some((c) => c.annuaire)) ? nomsAnnuaire(ctx) : [],
    // Sans réseau, l’alerte ne part pas : le numéro du responsable désigné permet de l’appeler.
    prisma.personne.findMany({ where: { organizationId: ctx.orgId, telephone: { not: null }, email: { in: emails, mode: "insensitive" } }, select: { email: true, telephone: true } }),
  ]);
  return {
    ...vide,
    grilles: grilles.map((g) => sceller(ctx.orgId, g)),
    vehicules: vehicules.map(({ id, immatriculation, type, flexibles, attelage }) => ({ id, immatriculation, type, flexibles, attelage })),
    sites,
    noms,
    departs: prises.map((p) => ({
      cle: p.cle,
      jour: isoDate(p.date),
      ouvreLe: p.ouvertureLe.getTime(),
      quand: p.heure ?? p.creneau ?? "Journée",
      vehicules: [p.vehicule, p.remorque].filter(Boolean).join(" + "),
      tracteurId: p.tracteurId,
      citerneId: p.citerneId,
      controles: p.controles.map((c) => ({ grilleId: c.grilleId, titre: c.titre, fait: !!c.fait })),
    })),
    responsables: liste.map((r) => ({ nom: r.nom, telephone: fiches.find((f) => f.email?.toLowerCase() === r.email.toLowerCase())?.telephone ?? null })),
  };
}
