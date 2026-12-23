"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getCtx } from "@/lib/context";
import { avancerAlertes } from "@/lib/alertes";
import { prevenirDefaut } from "@/lib/depart-email";
import { can } from "@/lib/permissions";
import { log } from "@/lib/records";
import { bilan, erreurItem, sectionsVisibles, REPONSES, type Reponses } from "@/lib/grilles";
import { frJour, getGrille } from "@/lib/releves";
import { categorieGrille, creerConstat } from "@/lib/plan";

export type SubmitState = { error?: string } | undefined;

const ligne = z.object({ numero: z.string().max(80), date: z.string().max(10), etat: z.enum(["conforme", "non_conforme", ""]), commentaire: z.string().max(1000) });
const payloadSchema = z.object({
  grilleId: z.string().min(1).max(40),
  siteId: z.string().max(40).optional(),
  tracteurId: z.string().max(40).optional(),
  citerneId: z.string().max(40).optional(),
  evalue: z.string().trim().max(120).optional(),
  entete: z.record(z.string().max(40), z.string().max(300)),
  reponses: z.record(
    z.string().max(40),
    z.object({
      r: z.enum(Object.keys(REPONSES) as [keyof typeof REPONSES]).optional(),
      note: z.number().optional(),
      texte: z.string().max(2000).optional(),
      date: z.string().max(10).optional(),
      commentaire: z.string().max(2000).optional(),
      lignes: z.array(ligne).max(50).optional(),
    }),
  ),
  eliminatoires: z.array(z.string().max(200)).max(20),
  commentaire: z.string().max(4000).optional(),
  signature: z.string().max(400_000).optional(),
});

const MAX_PHOTO = 8 * 1024 * 1024;

