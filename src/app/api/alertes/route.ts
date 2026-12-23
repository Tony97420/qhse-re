import { avancerAlertes } from "@/lib/alertes";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";

/** Relances avant départ, chaque minute (service « veille » du serveur), avec Authorization: Bearer CRON_SECRET. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Non autorisé", { status: 401 });
  let envoyes = 0;
  for (const o of await prisma.organization.findMany({ select: { id: true } })) {
    try {
      envoyes += await avancerAlertes(o.id);
    } catch (e) {
      console.error("Alertes avant départ", o.id, e);
    }
  }
  return Response.json({ ok: true, envoyes });
}
