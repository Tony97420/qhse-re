"use server";

import { revalidatePath } from "next/cache";
import { getCtx } from "@/lib/context";
import { prisma } from "@/lib/db";
import { cleAlerte } from "@/lib/alertes";
import { departsSuivis, estResponsable, peutDecider } from "@/lib/depart";
import { isoDate } from "@/lib/format";
import { log } from "@/lib/records";

export type DecisionState = { error?: string } | undefined;

/** Le responsable signale au chauffeur qu’il a lu son message. */
export async function humeurVue(id: string) {
  const ctx = await getCtx();
  if (!(await estResponsable(ctx))) throw new Error("Droits insuffisants");
  await prisma.humeur.updateMany({ where: { id, organizationId: ctx.orgId, vuLe: null }, data: { vuLe: new Date(), vuPar: ctx.userName } });
  revalidatePath("/", "layout");
}

/** Autorise ou refuse un départ avec un défaut ou en retard. `defauts` : nombre de défauts affichés au responsable. */
export async function deciderDepart(userId: string, jour: string, cle: string, defauts: number, _prev: DecisionState, fd: FormData): Promise<DecisionState> {
  const ctx = await getCtx();
  if (!(await peutDecider(ctx))) return { error: "Vous n’avez pas les droits pour cette opération." };
  const decision = String(fd.get("decision") ?? "");
  if (decision !== "autorise" && decision !== "refuse") return { error: "Choisissez une décision." };
  const motif = String(fd.get("motif") ?? "").trim().slice(0, 500);
  if (!motif) return { error: "Écrivez une consigne pour le chauffeur." };
  const p = (await departsSuivis(ctx.orgId)).find((x) => x.userId === userId && isoDate(x.date) === jour && x.cle === cle);
  if (!p) return { error: "Ce départ n’est plus au planning." };
  if (p.defauts.length !== defauts) return { error: "Un nouveau défaut vient d’être signalé. Rechargez la page avant de décider." };
  const k = { organizationId: ctx.orgId, userId, date: p.date, vehicule: p.vehicule, remorque: p.remorque };
  const data = { decision, motif, decidePar: ctx.userName, decideLe: new Date() };
  const fiche = await prisma.depart.upsert({ where: { organizationId_userId_date_vehicule_remorque: k }, create: { ...k, nom: p.nom, ...data }, update: data });
  await log(ctx, "departs", fiche.id, decision === "autorise" ? "départ autorisé" : "départ refusé", `${p.nom}, ${[p.vehicule, p.remorque].filter(Boolean).join(" + ")} : ${motif}`);
  revalidatePath("/", "layout");
}

/** « Je m’en occupe » : arrête les relances et le dit au chauffeur, sans décider du départ. */
export async function prendreEnCharge(cle: string) {
  const ctx = await getCtx();
  if (!(await peutDecider(ctx))) throw new Error("Droits insuffisants");
  if (!(await departsSuivis(ctx.orgId)).some((p) => cleAlerte(p) === cle)) return;
  const pris = { prisPar: ctx.userName, prisLe: new Date() };
  await prisma.alerteDepart.createMany({ data: { organizationId: ctx.orgId, cle }, skipDuplicates: true });
  await prisma.alerteDepart.updateMany({ where: { organizationId: ctx.orgId, cle, prisLe: null }, data: pris });
  revalidatePath("/", "layout");
}
