import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { Runner } from "@/components/grilles/Runner";
import { getCtx } from "@/lib/context";
import { can } from "@/lib/permissions";
import { getGrille, referentiel } from "@/lib/releves";

export const metadata: Metadata = { title: "Nouveau contrôle" };

export default async function NouveauControle({ searchParams }: PageProps<"/controles/nouveau">) {
  const ctx = await getCtx();
  if (!can(ctx.role, "create", "releves")) notFound();
  const sp = await searchParams;
  const g = await getGrille(ctx, String(sp.grille ?? ""));
  if (!g || !g.actif) notFound();
  const { vehicules, sites } = await referentiel(ctx);
  const pick = (k: string) => (typeof sp[k] === "string" ? String(sp[k]) : undefined);
  return (
    <div>
      <Link href="/controles" className="crumb"><ChevronLeft size={16} /> Contrôles</Link>
      <Runner
        grille={{ id: g.id, titre: g.titre, code: g.code, cible: g.cible as never, version: g.version, structure: g.structure }}
        vehicules={vehicules}
        sites={sites}
        initial={{ tracteurId: pick("tracteur"), citerneId: pick("citerne"), siteId: pick("site") }}
      />
    </div>
  );
}
