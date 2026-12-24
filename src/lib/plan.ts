import "server-only";
import { prisma } from "./db";
import type { Prisma } from "@/generated/prisma/client";
import type { Ctx } from "./context";
import { CATEGORIES, ETAT_CLOS, MODULES, type ModuleKey } from "./modules";
import { log } from "./records";

/** Date du jour à minuit UTC (les colonnes @db.Date). */
export function aujourdhui() {
  const d = new Date();
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
}

export function plusJours(d: Date, n: number) {
  const x = new Date(d);
  x.setUTCDate(x.getUTCDate() + n);
  return x;
}

/** Prochain numéro de constat de l’année : 2026-0001, 2026-0002… */
async function prochainNumero(orgId: string, date: Date, db: Prisma.TransactionClient) {
  const an = String(date.getUTCFullYear());
  const dernier = await db.constat.findFirst({
    where: { organizationId: orgId, numero: { startsWith: `${an}-` } },
    orderBy: { numero: "desc" },
    select: { numero: true },
  });
  const n = dernier ? Number.parseInt(dernier.numero.slice(5), 10) || 0 : 0;
  return `${an}-${String(n + 1).padStart(4, "0")}`;
}

type DonneesConstat = Omit<Parameters<typeof prisma.constat.create>[0]["data"], "organizationId" | "numero">;

/** Crée un constat numéroté. Réessaie si deux constats prennent le même numéro en même temps ; dans une transaction, c’est à l’appelant de la reprendre. */
export async function creerConstat(orgId: string, data: DonneesConstat, db: Prisma.TransactionClient = prisma) {
  for (let essai = 0; ; essai++) {
    const numero = await prochainNumero(orgId, data.date instanceof Date ? data.date : new Date(String(data.date)), db);
    try {
      return await db.constat.create({ data: { ...data, organizationId: orgId, numero } });
    } catch (e) {
      if (db !== prisma || essai >= 4 || !(e instanceof Error) || !e.message.includes("Unique constraint")) throw e;
    }
  }
}

/** Catégorie de constat pour une fiche d’un autre module. */
const CATEGORIE_SOURCE: Partial<Record<ModuleKey, string>> = {
  evenements: "Fiche incident",
  stopwork: "Stop work",
  signalements: "Situation dangereuse",
  exigences: "Veille réglementaire",
  interventions: "Contrôle véhicule",
  echeances: "Contrôle véhicule",
};

/** Catégorie d’un constat issu d’une grille de contrôle. */
export function categorieGrille(categorieGrille: string | null | undefined) {
  if (categorieGrille && CATEGORIES.includes(categorieGrille)) return categorieGrille;
  if (categorieGrille === "Évaluation") return "Test de conduite / écoconduite";
  return "Contrôle équipement";
}

/** Origine d’une action selon la catégorie de son constat. */
export function origineDe(categorie: string) {
  if (categorie === "Fiche incident") return "Accident";
  if (categorie === "Stop work") return "Stop work";
  if (categorie === "Situation dangereuse") return "Situation dangereuse";
  if (categorie === "Veille réglementaire") return "Veille réglementaire";
  if (categorie.startsWith("Audit")) return "Audit";
  if (categorie.startsWith("Contrôle") || categorie === "Tournée sécurité" || categorie === "Safe To Load") return "Contrôle";
  return "Autre";
}

function texte(v: unknown) {
  return v === null || v === undefined || v === "" ? null : String(v);
}

/**
 * Constat rattaché à une fiche (incident, stop work, signalement…). Le crée s’il n’existe pas encore,
 * pour que chaque remontée du terrain entre dans le registre sans double saisie.
 */
export async function constatPour(ctx: Ctx, mod: ModuleKey, row: Record<string, unknown> & { id: string }) {
  if (mod === "constats") return prisma.constat.findFirst({ where: { id: row.id, organizationId: ctx.orgId } });
  const existant = await prisma.constat.findFirst({ where: { organizationId: ctx.orgId, sourceModule: mod, sourceId: row.id } });
  if (existant) return existant;
  const def = MODULES[mod];
  const date = row.date instanceof Date ? row.date : aujourdhui();
  let description = texte(row.description);
  if (mod === "stopwork") description = [texte(row.motif), description].filter(Boolean).join(" : ");
  if (mod === "risques") description = [texte(row.unite), texte(row.situation)].filter(Boolean).join(" : ");
  if (mod === "exigences") description = texte(row.titre);
  if (mod === "echeances") description = `${texte(row.nature)} dépassée${row.immatriculation ? ` pour ${texte(row.immatriculation)}` : ""}${row.dateLimite instanceof Date ? ` (date limite ${row.dateLimite.toISOString().slice(0, 10).split("-").reverse().join("/")})` : ""}`;
  if (!description) description = `${def.one} ${String(row[def.titleField] ?? "")}`.trim();
  const c = await creerConstat(ctx.orgId, {
    date,
    heure: texte(row.heure),
    categorie: CATEGORIE_SOURCE[mod] ?? "Autre",
    societeId: texte(row.societeId) ?? (await societeDeduite(ctx.orgId, row)),
    siteId: texte(row.siteId),
    vehiculeId: texte(row.vehiculeId),
    lieu: texte(row.lieu ?? row.localisation),
    declarant: texte(row.declarant ?? row.auteur ?? row.demandeur) ?? ctx.userName,
    typeEvenement: mod === "evenements" ? texte(row.type) : null,
    description,
    analyse: mod === "evenements" ? texte(row.causes) : null,
    referenceDoc: mod === "exigences" ? texte(row.reference) : null,
    statut: "Ouvert",
    sourceModule: mod,
    sourceId: row.id,
    createdById: ctx.userId,
  });
  await log(ctx, "constats", c.id, "création", `${c.numero} depuis ${def.one}`);
  return c;
}

