import "server-only";
import type { Ctx } from "./context";
import { prisma } from "./db";
import { candidats } from "./diffusions";
import { plusJours } from "./plan";
import { cleNom } from "./planning-noms";
import { parseDate } from "./records";

export const AJOUT_MANUEL = "Ajout manuel";
export const CRENEAUX = ["Matin", "Après-midi", "Nuit"] as const;

/** Date du jour à La Réunion : les tournées partent avant l’aube, quand le serveur est encore la veille. */
export function jourPlanning(decalage = 0) {
  const iso = new Date().toLocaleDateString("sv-SE", { timeZone: process.env.TZ_AFFICHAGE ?? "Indian/Reunion" });
  return plusJours(parseDate(iso)!, decalage);
}

export const jourLong = (d: Date) => d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export type Tournee = Awaited<ReturnType<typeof mesTournees>>[number];

const RANG: Record<string, number> = { Matin: 1, "Après-midi": 2, Nuit: 3 };
const tour = (v: string | null) => Number(v?.match(/^Tour (\d+)$/)?.[1] ?? 0);

/** Tournées de la personne connectée, avec les autres personnes prévues sur le même véhicule. */
export async function mesTournees(ctx: Ctx, du: Date, au: Date) {
  const org = { organizationId: ctx.orgId };
  const miennes = await prisma.planningLigne.findMany({ where: { ...org, userId: ctx.userId, date: { gte: du, lte: au } }, orderBy: [{ date: "asc" }, { ordre: "asc" }] });
  const avecVehicule = miennes.filter((l) => l.vehicule);
  const autres = avecVehicule.length
    ? await prisma.planningLigne.findMany({
        where: { ...org, nom: { not: null }, OR: avecVehicule.map((l) => ({ date: l.date, vehicule: l.vehicule })) },
        select: { date: true, vehicule: true, nom: true, creneau: true, userId: true },
      })
    : [];
  return miennes
    .map((l) => ({
      ...l,
      equipe: [...new Set(autres.filter((a) => l.vehicule && a.vehicule === l.vehicule && +a.date === +l.date && a.userId !== ctx.userId && a.nom !== l.nom).map((a) => `${a.nom}${a.creneau ? ` (${a.creneau.toLowerCase()})` : ""}`))],
    }))
    .sort((a, b) => +a.date - +b.date || (RANG[a.creneau ?? ""] ?? 0) - (RANG[b.creneau ?? ""] ?? 0) || tour(a.voyages) - tour(b.voyages) || (a.horaire ?? "99").localeCompare(b.horaire ?? "99") || a.ordre - b.ordre);
}

/** Comptes, annuaire et choix précédents, pour relier les noms du planning aux comptes. */
export async function contexteNoms(ctx: Ctx) {
  const [comptes, personnes, passees] = await Promise.all([
    candidats(ctx),
    prisma.personne.findMany({ where: { organizationId: ctx.orgId }, select: { nom: true } }),
    prisma.planningLigne.findMany({ where: { organizationId: ctx.orgId, nom: { not: null }, userId: { not: null } }, orderBy: { updatedAt: "desc" }, distinct: ["nom"], select: { nom: true, userId: true }, take: 1000 }),
  ]);
  const habitudes: Record<string, string> = {};
  for (const p of passees) habitudes[cleNom(p.nom!)] ??= p.userId!;
  return { comptes: comptes.map(({ userId, nom, detail }) => ({ userId, nom, detail })), annuaire: personnes.map((p) => p.nom), habitudes };
}
