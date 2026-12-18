"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getCtx } from "@/lib/context";
import { can } from "@/lib/permissions";
import { log } from "@/lib/records";
import { grilleSchema } from "@/lib/grilles";
import { getGrille, installerBibliotheque } from "@/lib/releves";

export type GrilleState = { error?: string; ok?: boolean } | undefined;

/** Crée ou modifie une grille. La version augmente quand le contenu change. */
export async function enregistrerGrille(id: string | null, _prev: GrilleState, fd: FormData): Promise<GrilleState> {
  const ctx = await getCtx();
  if (!can(ctx.role, id ? "update" : "create", "grilles")) return { error: "Vous n’avez pas les droits pour modifier les grilles." };
  let raw: unknown;
  try {
    raw = JSON.parse(String(fd.get("grille") ?? ""));
  } catch {
    return { error: "Grille illisible." };
  }
  const parsed = grilleSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Grille invalide." };
  const g = parsed.data;
  const ids = g.structure.sections.flatMap((s) => [s.id, ...s.items.map((i) => i.id)]);
  if (new Set(ids).size !== ids.length) return { error: "Deux points ont le même identifiant : rechargez la page." };
  for (const s of g.structure.sections) for (const it of s.items) if (it.type === "note" && !it.points) return { error: `Indiquez le barème de « ${it.libelle} ».` };

  const data = { titre: g.titre, code: g.code || null, categorie: g.categorie, frequence: g.frequence, cible: g.cible, actif: g.actif, structure: g.structure };
  if (id) {
    const old = await getGrille(ctx, id);
    if (!old) return { error: "Grille introuvable." };
    const changed = JSON.stringify(old.structure) !== JSON.stringify(g.structure);
    await prisma.grille.update({ where: { id }, data: { ...data, version: changed ? old.version + 1 : old.version } });
    await log(ctx, "grilles", id, "modification", g.titre);
    revalidatePath("/", "layout");
    return { ok: true };
  }
  const created = await prisma.grille.create({ data: { ...data, organizationId: ctx.orgId, createdById: ctx.userId } });
  await log(ctx, "grilles", created.id, "création", g.titre);
  revalidatePath("/", "layout");
  redirect(`/grilles/${created.id}?ok=1`);
}

export async function dupliquerGrille(id: string) {
  const ctx = await getCtx();
  if (!can(ctx.role, "create", "grilles")) throw new Error("Droits insuffisants");
  const g = await getGrille(ctx, id);
  if (!g) throw new Error("Grille introuvable");
  const created = await prisma.grille.create({
    data: { organizationId: ctx.orgId, createdById: ctx.userId, titre: `${g.titre} (copie)`, code: g.code, categorie: g.categorie, frequence: g.frequence, cible: g.cible, actif: false, structure: g.structure },
  });
  await log(ctx, "grilles", created.id, "création", `Copie de ${g.titre}`);
  revalidatePath("/", "layout");
  redirect(`/grilles/${created.id}`);
}

export async function supprimerGrille(id: string) {
  const ctx = await getCtx();
  if (!can(ctx.role, "delete", "grilles")) throw new Error("Droits insuffisants");
  const g = await getGrille(ctx, id);
  if (!g) return;
  const used = await prisma.releve.count({ where: { organizationId: ctx.orgId, grilleId: id } });
  if (used > 0) {
    // Une grille déjà remplie est archivée, pas supprimée : les relevés restent consultables.
    await prisma.grille.update({ where: { id }, data: { actif: false } });
    await log(ctx, "grilles", id, "archivage", g.titre);
  } else {
    await prisma.grille.deleteMany({ where: { id, organizationId: ctx.orgId } });
    await log(ctx, "grilles", id, "suppression", g.titre);
  }
  revalidatePath("/", "layout");
  redirect("/grilles");
}

export async function ajouterModele(modele: string) {
  const ctx = await getCtx();
  if (!can(ctx.role, "create", "grilles")) throw new Error("Droits insuffisants");
  const n = await installerBibliotheque(ctx.orgId, ctx.userId, modele);
  if (n) await log(ctx, "grilles", modele, "création", "Depuis la bibliothèque");
  revalidatePath("/", "layout");
  redirect("/grilles?ajout=1");
}