/**
 * Après l’enregistrement d’une action : date et auteur de clôture, date de vérification
 * de l’efficacité (30 jours par défaut), puis statut du constat.
 */
export async function apresAction(ctx: Ctx, actionId: string, avant?: Record<string, unknown> | null) {
  const a = await prisma.action.findFirst({ where: { id: actionId, organizationId: ctx.orgId } });
  if (!a) return;
  if (a.statut === ETAT_CLOS) {
    const maj: { dateCloture?: Date; cloturePar?: string; dateVerification?: Date } = {};
    if (!a.dateCloture) maj.dateCloture = aujourdhui();
    if (!a.cloturePar && avant?.statut !== ETAT_CLOS) maj.cloturePar = ctx.userName;
    if (!a.dateVerification) maj.dateVerification = plusJours(maj.dateCloture ?? a.dateCloture!, 30);
    if (Object.keys(maj).length) await prisma.action.update({ where: { id: a.id }, data: maj });
  }
  const constats = new Set([a.constatId, typeof avant?.constatId === "string" ? avant.constatId : null].filter((x): x is string => !!x));
  for (const id of constats) await statutConstat(ctx.orgId, id);
}

/** Le constat suit ses actions : en traitement tant qu’une action est ouverte, clôturé quand toutes le sont. */
export async function statutConstat(orgId: string, constatId: string) {
  const c = await prisma.constat.findFirst({ where: { id: constatId, organizationId: orgId } });
  if (!c) return;
  const actions = await prisma.action.findMany({ where: { organizationId: orgId, constatId }, select: { statut: true, dateCloture: true, cloturePar: true } });
  if (!actions.length) return;
  const ouvertes = actions.filter((x) => x.statut !== ETAT_CLOS);
  if (ouvertes.length === 0 && c.statut !== "Clôturé") {
    const derniere = actions.reduce<Date | null>((m, x) => (x.dateCloture && (!m || x.dateCloture > m) ? x.dateCloture : m), null);
    await prisma.constat.update({ where: { id: c.id }, data: { statut: "Clôturé", dateCloture: c.dateCloture ?? derniere ?? aujourdhui(), cloturePar: c.cloturePar ?? actions.at(-1)?.cloturePar ?? null } });
  } else if (ouvertes.length > 0 && c.statut !== "En traitement") {
    await prisma.constat.update({ where: { id: c.id }, data: { statut: "En traitement", dateCloture: null } });
  }
}

/** Société d’une fiche quand elle n’est pas choisie : celle du véhicule, sinon celle du site. */
export async function societeDeduite(orgId: string, data: Record<string, unknown>) {
  if (data.societeId) return String(data.societeId);
  if (typeof data.vehiculeId === "string" && data.vehiculeId) {
    const v = await prisma.vehicule.findFirst({ where: { id: data.vehiculeId, organizationId: orgId }, select: { societeId: true } });
    if (v?.societeId) return v.societeId;
  }
  if (typeof data.siteId === "string" && data.siteId) {
    const s = await prisma.site.findFirst({ where: { id: data.siteId, organizationId: orgId }, select: { societeId: true } });
    if (s?.societeId) return s.societeId;
  }
  return null;
}

/**
 * Échéances du parc dépassées depuis moins de 30 jours et pas encore faites : chacune entre au registre
 * (un constat) avec une action à réaliser sous 7 jours. Ne fait rien pour une échéance déjà traitée.
 * Les retards plus anciens (souvent un historique repris d’Excel) restent signalés en rouge dans la liste.
 */
export async function traiterEcheancesEchues(ctx: Ctx) {
  const echues = await prisma.echeance.findMany({
    where: { organizationId: ctx.orgId, dateLimite: { lt: aujourdhui(), gte: plusJours(aujourdhui(), -30) }, OR: [{ statut: null }, { statut: { not: "Fait" } }] },
    take: 200,
  });
  if (!echues.length) return 0;
  const deja = new Set(
    (await prisma.constat.findMany({ where: { organizationId: ctx.orgId, sourceModule: "echeances", sourceId: { in: echues.map((e) => e.id) } }, select: { sourceId: true } })).map((c) => c.sourceId),
  );
  const nouvelles = echues.filter((e) => !deja.has(e.id));
  if (!nouvelles.length) return 0;
  const vehicules = new Map(
    (await prisma.vehicule.findMany({ where: { organizationId: ctx.orgId, id: { in: nouvelles.map((e) => e.vehiculeId) } }, select: { id: true, immatriculation: true, societeId: true } })).map((v) => [v.id, v]),
  );
  for (const e of nouvelles) {
    const v = vehicules.get(e.vehiculeId);
    const c = await constatPour(ctx, "echeances", { ...e, date: aujourdhui(), immatriculation: v?.immatriculation, societeId: v?.societeId ?? null });
    if (!c) continue;
    const a = await prisma.action.create({
      data: {
        organizationId: ctx.orgId,
        constatId: c.id,
        type: "Corrective",
        titre: `Réaliser : ${e.nature}${v ? ` (${v.immatriculation})` : ""}`,
        origine: "Contrôle",
        reference: `Échéance du parc`,
        sourceModule: "echeances",
        sourceId: e.id,
        priorite: "Haute",
        statut: "À faire",
        echeance: plusJours(aujourdhui(), 7),
      },
    });
    await statutConstat(ctx.orgId, c.id);
    await log(ctx, "actions", a.id, "création", `Échéance dépassée : ${e.nature}`);
  }
  return nouvelles.length;
}
