import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

// Sert un fichier uniquement aux membres de l’entreprise propriétaire.
export async function GET(_req: Request, { params }: RouteContext<"/api/fichiers/[id]">) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return new Response("Non connecté", { status: 401 });
  const { id } = await params;
  const file = await prisma.fichier.findUnique({ where: { id } });
  if (!file) return new Response("Introuvable", { status: 404 });
  const member = await prisma.member.findFirst({ where: { userId: session.user.id, organizationId: file.organizationId } });
  if (!member) return new Response("Introuvable", { status: 404 });
  return new Response(Buffer.from(file.contenu), {
    headers: {
      "Content-Type": file.typeMime,
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(file.nom)}`,
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
