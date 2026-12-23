"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getCtx } from "@/lib/context";
import { can, ownOnly } from "@/lib/permissions";
import { log } from "@/lib/records";
import { lireStructure } from "@/lib/releves";

export type SubmitState = { error?: string } | undefined;

const PNG = "data:image/png;base64,";

/** Signature ajoutée après coup (Responsable HSE, Direction), au nom du compte connecté. */
export async function signerReleve(id: string, signataire: string, _prev: SubmitState, fd: FormData): Promise<SubmitState> {
  const ctx = await getCtx();
  if (!can(ctx.role, "update", "releves")) return { error: "Vous n’avez pas les droits pour signer ce contrôle." };
  const r = await prisma.releve.findFirst({ where: { id, organizationId: ctx.orgId } });
  if (!r || (ownOnly(ctx.role, "releves") && r.createdById !== ctx.userId)) return { error: "Contrôle introuvable." };
  const qui = lireStructure(r.structure).signataires?.find((x) => x.id === signataire && x.moment === "apres");
  if (!qui) return { error: "Cette signature n’est pas prévue sur la fiche." };
  const image = String(fd.get("signature") ?? "");
  if (!image.startsWith(PNG) || image.length > 400_000) return { error: "Signez dans le cadre." };
  // L’index unique empêche de remplacer une signature déjà posée.
  const { count } = await prisma.releveSignature.createMany({
    data: [{ organizationId: ctx.orgId, releveId: id, signataire, libelle: qui.libelle, nom: ctx.userName, image, createdById: ctx.userId }],
    skipDuplicates: true,
  });
  if (!count) return { error: "Ce contrôle est déjà signé." };
  await log(ctx, "releves", id, "modification", qui.libelle);
  revalidatePath(`/controles/${id}`);
}

export async function supprimerReleve(id: string) {
  const ctx = await getCtx();
  if (!can(ctx.role, "delete", "releves")) throw new Error("Droits insuffisants");
  const r = await prisma.releve.findFirst({ where: { id, organizationId: ctx.orgId } });
  if (!r) return;
  await prisma.releveSignature.deleteMany({ where: { releveId: id, organizationId: ctx.orgId } });
  await prisma.releve.deleteMany({ where: { id, organizationId: ctx.orgId } });
  await log(ctx, "releves", id, "suppression", r.titre);
  revalidatePath("/", "layout");
  redirect("/controles");
}
