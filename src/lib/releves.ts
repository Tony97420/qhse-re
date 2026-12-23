import "server-only";
import { prisma } from "./db";
import type { Ctx } from "./context";
import { isoDate } from "./format";
import { can } from "./permissions";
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

/** Noms proposés pendant la saisie, pour un rôle qui a accès à l’annuaire. */
export async function nomsAnnuaire(ctx: Ctx) {
  if (!can(ctx.role, "read", "personnes")) return [];
  const l = await prisma.personne.findMany({ where: { organizationId: ctx.orgId, OR: [{ statut: null }, { statut: { not: "Parti" } }] }, orderBy: { nom: "asc" }, select: { nom: true } });
  return [...new Set(l.map((x) => x.nom))];
}

export function frJour(d: Date) {
  return d.toISOString().slice(0, 10).split("-").reverse().join("/");
}

/**
 * Identité imprimée sur la fiche, figée au moment du contrôle : une modification ultérieure
 * de la flotte ne doit pas changer un document déjà signé. Clés préfixées par « _ ».
 */
export async function figerIdentite(
  ctx: Ctx,
  entete: Record<string, string>,
  vehicules: { id: string; immatriculation: string; type: string; marque: string | null; dateMEC: Date | null; societeId: string | null; prestataireId: string | null }[],
  choix: { tracteurId?: string; citerneId?: string; siteId?: string },
) {
  const v = vehicules.find((x) => x.id === choix.tracteurId) ?? vehicules[0];
  const org = { organizationId: ctx.orgId };
  const [prestataire, societe, groupe, site] = await Promise.all([
    v?.prestataireId ? prisma.prestataire.findFirst({ where: { ...org, id: v.prestataireId }, select: { nom: true } }) : null,
    v?.societeId ? prisma.societe.findFirst({ where: { ...org, id: v.societeId }, select: { nom: true } }) : null,
    prisma.societe.findFirst({ where: { ...org, type: "Groupe" }, select: { nom: true } }),
    choix.siteId ? prisma.site.findFirst({ where: { ...org, id: choix.siteId }, select: { nom: true } }) : null,
  ]);
  const saisi = Object.fromEntries(Object.entries(entete).filter(([k]) => !k.startsWith("_")));
  const fige: Record<string, string | null | undefined> = {
    _groupe: groupe?.nom ?? ctx.orgName,
    _emetteur: societe?.nom ?? groupe?.nom ?? ctx.orgName,
    _transporteur: saisi.transporteur?.trim() || prestataire?.nom || societe?.nom,
    _tracteur: v?.immatriculation,
    _remorque: vehicules.find((x) => x.id === choix.citerneId && x.id !== v?.id)?.immatriculation,
    _type: vehicules.map((x) => x.type.toUpperCase()).join(" + "),
    _marque: v?.marque,
    _mec: isoDate(v?.dateMEC),
    _site: [site?.nom, saisi.lieu?.trim()].filter(Boolean).join(", "),
  };
  return { ...saisi, ...Object.fromEntries(Object.entries(fige).filter((e): e is [string, string] => !!e[1])) };
}

/** Société dont le logo figure sur le rapport : celle du véhicule, sinon le groupe. */
export async function logoReleve(orgId: string, tracteurId: string | null, vehicules: { id: string; societeId: string | null }[]) {
  const id = vehicules.find((v) => v.id === tracteurId)?.societeId ?? vehicules[0]?.societeId;
  const select = { nom: true, logoId: true };
  return (
    (id ? await prisma.societe.findFirst({ where: { id, organizationId: orgId }, select }) : null) ??
    (await prisma.societe.findFirst({ where: { organizationId: orgId, type: "Groupe" }, select }))
  );
}

/** Contrôle pétrolier de l’auditeur : fiche à présentation imposée, réservée à l’encadrement. */
export function estPetrolier(s: Structure) {
  return !!s.fiche && !!s.encadrement;
}

/** Même jour, n mois plus tard ; le 31 août devient le 28 ou 29 février. */
export function ajouterMois(d: Date, n: number) {
  const fin = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n + 1, 0)).getUTCDate();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, Math.min(d.getUTCDate(), fin)));
}
