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

/** Utilisateur connecté et son entreprise. Redirige vers la connexion sinon. */
export const getCtx = cache(async (): Promise<Ctx> => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/connexion");
  const memberships = await prisma.member.findMany({
    where: { userId: session.user.id },
    include: { organization: true },
    orderBy: { createdAt: "asc" },
  });
  if (memberships.length === 0) redirect("/connexion?erreur=sans-entreprise");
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
