import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { fichierAutorise, noterOuverture } from "@/lib/diffusions";
import { accesTerrain, asRole } from "@/lib/permissions";

// Sert un fichier uniquement aux membres de l’entreprise propriétaire.
// « ?diffusion=… » : ouverture depuis un document reçu, gardée comme preuve de lecture.
export async function GET(req: Request, { params }: RouteContext<"/api/fichiers/[id]">) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return new Response("Non connecté", { status: 401 });
  const { id } = await params;
  const file = await prisma.fichier.findUnique({ where: { id } });
  if (!file) return new Response("Introuvable", { status: 404 });
  const member = await prisma.member.findFirst({ where: { userId: session.user.id, organizationId: file.organizationId } });
  if (!member) return new Response("Introuvable", { status: 404 });
  if (accesTerrain(asRole(member.role)) && !(await fichierAutorise(file.organizationId, session.user.id, id))) return new Response("Introuvable", { status: 404 });

  const diffusion = new URL(req.url).searchParams.get("diffusion");
  if (diffusion) await noterOuverture(file.organizationId, session.user.id, diffusion, id);

  // Images et PDF s’affichent ; le reste (Word, Excel, page web…) se télécharge.
  const pdf = file.typeMime === "application/pdf";
  const affichable = pdf || file.typeMime.startsWith("image/");
  return new Response(Buffer.from(file.contenu), {
    headers: {
      "Content-Type": file.typeMime,
      "Content-Disposition": `${affichable ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(file.nom)}`,
      "Cache-Control": diffusion ? "private, no-store" : "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
      // « sandbox » empêche le lecteur PDF de Chrome de s’ouvrir : il est réservé aux autres fichiers.
      "Content-Security-Policy": pdf ? "frame-ancestors 'self'" : "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
