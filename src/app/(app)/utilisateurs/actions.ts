"use server";

import { revalidatePath } from "next/cache";
import { getCtx } from "@/lib/context";
import { prisma } from "@/lib/db";
import { ROLES, asRole, canManageUsers } from "@/lib/permissions";
import { addMember, createUserWithPassword } from "@/lib/users";
import { log } from "@/lib/records";

export type UserFormState = { error?: string; ok?: string } | undefined;

export async function createUser(_prev: UserFormState, fd: FormData): Promise<UserFormState> {
  const ctx = await getCtx();
  if (!canManageUsers(ctx.role)) return { error: "Réservé à l’administrateur." };
  const role = String(fd.get("role"));
  if (!(ROLES as readonly string[]).includes(role)) return { error: "Rôle invalide." };
  try {
    const user = await createUserWithPassword({ name: String(fd.get("name") ?? ""), email: String(fd.get("email") ?? ""), password: String(fd.get("password") ?? "") });
    await addMember(ctx.orgId, user.id, asRole(role));
    await log(ctx, "utilisateurs", user.id, "création", `${user.name} (${role})`);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Erreur." };
  }
  revalidatePath("/utilisateurs");
  return { ok: "Compte créé. Transmettez le mot de passe provisoire à la personne." };
}

export async function changeRole(memberId: string, fd: FormData) {
  const ctx = await getCtx();
  if (!canManageUsers(ctx.role)) throw new Error("Réservé à l’administrateur.");
  const role = asRole(String(fd.get("role")));
  const m = await prisma.member.findFirst({ where: { id: memberId, organizationId: ctx.orgId } });
  if (!m || m.userId === ctx.userId) return;
  await prisma.member.update({ where: { id: memberId }, data: { role } });
  await log(ctx, "utilisateurs", m.userId, "changement de rôle", role);
  revalidatePath("/utilisateurs");
}

/** Désigne (ou non) la personne qui lit l’humeur des chauffeurs et reçoit les alertes avant départ. */
export async function designerResponsable(userId: string, designer: boolean) {
  const ctx = await getCtx();
  if (!canManageUsers(ctx.role)) throw new Error("Réservé à l’administrateur.");
  const m = await prisma.member.findFirst({ where: { userId, organizationId: ctx.orgId }, include: { user: { select: { name: true } } } });
  if (!m || asRole(m.role) === "salarie") return;
  const cle = { organizationId: ctx.orgId, userId };
  if (designer) {
    const dernier = await prisma.responsableDepart.aggregate({ where: { organizationId: ctx.orgId }, _max: { ordre: true } });
    await prisma.responsableDepart.createMany({ data: { ...cle, ordre: (dernier._max.ordre ?? 0) + 1 }, skipDuplicates: true });
  }
  else await prisma.responsableDepart.deleteMany({ where: cle });
  await log(ctx, "utilisateurs", userId, designer ? "désignation" : "fin de désignation", `Alertes avant départ : ${m.user.name}`);
  revalidatePath("/", "layout");
}

/** Ordre d’appel des responsables désignés. */
export async function reglerResponsables(_prev: UserFormState, fd: FormData): Promise<UserFormState> {
  const ctx = await getCtx();
  if (!canManageUsers(ctx.role)) return { error: "Réservé à l’administrateur." };
  const designes = await prisma.responsableDepart.findMany({ where: { organizationId: ctx.orgId } });
  const maj = designes.map((d) => ({ userId: d.userId, ordre: Math.min(99, Math.max(1, Number(fd.get(`ordre_${d.userId}`)) || d.ordre)) }));
  await prisma.$transaction(maj.map(({ userId, ...data }) => prisma.responsableDepart.updateMany({ where: { organizationId: ctx.orgId, userId }, data })));
  await log(ctx, "utilisateurs", ctx.orgId, "modification", "Ordre d’appel des alertes avant départ");
  revalidatePath("/utilisateurs");
  return { ok: "Ordre d’appel enregistré." };
}

export async function removeMember(memberId: string) {
  const ctx = await getCtx();
  if (!canManageUsers(ctx.role)) throw new Error("Réservé à l’administrateur.");
  const m = await prisma.member.findFirst({ where: { id: memberId, organizationId: ctx.orgId } });
  if (!m || m.userId === ctx.userId) return;
  await prisma.member.delete({ where: { id: memberId } });
  await prisma.responsableDepart.deleteMany({ where: { organizationId: ctx.orgId, userId: m.userId } });
  await prisma.abonnementPush.deleteMany({ where: { organizationId: ctx.orgId, userId: m.userId } });
  await prisma.session.deleteMany({ where: { userId: m.userId } });
  await log(ctx, "utilisateurs", m.userId, "retrait de l’entreprise");
  revalidatePath("/utilisateurs");
}
