import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { NouvelleDiffusion } from "@/components/diffusions/NouvelleDiffusion";
import { getCtx } from "@/lib/context";
import { prisma } from "@/lib/db";
import { CATEGORIES_DIFFUSION, MAX_ENVOI, MAX_FICHIERS, candidats } from "@/lib/diffusions";
import { emailConfigure } from "@/lib/email";
import { isoDate } from "@/lib/format";
import { can } from "@/lib/permissions";
import { aujourdhui } from "@/lib/plan";

export const metadata: Metadata = { title: "Envoyer un document" };

export default async function NouvelleDiffusionPage({ searchParams }: PageProps<"/diffusions/nouveau">) {
  const ctx = await getCtx();
  if (!can(ctx.role, "create", "diffusions")) notFound();
  const { document } = await searchParams;
  const doc = typeof document === "string" ? await prisma.document.findFirst({ where: { id: document, organizationId: ctx.orgId, statut: "Diffusé", fichierId: { not: null } } }) : null;
  const fichier = doc ? await prisma.fichier.findFirst({ where: { id: doc.fichierId!, organizationId: ctx.orgId }, select: { nom: true } }) : null;
  return (
    <div className="form">
      <Link href="/diffusions" className="crumb"><ChevronLeft size={16} /> Diffusion de documents</Link>
      <div className="pagehead">
        <div>
          <h1>Envoyer un document</h1>
          <p>Chaque destinataire {emailConfigure() ? "reçoit un e-mail, " : ""}le trouve en tête de sa page d’accueil et doit confirmer qu’il l’a lu.</p>
        </div>
      </div>
      <NouvelleDiffusion
        categories={CATEGORIES_DIFFUSION}
        candidats={await candidats(ctx)}
        maxEnvoi={MAX_ENVOI}
        maxFichiers={MAX_FICHIERS}
        aujourdhui={isoDate(aujourdhui())}
        document={doc && fichier ? { id: doc.id, titre: `${doc.code} · ${doc.titre} (version ${doc.version})`, nom: fichier.nom } : null}
      />
    </div>
  );
}
