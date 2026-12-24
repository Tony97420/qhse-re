import { autreCompte, ctxApi, refus } from "@/lib/api";
import { prisma } from "@/lib/db";
import { can } from "@/lib/permissions";
import { MAX_PHOTO } from "@/lib/soumission";

/** Photo d’un contrôle, envoyée avant lui. Rejouable : la clé de l’appareil évite les doublons. */
export async function POST(req: Request) {
  const ctx = await ctxApi(req);
  if (ctx instanceof Response) return ctx;
  if (!can(ctx.role, "create", "releves")) return refus("Vous n’avez pas les droits pour remplir une grille.", 403);
  const q = new URL(req.url).searchParams;
  if (q.get("utilisateur") !== ctx.userId) return autreCompte();
  const cleClient = q.get("cle") ?? "";
  if (!/^[0-9a-f-]{36}$/.test(cleClient)) return refus("Photo illisible.");
  const typeMime = req.headers.get("content-type") ?? "";
  if (!typeMime.startsWith("image/") || Number(req.headers.get("content-length") ?? 0) > MAX_PHOTO) return refus("Photo refusée : image de 8 Mo maximum.");
  const contenu = new Uint8Array(await req.arrayBuffer());
  if (!contenu.length || contenu.length > MAX_PHOTO) return refus("Photo refusée : image de 8 Mo maximum.");
  await prisma.fichier.createMany({
    data: [{ organizationId: ctx.orgId, cleClient, nom: (q.get("nom") || "photo.jpg").slice(0, 200), typeMime: typeMime.slice(0, 100), taille: contenu.length, contenu, createdById: ctx.userId }],
    skipDuplicates: true,
  });
  return Response.json({ ok: true });
}
