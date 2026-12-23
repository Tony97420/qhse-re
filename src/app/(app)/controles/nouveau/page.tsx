import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { Runner } from "@/components/grilles/Runner";
import { getCtx } from "@/lib/context";
import { prisma } from "@/lib/db";
import { can, peutRemplir } from "@/lib/permissions";
import { estPetrolier, getGrille, referentiel } from "@/lib/releves";

export const metadata: Metadata = { title: "Nouveau contrôle" };

export default async function NouveauControle({ searchParams }: PageProps<"/controles/nouveau">) {
  const ctx = await getCtx();
  if (!can(ctx.role, "create", "releves")) notFound();
  const sp = await searchParams;
  const g = await getGrille(ctx, String(sp.grille ?? ""));
  if (!g || !g.actif || !peutRemplir(ctx.role, g.structure)) notFound();
  const { vehicules, sites } = await referentiel(ctx);
  // L’annuaire n’est lu que pour les grilles qui le proposent, et par un rôle qui y a accès.
  const annuaire = g.structure.entete.some((c) => c.annuaire) && can(ctx.role, "read", "personnes");
  const noms = annuaire ? (await prisma.personne.findMany({ where: { organizationId: ctx.orgId, OR: [{ statut: null }, { statut: { not: "Parti" } }] }, orderBy: { nom: "asc" }, select: { nom: true } })).map((x) => x.nom) : [];
  const pick = (k: string) => (typeof sp[k] === "string" ? String(sp[k]) : undefined);
  return (
    <div>
      <Link href={estPetrolier(g.structure) ? "/petrole" : "/controles"} className="crumb"><ChevronLeft size={16} /> {estPetrolier(g.structure) ? "Contrôles pétroliers" : "Contrôles"}</Link>
      <Runner
        grille={{ id: g.id, titre: g.titre, code: g.code, cible: g.cible as never, version: g.version, structure: g.structure }}
        vehicules={vehicules}
        sites={sites}
        noms={[...new Set(noms)]}
        initial={{ tracteurId: pick("tracteur"), citerneId: pick("citerne"), siteId: pick("site") }}
      />
    </div>
  );
}
