import "server-only";
import { auth } from "./auth";
import { prisma } from "./db";
import type { Role } from "./permissions";

/** Crée un compte avec mot de passe sans ouvrir de session (utilisé par l’installation et l’administrateur). */
export async function createUserWithPassword(input: { name: string; email: string; password: string }) {
  const ctx = await auth.$context;
  const email = input.email.trim().toLowerCase();
  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) throw new Error("Un compte existe déjà avec cette adresse e-mail.");
  if (input.password.length < 10) throw new Error("Le mot de passe doit faire au moins 10 caractères.");
  const user = await ctx.internalAdapter.createUser({ name: input.name.trim(), email, emailVerified: false }, { method: "admin" });
  const hash = await ctx.password.hash(input.password);
  await ctx.internalAdapter.linkAccount({ userId: user.id, providerId: "credential", accountId: user.id, password: hash });
  return user;
}

export async function addMember(orgId: string, userId: string, role: Role) {
  return prisma.member.create({
    data: { id: crypto.randomUUID(), organizationId: orgId, userId, role, createdAt: new Date() },
  });
}
