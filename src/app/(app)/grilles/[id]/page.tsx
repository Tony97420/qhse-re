import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { Editor } from "@/components/grilles/Editor";
import { getCtx } from "@/lib/context";
import { prisma } from "@/lib/db";
import { can } from "@/lib/permissions";
import { getGrille } from "@/lib/releves";
import { nouvelId, type GrilleInput } from "@/lib/grilles";

export const metadata: Metadata = { title: "Grille" };

export default async function GrillePage({ params, searchParams }: PageProps<"/grilles/[id]">) {
  const { id } = await params;
  const ctx = await getCtx();
  const isNew = id === "nouvelle";
  if (!can(ctx.role, isNew ? "create" : "read", "grilles")) notFound();
  const g = isNew ? null : await getGrille(ctx, id);
  if (!isNew && !g) notFound();
  const used = g ? await prisma.releve.count({ where: { organizationId: ctx.orgId, grilleId: g.id } }) : 0;
  const sp = await searchParams;

  const initial: GrilleInput = g
    ? { titre: g.titre, code: g.code ?? "", categorie: g.categorie as GrilleInput["categorie"], frequence: g.frequence as GrilleInput["frequence"], cible: g.cible as GrilleInput["cible"], actif: g.actif, structure: g.structure }
    : {
        titre: "", code: "", categorie: "Contrôle de site", frequence: "Quotidienne", cible: "site", actif: true,
        structure: { reponses: ["conforme", "non_conforme"], signature: true, entete: [], eliminatoires: [], bareme: [], sections: [{ id: nouvelId("s"), titre: "Points de contrôle", items: [{ id: nouvelId(), libelle: "", type: "conformite" }] }] },
      };

  return (
    <div>
      <Link href="/grilles" className="crumb"><ChevronLeft size={16} /> Grilles</Link>
      <Editor
        id={g?.id ?? null}
        initial={initial}
        version={g?.version ?? 1}
        used={used}
        canEdit={can(ctx.role, isNew ? "create" : "update", "grilles")}
        canDelete={!!g && can(ctx.role, "delete", "grilles")}
        created={!!sp.ok}
      />
    </div>
  );
}
