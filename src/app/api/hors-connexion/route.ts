import { ctxApi } from "@/lib/api";
import { preparerPaquet } from "@/lib/paquet";

/** Fiches, listes et départs que la personne connectée peut utiliser sans réseau. */
export async function GET(req: Request) {
  const ctx = await ctxApi(req);
  if (ctx instanceof Response) return ctx;
  return Response.json({ ok: true, paquet: await preparerPaquet(ctx) }, { headers: { "Cache-Control": "private, no-store" } });
}
