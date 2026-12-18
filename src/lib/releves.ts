import "server-only";
import { prisma } from "./db";
import type { Ctx } from "./context";
import { BIBLIOTHEQUE } from "./bibliotheque";
import { structureSchema, type Structure } from "./grilles";

/** Installe les modèles de la bibliothèque absents de l’entreprise. Renvoie le nombre ajouté. */
export async function installerBibliotheque(orgId: string, userId: string | null, seulement?: string) {
  const deja = new Set(
    (await prisma.grille.findMany({ where: { organizationId: orgId, modele: { not: null } }, select: { modele: true } })).map((g) => g.modele),
  );
  const aAjouter = BIBLIOTHEQUE.filter((m) => !deja.has(m.modele) && (!seulement || m.modele === seulement));
  for (const m of aAjouter) {
    await prisma.grille.create({
      data: {
        organizationId: orgId,
        titre: m.titre,
        code: m.code,
        categorie: m.categorie,
        frequence: m.frequence,
        cible: m.cible,
        actif: m.actif,
        modele: m.modele,
        structure: m.structure,
        createdById: userId,
      },
    });
  }
  return aAjouter.length;
}

export async function getGrille(ctx: Ctx, id: string) {
  const g = await prisma.grille.findFirst({ where: { id, organizationId: ctx.orgId } });
  if (!g) return null;
  return { ...g, structure: lireStructure(g.structure) };
}

export function lireStructure(json: unknown): Structure {
  const r = structureSchema.safeParse(json);
  if (r.success) return r.data;
  // Structure ancienne ou abîmée : on garde ce qui est lisible plutôt que de bloquer l’affichage.
  return { reponses: ["conforme", "non_conforme"], signature: false, entete: [], eliminatoires: [], bareme: [], sections: [], ...(json as object) } as Structure;
}

/** Véhicules et sites de l’entreprise, pour les listes de choix des grilles. */
export async function referentiel(ctx: Ctx) {
  const [vehicules, sites] = await Promise.all([
    prisma.vehicule.findMany({
      where: { organizationId: ctx.orgId, NOT: { etat: "Hors parc" } },
      orderBy: { immatriculation: "asc" },
      select: { id: true, immatriculation: true, type: true, flexibles: true, attelage: true, etat: true },
    }),
    prisma.site.findMany({ where: { organizationId: ctx.orgId, NOT: { statut: "Inactif" } }, orderBy: { nom: "asc" }, select: { id: true, nom: true, type: true } }),
  ]);
  return { vehicules, sites };
}

export function frJour(d: Date) {
  return d.toISOString().slice(0, 10).split("-").reverse().join("/");
}
