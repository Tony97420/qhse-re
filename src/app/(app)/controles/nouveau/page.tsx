import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { Runner } from "@/components/grilles/Runner";
import { getCtx } from "@/lib/context";
import { isoDate } from "@/lib/format";
import { can, peutRemplir } from "@/lib/permissions";
import { jourPlanning } from "@/lib/planning";
import { estPetrolier, getGrille, nomsAnnuaire, referentiel } from "@/lib/releves";
import { sceller } from "@/lib/sceau";

export const metadata: Metadata = { title: "Nouveau contrôle" };

export default async function NouveauControle({ searchParams }: PageProps<"/controles/nouveau">) {
  const ctx = await getCtx();
  if (!can(ctx.role, "create", "releves")) notFound();
  const sp = await searchParams;
  const g = await getGrille(ctx, String(sp.grille ?? ""));
  if (!g || !g.actif || !peutRemplir(ctx.role, g.structure)) notFound();
  const { vehicules, sites } = await referentiel(ctx);
  const noms = g.structure.entete.some((c) => c.annuaire) ? await nomsAnnuaire(ctx) : [];
  const pick = (k: string) => (typeof sp[k] === "string" ? String(sp[k]) : undefined);
  const depart = pick("depart")?.slice(0, 200);
  const retour = depart
    ? { href: `/depart?${new URLSearchParams({ d: depart })}`, label: "Avant le départ" }
    : estPetrolier(g.structure) ? { href: "/petrole", label: "Contrôles pétroliers" } : { href: "/controles", label: "Contrôles" };
  return (
    <div>
      <Link href={retour.href} className="crumb"><ChevronLeft size={16} /> {retour.label}</Link>
      <Runner
        utilisateur={{ id: ctx.userId, orgId: ctx.orgId, nom: ctx.userName }}
        grille={sceller(ctx.orgId, g)}
        vehicules={vehicules}
        sites={sites}
        noms={noms}
        initial={{ tracteurId: pick("tracteur"), citerneId: pick("citerne"), siteId: pick("site") }}
        depart={depart ? { cle: depart, jour: isoDate(jourPlanning()) } : undefined}
      />
    </div>
  );
}
