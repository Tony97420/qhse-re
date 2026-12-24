import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./auth";
import { prisma } from "./db";
import { asRole, type Role } from "./permissions";

export type Ctx = {
  userId: string;
  userName: string;
  email: string;
  orgId: string;
  orgName: string;
  role: Role;
};

/** Utilisateur connecté et son entreprise, ou la raison pour laquelle il n’y en a pas. */
export const lireCtx = cache(async (): Promise<Ctx | "session" | "sans-entreprise"> => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return "session";
  const memberships = await prisma.member.findMany({
    where: { userId: session.user.id },
    include: { organization: true },
    orderBy: { createdAt: "asc" },
  });
  if (memberships.length === 0) return "sans-entreprise";
  const active = (session.session as { activeOrganizationId?: string | null }).activeOrganizationId;
  const m = memberships.find((x) => x.organizationId === active) ?? memberships[0];
  return {
    userId: session.user.id,
    userName: session.user.name,
    email: session.user.email,
    orgId: m.organizationId,
    orgName: m.organization.name,
    role: asRole(m.role),
  };
});

/** Comme `lireCtx`, pour les pages et les actions : redirige vers la connexion sinon. */
export async function getCtx(): Promise<Ctx> {
  const ctx = await lireCtx();
  if (ctx === "session") redirect("/connexion");
  if (ctx === "sans-entreprise") redirect("/connexion?erreur=sans-entreprise");
  return ctx;
}
