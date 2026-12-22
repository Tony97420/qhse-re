"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { getCtx, type Ctx } from "@/lib/context";
import { prisma } from "@/lib/db";
import { CATEGORIES_DIFFUSION, EN_COURS, MAX_ENVOI, MAX_FICHIERS, RETIREE } from "@/lib/diffusions";
import { emailConfigure } from "@/lib/email";
import { prevenirParEmail } from "@/lib/diffusion-email";
import { can } from "@/lib/permissions";
import { aujourdhui } from "@/lib/plan";
import { log, parseDate, storeFile } from "@/lib/records";

export type DiffusionState = { error?: string } | undefined;

/** Ne garde que les personnes qui ont un compte dans l’entreprise. */
async function destinatairesValides(ctx: Ctx, fd: FormData) {
  const ids = [...new Set(fd.getAll("dest").map(String))];
  const membres = await prisma.member.findMany({ where: { organizationId: ctx.orgId, userId: { in: ids } }, select: { userId: true, user: { select: { name: true } } } });
  return membres.map((m) => ({ organizationId: ctx.orgId, userId: m.userId, nom: m.user.name }));
}

const personnes = (n: number) => `${n} personne${n > 1 ? "s" : ""}`;

export async function creerDiffusion(_prev: DiffusionState, fd: FormData): Promise<DiffusionState> {
  const ctx = await getCtx();
  if (!can(ctx.role, "create", "diffusions")) return { error: "Vous n’avez pas les droits pour cette opération." };

  const v = (k: string) => String(fd.get(k) ?? "").trim();
  const titre = v("titre").slice(0, 200);
  const categorie = v("categorie");
  const limite = v("dateLimite");
  const dateLimite = limite ? parseDate(limite) : null;
  if (!titre) return { error: "Donnez un titre à l’envoi." };
  if (!(CATEGORIES_DIFFUSION as readonly string[]).includes(categorie)) return { error: "Choisissez une catégorie." };
  if (limite && !dateLimite) return { error: "La date limite n’est pas valide." };
  if (dateLimite && dateLimite < aujourdhui()) return { error: "La date limite est déjà passée." };

  const destinataires = await destinatairesValides(ctx, fd);
  if (destinataires.length === 0) return { error: "Choisissez au moins une personne." };

  const envoyes = fd.getAll("fichiers").filter((f): f is File => f instanceof File && f.size > 0);
  if (envoyes.length > MAX_FICHIERS) return { error: `${MAX_FICHIERS} fichiers au maximum par envoi.` };
  if (envoyes.reduce((s, f) => s + f.size, 0) > MAX_ENVOI) return { error: `L’envoi dépasse ${MAX_ENVOI / 1024 / 1024} Mo.` };

  const fichiers: { organizationId: string; fichierId: string; nom: string; taille: number; ordre: number }[] = [];
  const documentId = v("documentId") || null;
  if (documentId) {
    const doc = await prisma.document.findFirst({ where: { id: documentId, organizationId: ctx.orgId, statut: "Diffusé" }, select: { fichierId: true } });
    const f = doc?.fichierId ? await prisma.fichier.findFirst({ where: { id: doc.fichierId, organizationId: ctx.orgId }, select: { id: true, nom: true, taille: true } }) : null;
    if (!f) return { error: "Ce document qualité n’a pas de fichier, ou n’est pas au statut « Diffusé »." };
    fichiers.push({ organizationId: ctx.orgId, fichierId: f.id, nom: f.nom, taille: f.taille, ordre: 0 });
  }
  if (fichiers.length + envoyes.length === 0) return { error: "Ajoutez au moins un fichier." };
  for (const f of envoyes) {
    const fichierId = await storeFile(ctx, f, MAX_ENVOI, false);
    fichiers.push({ organizationId: ctx.orgId, fichierId, nom: f.name.slice(0, 200), taille: f.size, ordre: fichiers.length });
  }

  const d = await prisma.diffusion.create({
    data: {
      organizationId: ctx.orgId,
      titre,
      categorie,
      message: v("message").slice(0, 4000) || null,
      dateLimite,
      documentId,
      auteurNom: ctx.userName,
      createdById: ctx.userId,
      fichiers: { create: fichiers },
      destinataires: { create: destinataires },
    },
  });
  await log(ctx, "diffusions", d.id, "envoi", `${titre} (${personnes(destinataires.length)})`);
  after(() => prevenirParEmail(ctx.orgId, d.id));
  revalidatePath("/", "layout");
  redirect(`/diffusions/${d.id}?ok=envoi`);
}

