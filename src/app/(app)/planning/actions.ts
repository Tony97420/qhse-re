"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getCtx, type Ctx } from "@/lib/context";
import { prisma } from "@/lib/db";
import { frDate } from "@/lib/format";
import { can, type Op } from "@/lib/permissions";
import { AJOUT_MANUEL, CRENEAUX } from "@/lib/planning";
import { immatriculation } from "@/lib/planning-excel";
import { log, parseDate } from "@/lib/records";

export type PlanningState = { error?: string } | undefined;

const REFUS = "Vous n’avez pas les droits pour cette opération.";

async function gestionnaire(op: Op) {
  const ctx = await getCtx();
  return can(ctx.role, op, "planning") ? ctx : null;
}

/** Ne garde que les comptes de l’entreprise. */
async function comptesValides(ctx: Ctx, ids: string[]) {
  const membres = await prisma.member.findMany({ where: { organizationId: ctx.orgId, userId: { in: [...new Set(ids)] } }, select: { userId: true, user: { select: { name: true } } } });
  return new Map(membres.map((m) => [m.userId, m.user.name]));
}

const court = z.string().trim().max(200);
const long = z.string().trim().max(2000);
const Import = z.object({
  date: z.string(),
  lignes: z.array(z.object({
    section: court.min(1), activite: court.min(1), nom: court, userId: court, creneau: court, horaire: court,
    vehicule: court, remorque: court, mission: long, client: court, voyages: court, consigne: long,
  })).min(1).max(1000),
});

/** Enregistre un planning lu dans Excel. Les onglets importés remplacent ceux déjà présents ce jour-là. */
export async function importerPlanning(donnees: unknown): Promise<PlanningState> {
  const ctx = await gestionnaire("create");
  if (!ctx) return { error: REFUS };
  const lu = Import.safeParse(donnees);
  const date = lu.success ? parseDate(lu.data.date) : null;
  if (!lu.success) return { error: "Le planning n’a pas pu être lu. Vérifiez le fichier." };
  if (!date || Number.isNaN(date.getTime())) return { error: "Indiquez la date du planning." };
  const { lignes } = lu.data;
  const comptes = await comptesValides(ctx, lignes.map((l) => l.userId).filter(Boolean));
  const jour = { organizationId: ctx.orgId, date };
  await prisma.$transaction([
    prisma.planningLigne.deleteMany({ where: { ...jour, section: { in: [...new Set(lignes.map((l) => l.section))] } } }),
    prisma.planningLigne.createMany({
      data: lignes.map((l, ordre) => ({
        ...jour, ordre, section: l.section, activite: l.activite, createdById: ctx.userId,
        nom: l.nom || null, userId: comptes.has(l.userId) ? l.userId : null, creneau: l.creneau || null, horaire: l.horaire || null,
        vehicule: l.vehicule || null, remorque: l.remorque || null, mission: l.mission || null, client: l.client || null,
        voyages: l.voyages || null, consigne: l.consigne || null,
      })),
    }),
  ]);
  await log(ctx, "planning", lu.data.date, "import", `Planning du ${frDate(date)} (${lignes.length} lignes)`);
  revalidatePath("/", "layout");
  redirect(`/planning?jour=${lu.data.date}&ok=import`);
}

export async function enregistrerLigne(id: string | null, _prev: PlanningState, fd: FormData): Promise<PlanningState> {
  const ctx = await gestionnaire(id ? "update" : "create");
  if (!ctx) return { error: REFUS };
  const v = (k: string, max = 200) => String(fd.get(k) ?? "").trim().slice(0, max);
  const jour = v("date");
  const date = parseDate(jour);
  if (!date || Number.isNaN(date.getTime())) return { error: "Indiquez la date." };
  const activite = v("activite");
  if (!activite) return { error: "Indiquez l’activité." };
  const horaire = v("horaire");
  if (horaire && !/^\d{2}:\d{2}$/.test(horaire)) return { error: "L’heure n’est pas valide." };
  const creneau = v("creneau");
  if (creneau && !(CRENEAUX as readonly string[]).includes(creneau)) return { error: "Créneau invalide." };
  const compte = v("userId");
  const comptes = await comptesValides(ctx, compte ? [compte] : []);
  if (compte && !comptes.has(compte)) return { error: "Ce compte n’existe plus dans l’entreprise." };
  const nom = v("nom") || comptes.get(compte) || "";
  const vehicule = v("vehicule");
  const mission = v("mission", 2000);
  if (!nom && !vehicule && !mission) return { error: "Indiquez au moins une personne, un véhicule ou une mission." };
  const data = {
    date, activite, creneau: creneau || null, horaire: horaire || null, nom: nom || null, userId: compte || null,
    vehicule: vehicule ? immatriculation(vehicule) : null, remorque: v("remorque") ? immatriculation(v("remorque")) : null,
    mission: mission || null, client: v("client") || null, voyages: v("voyages") || null, consigne: v("consigne", 2000) || null,
  };
  if (id) {
    const { count } = await prisma.planningLigne.updateMany({ where: { id, organizationId: ctx.orgId }, data });
    if (!count) return { error: "Cette ligne n’existe plus : le planning a peut-être été importé de nouveau." };
  } else {
    await prisma.planningLigne.create({ data: { ...data, organizationId: ctx.orgId, section: AJOUT_MANUEL, ordre: 10_000, createdById: ctx.userId } });
  }
  await log(ctx, "planning", id ?? jour, id ? "modification" : "création", `${frDate(date)} : ${[nom, vehicule].filter(Boolean).join(", ") || activite}`);
  revalidatePath("/", "layout");
  redirect(`/planning?jour=${jour}&ok=ligne`);
}

export async function supprimerLigne(id: string) {
  const ctx = await gestionnaire("delete");
  if (!ctx) throw new Error(REFUS);
  const l = await prisma.planningLigne.findFirst({ where: { id, organizationId: ctx.orgId } });
  if (l) {
    await prisma.planningLigne.deleteMany({ where: { id, organizationId: ctx.orgId } });
    await log(ctx, "planning", id, "suppression", `${frDate(l.date)} : ${[l.nom, l.vehicule].filter(Boolean).join(", ") || l.activite}`);
  }
  revalidatePath("/", "layout");
  redirect(`/planning${l ? `?jour=${l.date.toISOString().slice(0, 10)}` : ""}`);
}

export async function viderJour(jour: string) {
  const ctx = await gestionnaire("delete");
  const date = parseDate(jour);
  if (!ctx || !date) throw new Error(REFUS);
  const { count } = await prisma.planningLigne.deleteMany({ where: { organizationId: ctx.orgId, date } });
  await log(ctx, "planning", jour, "suppression", `Planning du ${frDate(date)} (${count} lignes)`);
  revalidatePath("/", "layout");
  redirect(`/planning?jour=${jour}`);
}
