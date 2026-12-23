import "server-only";
import { lireCtx, type Ctx } from "./context";

export const refus = (error: string, status = 422, code?: string) => Response.json({ error, code }, { status, headers: { "Cache-Control": "no-store" } });

/**
 * Compte connecté pour un appel de l’application, ou la réponse d’erreur. L’en-tête X-QHSE ne peut pas être ajouté
 * par un autre site. Une fiche préparée par quelqu’un d’autre (tablette partagée) n’est jamais prise sous ce compte.
 */
export async function ctxApi(req: Request): Promise<Ctx | Response> {
  if (req.headers.get("x-qhse") !== "1") return refus("Appel refusé.", 403);
  const ctx = await lireCtx();
  if (ctx === "session") return refus("Reconnectez-vous.", 401, "session");
  if (ctx === "sans-entreprise") return refus("Votre compte n’est rattaché à aucune entreprise.", 403);
  return ctx;
}
export const autreCompte = () => refus("Cette fiche appartient à un autre compte.", 409, "compte");
