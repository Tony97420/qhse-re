import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { Badge } from "@/components/Cell";
import { getCtx } from "@/lib/context";
import { prisma } from "@/lib/db";
import { BIBLIOTHEQUE } from "@/lib/bibliotheque";
import { can } from "@/lib/permissions";
import { lireStructure } from "@/lib/releves";
import { ajouterModele } from "./actions";

export const metadata: Metadata = { title: "Grilles" };

export default async function GrillesPage({ searchParams }: PageProps<"/grilles">) {
  const ctx = await getCtx();
  if (!can(ctx.role, "read", "grilles")) notFound();
  const sp = await searchParams;
  const [grilles, usage] = await Promise.all([
    prisma.grille.findMany({ where: { organizationId: ctx.orgId }, orderBy: [{ actif: "desc" }, { categorie: "asc" }, { titre: "asc" }] }),
    prisma.releve.groupBy({ by: ["grilleId"], where: { organizationId: ctx.orgId }, _count: true }),
  ]);
  const count = new Map(usage.map((u) => [u.grilleId, u._count]));
  const installes = new Set(grilles.map((g) => g.modele));
  const dispo = BIBLIOTHEQUE.filter((m) => !installes.has(m.modele));
  const canEdit = can(ctx.role, "create", "grilles");

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>Grilles</h1>
          <p>Modèles de contrôles, d’évaluations, de visites et d’audits. Modifiez-les sans développement : les contrôles déjà faits gardent la version utilisée.</p>
        </div>
        {canEdit && <Link className="btn btn-primary" href="/grilles/nouvelle"><Plus size={18} /> Nouvelle grille</Link>}
      </div>
      {sp.ajout && <div className="alert success" role="status">Modèle ajouté.</div>}
      <div className="tablewrap">
        <table className="stack">
          <thead><tr><th>Grille</th><th>Catégorie</th><th>Fréquence</th><th>Points</th><th>Remplie</th><th>État</th></tr></thead>
          <tbody>
            {grilles.map((g) => {
              const s = lireStructure(g.structure);
              const pts = s.sections.reduce((a, x) => a + x.items.length, 0);
              return (
                <tr key={g.id}>
                  <td data-label="Grille"><Link className="rowlink" href={`/grilles/${g.id}`}>{g.titre}</Link>{g.code && <span className="muted"> · {g.code}</span>}</td>
                  <td data-label="Catégorie">{g.categorie}</td>
                  <td data-label="Fréquence">{g.frequence}</td>
                  <td data-label="Points">{pts}</td>
                  <td data-label="Remplie">{count.get(g.id) ?? 0} fois</td>
                  <td data-label="État"><Badge value={g.actif ? "Actif" : "Archivée"} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {canEdit && dispo.length > 0 && (
        <section style={{ marginTop: 32 }}>
          <h2>Bibliothèque de modèles</h2>
          <ul className="feed">
            {dispo.map((m) => (
              <li key={m.modele} style={{ justifyContent: "space-between", alignItems: "center" }}>
                <div><b>{m.titre}</b><div className="muted" style={{ fontSize: "0.875rem" }}>{m.description}</div></div>
                <form action={ajouterModele.bind(null, m.modele)}><button className="btn btn-ghost btn-sm" type="submit"><Plus size={16} /> Ajouter</button></form>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
