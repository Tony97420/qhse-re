"use server";

import { z } from "zod";
import { getCtx } from "@/lib/context";
import { prisma } from "@/lib/db";
import { estResponsable } from "@/lib/depart";
import { adressePushValide, envoyerPush } from "@/lib/push";

const Abonnement = z.object({ endpoint: z.string().max(1000), keys: z.object({ p256dh: z.string().regex(/^[\w-]{80,100}=*$/), auth: z.string().regex(/^[\w-]{20,30}=*$/) }) });

/** Inscrit cet appareil puis lui envoie un essai : la personne voit tout de suite que cela marche. */
export async function inscrireAppareil(donnees: unknown): Promise<{ ok: boolean }> {
  const ctx = await getCtx();
  const lu = Abonnement.safeParse(donnees);
  if (!(await estResponsable(ctx)) || !lu.success || !adressePushValide(lu.data.endpoint)) return { ok: false };
  const { endpoint, keys } = lu.data;
  const data = { organizationId: ctx.orgId, userId: ctx.userId, p256dh: keys.p256dh, auth: keys.auth };
  await prisma.abonnementPush.upsert({ where: { endpoint }, create: { endpoint, ...data }, update: data });
  return essayer();
}

export async function essayer(): Promise<{ ok: boolean }> {
  const ctx = await getCtx();
  const n = await envoyerPush(ctx.orgId, ctx.userId, { titre: "Notifications activées", texte: "Les alertes avant départ arriveront ici.", lien: "/departs", tag: "essai" });
  return { ok: n > 0 };
}

export async function retirerAppareil(endpoint: string) {
  const ctx = await getCtx();
  await prisma.abonnementPush.deleteMany({ where: { endpoint: String(endpoint), userId: ctx.userId } });
}
