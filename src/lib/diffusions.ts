import "server-only";
import type { Ctx } from "./context";
import { prisma } from "./db";
import { ROLE_LABELS, asRole } from "./permissions";
import { aujourdhui } from "./plan";

export const CATEGORIES_DIFFUSION = ["Protocole de sécurité", "Consigne de sécurité", "Mode opératoire", "Note de service", "Plan ou accès au site", "Fiche de données de sécurité", "Autre"] as const;

export const EN_COURS = "En cours";
export const RETIREE = "Retirée";

export const MAX_FICHIERS = 10;
/** Taille totale d’un envoi. Vercel refuse les requêtes de plus de 4,5 Mo. */
export const MAX_ENVOI = (process.env.VERCEL ? 4 : 25) * 1024 * 1024;

const aConfirmer = (ctx: Ctx) => ({ organizationId: ctx.orgId, userId: ctx.userId, confirmeLe: null, diffusion: { statut: EN_COURS } });

export function nbALire(ctx: Ctx) {
  return prisma.diffusionDestinataire.count({ where: aConfirmer(ctx) });
}

export type Recu = { id: string; titre: string; categorie: string; dateLimite: Date | null; envoyeLe: Date; confirmeLe: Date | null };

const recus = async (where: object, take: number): Promise<Recu[]> =>
  (
    await prisma.diffusionDestinataire.findMany({
      where,
      orderBy: [{ diffusion: { dateLimite: { sort: "asc", nulls: "last" } } }, { createdAt: "desc" }],
      take,
      select: { confirmeLe: true, createdAt: true, diffusion: { select: { id: true, titre: true, categorie: true, dateLimite: true } } },
    })
  ).map((x) => ({ ...x.diffusion, envoyeLe: x.createdAt, confirmeLe: x.confirmeLe }));

export const listeALire = (ctx: Ctx) => recus(aConfirmer(ctx), 100);

export async function listeLus(ctx: Ctx) {
  const lus = await recus({ ...aConfirmer(ctx), confirmeLe: { not: null } }, 200);
  return lus.sort((a, b) => b.confirmeLe!.getTime() - a.confirmeLe!.getTime());
}

export function enRetard(d: { dateLimite: Date | null }) {
  return !!d.dateLimite && d.dateLimite < aujourdhui();
}

export function etatLecture(x: { ouvertLe: Date | null; confirmeLe: Date | null }) {
  return x.confirmeLe ? "Lu" : x.ouvertLe ? "Ouvert, non confirmé" : "Pas ouvert";
}

export type Candidat = { userId: string; nom: string; detail: string; service: string };

/** Comptes de l’entreprise, complétés par l’annuaire (même e-mail, sinon même nom). */
export async function candidats(ctx: Ctx): Promise<Candidat[]> {
  const [membres, personnes, societes] = await Promise.all([
    prisma.member.findMany({ where: { organizationId: ctx.orgId }, select: { role: true, user: { select: { id: true, name: true, email: true } } } }),
    prisma.personne.findMany({ where: { organizationId: ctx.orgId }, select: { nom: true, email: true, service: true, fonction: true, societeId: true } }),
    prisma.societe.findMany({ where: { organizationId: ctx.orgId }, select: { id: true, nom: true } }),
  ]);
  const cle = (s: string) => s.trim().toLowerCase();
  const parEmail = new Map(personnes.filter((p) => p.email).map((p) => [cle(p.email!), p]));
  const parNom = new Map(personnes.map((p) => [cle(p.nom), p]));
  const societe = new Map(societes.map((s) => [s.id, s.nom]));
  return membres
    .map(({ role, user }) => {
      const p = parEmail.get(cle(user.email)) ?? parNom.get(cle(user.name));
      return {
        userId: user.id,
        nom: user.name,
        detail: [p?.fonction || ROLE_LABELS[asRole(role)], p?.societeId ? societe.get(p.societeId) : null].filter(Boolean).join(" · "),
        service: p?.service ?? "",
      };
    })
    .sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
}

export function tailleLisible(o: number) {
  return o < 1024 * 1024 ? `${Math.max(1, Math.round(o / 1024))} Ko` : `${(o / 1024 / 1024).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo`;
}

export function dateHeure(d: Date | null) {
  return d ? d.toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: process.env.TZ_AFFICHAGE ?? "Indian/Reunion" }) : "";
}

/**
 * Un salarié n’ouvre un fichier envoyé que s’il en est destinataire et que l’envoi n’est pas retiré,
 * ou si ce fichier est aussi celui d’un document qualité diffusé.
 */
export async function fichierAutorise(orgId: string, userId: string, fichierId: string) {
  const envois = await prisma.diffusionFichier.findMany({
    where: { organizationId: orgId, fichierId },
    select: { diffusion: { select: { statut: true, destinataires: { where: { userId }, select: { id: true } } } } },
  });
  if (envois.length === 0 || envois.some((e) => e.diffusion.statut === EN_COURS && e.diffusion.destinataires.length > 0)) return true;
  return (await prisma.document.count({ where: { organizationId: orgId, fichierId, statut: "Diffusé" } })) > 0;
}

/** Garde la trace de l’ouverture d’un fichier par un destinataire. */
export async function noterOuverture(orgId: string, userId: string, diffusionId: string, fichierId: string) {
  const qui = { organizationId: orgId, userId, diffusionId, diffusion: { statut: EN_COURS, fichiers: { some: { fichierId } } } };
  await prisma.diffusionDestinataire.updateMany({ where: { ...qui, NOT: { ouverts: { has: fichierId } } }, data: { ouverts: { push: fichierId } } });
  await prisma.diffusionDestinataire.updateMany({ where: { ...qui, ouvertLe: null }, data: { ouvertLe: new Date() } });
}
