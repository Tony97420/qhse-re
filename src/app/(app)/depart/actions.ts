"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { avancerAlertes } from "@/lib/alertes";
import { getCtx } from "@/lib/context";
import { prisma } from "@/lib/db";
import { mesDeparts, NIVEAUX } from "@/lib/depart";
import { prevenirHumeur } from "@/lib/depart-email";
import { can } from "@/lib/permissions";
import { log } from "@/lib/records";
import { heureLocale, preparerTrajet } from "@/lib/trajet";

export type HumeurState = { error?: string } | undefined;

/** Humeur du jour. Rien n’est écrit au journal d’activité, que d’autres personnes peuvent lire. */
export async function enregistrerHumeur(cle: string, _prev: HumeurState, fd: FormData): Promise<HumeurState> {
  const ctx = await getCtx();
  if (!can(ctx.role, "create", "releves")) return { error: "Vous n’avez pas les droits pour cette opération." };
  const p = (await mesDeparts(ctx)).find((x) => x.cle === cle);
  if (!p) return { error: "Ce départ n’est plus au planning. Revenez à l’accueil." };
  const niveau = String(fd.get("niveau") ?? "");
  if (!(NIVEAUX as readonly string[]).includes(niveau)) return { error: "Choisissez un visage." };
  const commentaire = String(fd.get("commentaire") ?? "").trim().slice(0, 1000);
  if (niveau !== "bien" && !commentaire) return { error: "Écrivez quelques mots pour votre responsable." };

  const qui = { organizationId: ctx.orgId, userId: ctx.userId, date: p.date };
  const data = { niveau, commentaire: niveau === "bien" ? null : commentaire };
  // « Tout va bien » peut encore changer dans la journée ; une alerte envoyée reste, même si la personne se ravise.
  const { count } = await prisma.humeur.updateMany({ where: { ...qui, niveau: "bien" }, data });
  const deja = count > 0 || (await prisma.humeur.count({ where: qui })) > 0;
  if (!deja) await prisma.humeur.createMany({ data: { ...qui, ...data, nom: ctx.userName }, skipDuplicates: true });
  if (niveau !== "bien" && (count > 0 || !deja)) after(() => Promise.all([prevenirHumeur(ctx), avancerAlertes(ctx.orgId)]));
  revalidatePath("/", "layout");
  redirect(`/depart?${new URLSearchParams({ d: cle })}`);
}

/** Dernière étape : route et météo vérifiées. */
export async function confirmerDepart(fd: FormData) {
  const ctx = await getCtx();
  if (!can(ctx.role, "create", "releves")) redirect("/");
  const v = (k: string) => String(fd.get(k) ?? "").slice(0, 200);
  const demande = { de: v("de"), vers: v("vers"), jour: v("jour"), heure: v("heure") };
  const p = (await mesDeparts(ctx)).find((x) => x.cle === v("d"));
  if (!p) redirect("/depart");
  const retour = new URLSearchParams({ d: p.cle });
  if (!p.humeurFaite || p.controles.some((c) => !c.fait)) redirect(`/depart?${retour}`);
  const t = await preparerTrajet(ctx, demande);
  if ("erreur" in t) redirect(`/depart?${new URLSearchParams({ d: p.cle, de: demande.de, vers: demande.vers })}`);
  const meteo = [...t.alertes.map((a) => a.titre), ...(t.vigilance ? [] : ["vigilance officielle non vérifiée"]), ...(t.meteoComplete ? [] : ["météo incomplète"])].join(" ; ") || "aucune alerte météo";
  const trajetResume = `${t.de.nom} → ${t.vers.nom} · ${meteo}`.slice(0, 1000);
  const cle = { organizationId: ctx.orgId, userId: ctx.userId, date: p.date, vehicule: p.vehicule, remorque: p.remorque };
  const maintenant = new Date();
  const fiche = await prisma.depart.upsert({
    where: { organizationId_userId_date_vehicule_remorque: cle },
    create: { ...cle, nom: ctx.userName, trajetLe: maintenant, trajetResume },
    update: { trajetLe: maintenant, trajetResume },
  });
  await log(ctx, "departs", fiche.id, "étapes terminées", `${[p.vehicule, p.remorque].filter(Boolean).join(" + ")}, départ ${p.heure ? `prévu à ${p.heure}` : "sans heure"}, terminé à ${heureLocale(maintenant)} · ${trajetResume}`);
  revalidatePath("/", "layout");
  redirect(`/depart?${retour}`);
}
