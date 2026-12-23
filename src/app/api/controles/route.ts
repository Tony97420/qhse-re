import { autreCompte, ctxApi, refus } from "@/lib/api";
import { enregistrerReleve } from "@/lib/soumission";

/** Contrôle rempli, envoyé tout de suite ou au retour du réseau. Rejouable sans doublon. */
export async function POST(req: Request) {
  const ctx = await ctxApi(req);
  if (ctx instanceof Response) return ctx;
  const corps = await req.json().catch(() => null);
  if (corps?.utilisateur !== ctx.userId) return autreCompte();
  const r = await enregistrerReleve(ctx, corps);
  if ("error" in r) return refus(r.error, r.code ? 409 : 422, r.code);
  return Response.json({ ok: true, id: r.id });
}