/** Enregistre une grille remplie, puis crée une action pour chaque écart. */
export async function soumettreReleve(_prev: SubmitState, fd: FormData): Promise<SubmitState> {
  const ctx = await getCtx();
  if (!can(ctx.role, "create", "releves")) return { error: "Vous n’avez pas les droits pour remplir une grille." };

  let p: z.infer<typeof payloadSchema>;
  try {
    p = payloadSchema.parse(JSON.parse(String(fd.get("payload") ?? "")));
  } catch {
    return { error: "Les réponses envoyées sont illisibles. Rechargez la page et recommencez." };
  }
  const g = await getGrille(ctx, p.grilleId);
  if (!g || !g.actif) return { error: "Cette grille n’existe plus ou a été archivée." };
  const s = g.structure;

  // Tout ce qui est référencé doit appartenir à l’entreprise.
  const ids = [...new Set([p.tracteurId, p.citerneId].filter((x): x is string => !!x))]; // un porteur est les deux à la fois
  const vehicules = ids.length ? await prisma.vehicule.findMany({ where: { id: { in: ids }, organizationId: ctx.orgId } }) : [];
  if (vehicules.length !== ids.length) return { error: "Véhicule introuvable." };
  if (p.siteId && !(await prisma.site.findFirst({ where: { id: p.siteId, organizationId: ctx.orgId } }))) return { error: "Site introuvable." };

  const errs: string[] = [];
  if (g.cible === "tracteur_citerne" && (!p.tracteurId || !p.citerneId)) errs.push("Choisissez le tracteur et la citerne.");
  if (g.cible === "vehicule" && !p.tracteurId) errs.push("Choisissez le véhicule.");
  if (g.cible === "site" && !p.siteId) errs.push("Choisissez le site.");
  if (g.cible === "personne" && !p.evalue) errs.push("Indiquez la personne évaluée.");
  for (const c of s.entete) if (c.obligatoire && !p.entete[c.id]?.trim()) errs.push(`« ${c.libelle} » est obligatoire.`);
  if (s.signature && !p.signature?.startsWith("data:image/png;base64,")) errs.push("La signature est obligatoire.");

  const sections = sectionsVisibles(s, vehicules);
  const reps = p.reponses as Reponses;
  for (const sec of sections)
    for (const it of sec.items) {
      const e = erreurItem(it, reps[it.id]);
      if (e) errs.push(`${it.libelle} : ${e}`);
    }
  const elims = p.eliminatoires.filter((e) => s.eliminatoires.includes(e));
  if (errs.length) return { error: errs.slice(0, 4).join(" ") + (errs.length > 4 ? ` (et ${errs.length - 4} autres)` : "") };

  // Photos jointes aux points (facultatives).
  for (const sec of sections)
    for (const it of sec.items) {
      const file = fd.get(`photo_${it.id}`);
      if (!(file instanceof File) || file.size === 0) continue;
      if (file.size > MAX_PHOTO || !file.type.startsWith("image/")) return { error: `Photo refusée pour « ${it.libelle} » : image de 8 Mo maximum.` };
      const f = await prisma.fichier.create({
        data: { organizationId: ctx.orgId, nom: file.name.slice(0, 200), typeMime: file.type, taille: file.size, contenu: new Uint8Array(await file.arrayBuffer()), createdById: ctx.userId },
        select: { id: true },
      });
      reps[it.id] = { ...reps[it.id], photoId: f.id };
    }

  const b = bilan(s, sections, reps, elims);
  const now = new Date();
  const date = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const objet = [...new Set([vehicules.find((v) => v.id === p.tracteurId)?.immatriculation, vehicules.find((v) => v.id === p.citerneId)?.immatriculation, p.evalue])].filter(Boolean).join(" + ");

  const releve = await prisma.releve.create({
    data: {
      organizationId: ctx.orgId,
      grilleId: g.id,
      titre: g.titre,
      code: g.code,
      categorie: g.categorie,
      version: g.version,
      structure: s,
      date,
      siteId: p.siteId || null,
      tracteurId: p.tracteurId || null,
      citerneId: p.citerneId || null,
      evalue: p.evalue || null,
      entete: p.entete,
      reponses: reps,
      eliminatoires: elims,
      nbEcarts: b.ecarts.length,
      score: b.score,
      scoreMax: b.scoreMax,
      resultat: b.resultat,
      elimine: b.elimine,
      commentaire: p.commentaire?.trim() || null,
      signature: p.signature || null,
      auteurNom: ctx.userName,
      createdById: ctx.userId,
    },
  });
  await log(ctx, "releves", releve.id, "création", `${g.titre}${objet ? ` · ${objet}` : ""} · ${b.resultat}`);

  // Un relevé avec écarts devient un constat ; chaque écart, une action corrective.
  const echeance = new Date(date);
  echeance.setUTCDate(echeance.getUTCDate() + 7);
  const constat = b.ecarts.length
    ? await creerConstat(ctx.orgId, {
        date,
        categorie: categorieGrille(g.categorie),
        societeId: vehicules.find((v) => v.id === p.tracteurId)?.societeId ?? vehicules[0]?.societeId ?? null,
        typeControle: [g.code, g.titre].filter(Boolean).join(" "),
        siteId: p.siteId || null,
        vehiculeId: p.tracteurId || null,
        declarant: ctx.userName,
        description: `${b.ecarts.length} écart${b.ecarts.length > 1 ? "s" : ""} au contrôle${objet ? ` de ${objet}` : ""} : ${b.ecarts.map((e) => e.item.libelle).join(" ; ")}`.slice(0, 2000),
        statut: "En traitement",
        sourceModule: "releves",
        sourceId: releve.id,
        createdById: ctx.userId,
      })
    : null;
  if (constat) await log(ctx, "constats", constat.id, "création", `${constat.numero} depuis le contrôle`);
  for (const e of b.ecarts) {
    const detail = e.item.type === "liste" ? (e.rep.lignes ?? []).filter((l) => l.etat === "non_conforme").map((l) => `n° ${l.numero} : ${l.commentaire}`).join(" ; ") : e.rep.commentaire ?? "";
    await prisma.action.create({
      data: {
        organizationId: ctx.orgId,
        createdById: ctx.userId,
        titre: `${e.item.libelle}${objet ? ` (${objet})` : ""}${detail ? ` : ${detail}` : ""}`.slice(0, 300),
        origine: "Contrôle",
        type: "Corrective",
        constatId: constat?.id ?? null,
        reference: `${g.code ? `${g.code} ` : ""}${g.titre} du ${frJour(date)}`,
        sourceModule: "releves",
        sourceId: releve.id,
        statut: "À faire",
        priorite: e.rep.r === "a_reporter" ? "Normale" : "Haute",
        echeance,
      },
    });
  }

  if (b.ecarts.length) after(() => Promise.all([prevenirDefaut(ctx, releve.id), avancerAlertes(ctx.orgId)]));
  revalidatePath("/", "layout");
  // Contrôle fait depuis « Avant le départ » : retour à l’étape suivante.
  const depart = String(fd.get("depart") ?? "").slice(0, 200);
  redirect(depart ? `/depart?${new URLSearchParams({ d: depart, ok: "controle" })}` : `/controles/${releve.id}?ok=1`);
}

export async function supprimerReleve(id: string) {
  const ctx = await getCtx();
  if (!can(ctx.role, "delete", "releves")) throw new Error("Droits insuffisants");
  const r = await prisma.releve.findFirst({ where: { id, organizationId: ctx.orgId } });
  if (!r) return;
  await prisma.releve.deleteMany({ where: { id, organizationId: ctx.orgId } });
  await log(ctx, "releves", id, "suppression", r.titre);
  revalidatePath("/", "layout");
  redirect("/controles");
}