async function diffusionModifiable(id: string) {
  const ctx = await getCtx();
  if (!can(ctx.role, "update", "diffusions")) throw new Error("Droits insuffisants");
  const d = await prisma.diffusion.findFirst({ where: { id, organizationId: ctx.orgId, statut: EN_COURS } });
  if (!d) throw new Error("Envoi introuvable");
  return { ctx, d };
}

export async function ajouterDestinataires(id: string, _prev: DiffusionState, fd: FormData): Promise<DiffusionState> {
  const { ctx, d } = await diffusionModifiable(id);
  const destinataires = await destinatairesValides(ctx, fd);
  if (destinataires.length === 0) return { error: "Choisissez au moins une personne." };
  const { count } = await prisma.diffusionDestinataire.createMany({ data: destinataires.map((x) => ({ ...x, diffusionId: id })), skipDuplicates: true });
  await log(ctx, "diffusions", id, "ajout de destinataires", `${d.titre} (${personnes(count)})`);
  after(() => prevenirParEmail(ctx.orgId, id));
  revalidatePath("/", "layout");
  redirect(`/diffusions/${id}?ok=ajout`);
}

/** Envoie l’e-mail aux personnes qui ne l’ont pas reçu (échec, ou messagerie réglée après l’envoi). */
export async function renvoyerEmails(id: string) {
  const { ctx, d } = await diffusionModifiable(id);
  if (!emailConfigure()) return;
  const n = await prevenirParEmail(ctx.orgId, id);
  await log(ctx, "diffusions", id, "e-mails renvoyés", `${d.titre} (${personnes(n)})`);
  revalidatePath(`/diffusions/${id}`);
  redirect(`/diffusions/${id}?ok=email`);
}

/** Retire l’envoi : les salariés ne le voient plus, les preuves de lecture restent. */
export async function retirerDiffusion(id: string) {
  const { ctx, d } = await diffusionModifiable(id);
  await prisma.diffusion.update({ where: { id }, data: { statut: RETIREE } });
  await log(ctx, "diffusions", id, "retrait", d.titre);
  revalidatePath("/", "layout");
  redirect(`/diffusions/${id}`);
}

/** « J’ai lu et compris » : possible seulement quand tous les fichiers ont été ouverts. */
export async function confirmerLecture(id: string): Promise<DiffusionState> {
  const ctx = await getCtx();
  const moi = await prisma.diffusionDestinataire.findFirst({
    where: { diffusionId: id, userId: ctx.userId, organizationId: ctx.orgId, diffusion: { statut: EN_COURS } },
    include: { diffusion: { select: { titre: true, fichiers: { select: { fichierId: true } } } } },
  });
  if (!moi) return { error: "Ce document n’est plus disponible." };
  if (!moi.confirmeLe) {
    if (moi.diffusion.fichiers.some((f) => !moi.ouverts.includes(f.fichierId))) return { error: "Ouvrez d’abord tous les documents, puis confirmez." };
    await prisma.diffusionDestinataire.update({ where: { id: moi.id }, data: { confirmeLe: new Date() } });
    await log(ctx, "diffusions", id, "lecture confirmée", moi.diffusion.titre);
  }
  revalidatePath("/", "layout");
  return undefined;
}
