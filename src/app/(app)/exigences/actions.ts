"use server";

import { revalidatePath } from "next/cache";
import { getCtx } from "@/lib/context";
import { prisma } from "@/lib/db";
import { THEMES_VEILLE } from "@/lib/modules";
import { can } from "@/lib/permissions";
import { aujourdhui, plusJours } from "@/lib/plan";
import { log } from "@/lib/records";
import { EXIGENCES_DE_BASE, configVeille, lancerVeille, type MotCle } from "@/lib/veille";

export type VeilleState = { ok?: string; error?: string } | undefined;

async function ctxAnimateur() {
  const ctx = await getCtx();
  if (!can(ctx.role, "update", "exigences")) throw new Error("Droits insuffisants");
  return ctx;
}

export async function rechercherMaintenant(_prev: VeilleState): Promise<VeilleState> {
  const ctx = await ctxAnimateur();
  try {
    const r = await lancerVeille(ctx.orgId);
    await log(ctx, "exigences", "veille", "veille Légifrance", r.resultat);
    revalidatePath("/exigences");
    return { ok: `Recherche terminée : ${r.resultat}.` };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "La recherche a échoué." };
  }
}

/** Mots-clés : une ligne par mot-clé, « Thème : mots ». */
export async function enregistrerMotsCles(_prev: VeilleState, fd: FormData): Promise<VeilleState> {
  const ctx = await ctxAnimateur();
  const mots: MotCle[] = [];
  for (const brut of String(fd.get("motsCles") ?? "").split("\n")) {
    const l = brut.trim();
    if (!l) continue;
    const i = l.indexOf(":");
    const theme = i > 0 ? l.slice(0, i).trim() : "Autre";
    const mot = (i > 0 ? l.slice(i + 1) : l).trim().slice(0, 120);
    if (!mot) continue;
    mots.push({ theme: (THEMES_VEILLE as readonly string[]).includes(theme) ? theme : "Autre", mot });
  }
  if (mots.length > 40) return { error: "40 mots-clés au maximum." };
  const cfg = await configVeille(ctx.orgId);
  await prisma.veilleConfig.upsert({
    where: { organizationId: ctx.orgId },
    create: { organizationId: ctx.orgId, motsCles: mots },
    update: { motsCles: mots },
  });
  await log(ctx, "exigences", "veille", "mots-clés", `${cfg.motsCles.length} → ${mots.length}`);
  revalidatePath("/exigences");
  return { ok: `${mots.length} mot${mots.length > 1 ? "s" : ""}-clé${mots.length > 1 ? "s" : ""} enregistré${mots.length > 1 ? "s" : ""}.` };
}

export async function installerExigencesBase() {
  const ctx = await ctxAnimateur();
  const deja = new Set((await prisma.exigence.findMany({ where: { organizationId: ctx.orgId }, select: { titre: true } })).map((e) => e.titre));
  const echeance = plusJours(aujourdhui(), 30);
  let n = 0;
  for (const e of EXIGENCES_DE_BASE) {
    if (deja.has(e.titre)) continue;
    await prisma.exigence.create({
      data: { ...e, organizationId: ctx.orgId, applicable: "À évaluer", conformite: "À évaluer", prochaineEvaluation: echeance, createdById: ctx.userId },
    });
    n++;
  }
  await log(ctx, "exigences", "veille", "registre de base", `${n} exigences ajoutées`);
  revalidatePath("/", "layout");
}
