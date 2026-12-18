import { prisma } from "@/lib/db";
import { lancerVeille, legifranceConfiguree } from "@/lib/veille";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * Veille hebdomadaire pour toutes les entreprises. Appelée par la tâche planifiée
 * (Vercel Cron, ou crontab sur le serveur) avec l’en-tête Authorization: Bearer CRON_SECRET.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Non autorisé", { status: 401 });
  if (!legifranceConfiguree()) return Response.json({ ok: false, raison: "Identifiants PISTE manquants" });
  const orgs = await prisma.organization.findMany({ select: { id: true } });
  const bilan: Record<string, string> = {};
  for (const o of orgs) {
    try {
      bilan[o.id] = (await lancerVeille(o.id)).resultat;
    } catch (e) {
      bilan[o.id] = e instanceof Error ? e.message : "erreur";
    }
  }
  return Response.json({ ok: true, bilan });
}
