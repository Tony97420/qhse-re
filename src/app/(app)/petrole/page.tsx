import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { Badge, DueDate } from "@/components/Cell";
import { getCtx } from "@/lib/context";
import { prisma } from "@/lib/db";
import { frDate } from "@/lib/format";
import type { ModeleFiche } from "@/lib/grilles";
import { accesTerrain, can, peutRemplir } from "@/lib/permissions";
import { ajouterMois, estPetrolier, lireStructure } from "@/lib/releves";

export const metadata: Metadata = { title: "Contrôles pétroliers" };

const CONTEXTE: Record<ModeleFiche, string> = {
  safe_to_load: "Camion à l’arrêt, hors exploitation",
  safe_to_operate: "Camion à l’arrêt, hors exploitation · tous les 6 mois",
  audit: "En station, pendant une livraison",
};
const ORDRE: ModeleFiche[] = ["safe_to_load", "safe_to_operate", "audit"];

/** Contrôles de l’auditeur, séparés de ceux du chauffeur et sans lien avec les tournées du planning. */
export default async function PetrolePage() {
  const ctx = await getCtx();
  if (accesTerrain(ctx.role) || !can(ctx.role, "read", "releves")) notFound();
  const org = { organizationId: ctx.orgId };
  const grilles = (await prisma.grille.findMany({ where: org, orderBy: { titre: "asc" } })).map((g) => ({ ...g, structure: lireStructure(g.structure) })).filter((g) => estPetrolier(g.structure));
  const actives = grilles
    .filter((g) => g.actif && peutRemplir(ctx.role, g.structure))
    .sort((a, b) => ORDRE.indexOf(a.structure.fiche!.modele) - ORDRE.indexOf(b.structure.fiche!.modele));
  const sto = grilles.filter((g) => g.structure.fiche!.modele === "safe_to_operate").map((g) => g.id);

  const [releves, inspections, vehicules] = await Promise.all([
    prisma.releve.findMany({
      where: { ...org, grilleId: { in: grilles.map((g) => g.id) } },
      orderBy: { createdAt: "desc" },
      take: 200,
      select: { id: true, titre: true, code: true, date: true, tracteurId: true, citerneId: true, evalue: true, auteurNom: true, resultat: true, nbEcarts: true },
    }),
    prisma.releve.findMany({ where: { ...org, grilleId: { in: sto } }, orderBy: { createdAt: "desc" }, select: { id: true, date: true, tracteurId: true, nbEcarts: true, resultat: true } }),
    prisma.vehicule.findMany({ where: org, select: { id: true, immatriculation: true, type: true, etat: true } }),
  ]);
  const parId = new Map(vehicules.map((v) => [v.id, v]));

  // Un véhicule entre au calendrier à sa première inspection ; l’échéance part de la dernière réussie.
  const calendrier = vehicules
    .filter((v) => v.etat !== "Hors parc")
    .flatMap((v) => {
      const siennes = inspections.filter((r) => r.tracteurId === v.id);
      if (!siennes.length) return [];
      const reussie = siennes.find((r) => r.nbEcarts === 0);
      return [{ v, derniere: siennes[0], prochaine: reussie ? ajouterMois(reussie.date, 6) : null }];
    })
    .sort((a, b) => (a.prochaine?.getTime() ?? 0) - (b.prochaine?.getTime() ?? 0));

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>Contrôles pétroliers</h1>
          <p>Contrôles de l’auditeur sur la tablette, avec la fiche PDF au format d’origine. Ceux du chauffeur restent dans « Contrôles ».</p>
        </div>
      </div>

      <section aria-labelledby="t-faire" style={{ marginBottom: 32 }}>
        <h2 id="t-faire">Faire un contrôle</h2>
        <p className="muted" style={{ margin: "-4px 0 12px" }}>Sans réseau, <Link href="/hors-connexion" prefetch={false}>ouvrez vos fiches gardées sur cet appareil</Link>.</p>
        {actives.length === 0 ? (
          <div className="empty"><b>Aucune fiche installée</b>Ajoutez-les depuis Réglages, Grilles, « Bibliothèque de modèles ».</div>
        ) : (
          <div className="tiles">
            {actives.map((g) => (
              <Link key={g.id} className="tile" href={`/controles/nouveau?grille=${g.id}`}>
                <span className="k">{g.code}</span>
                <b>{g.titre}</b>
                <span className="muted" style={{ paddingRight: 24 }}>{CONTEXTE[g.structure.fiche!.modele]}</span>
                <ChevronRight className="go" size={20} />
              </Link>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="t-cal" style={{ marginBottom: 32 }}>
        <h2 id="t-cal">Calendrier Safe to Operate</h2>
        {calendrier.length === 0 ? (
          <div className="empty"><b>Aucune inspection enregistrée</b>Un véhicule entre dans ce calendrier à sa première inspection. La suivante est prévue 6 mois après.</div>
        ) : (
          <div className="tablewrap">
            <table className="stack">
              <thead><tr><th>Véhicule</th><th>Dernière inspection</th><th>Résultat</th><th>Prochaine avant le</th></tr></thead>
              <tbody>
                {calendrier.map(({ v, derniere, prochaine }) => (
                  <tr key={v.id}>
                    <td data-label="Véhicule">{v.immatriculation} · {v.type}</td>
                    <td data-label="Dernière inspection"><Link className="rowlink" href={`/controles/${derniere.id}`}>{frDate(derniere.date)}</Link></td>
                    <td data-label="Résultat"><Badge value={derniere.resultat ?? ""} /></td>
                    <td data-label="Prochaine avant le">{prochaine ? <DueDate value={prochaine} /> : "À refaire"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="t-hist">
        <h2 id="t-hist">Historique</h2>
        {releves.length === 0 ? (
          <div className="empty"><b>Aucun contrôle enregistré</b>Les contrôles remplis apparaîtront ici.</div>
        ) : (
          <div className="tablewrap">
            <table className="stack">
              <thead><tr><th>Date</th><th>Fiche</th><th>Véhicule et chauffeur</th><th>Par</th><th>Écarts</th><th>Résultat</th></tr></thead>
              <tbody>
                {releves.map((r) => (
                  <tr key={r.id}>
                    <td data-label="Date"><Link className="rowlink" href={`/controles/${r.id}`}>{frDate(r.date)}</Link></td>
                    <td data-label="Fiche">{r.code ? `${r.code} · ` : ""}{r.titre}</td>
                    <td data-label="Véhicule et chauffeur">{[parId.get(r.tracteurId ?? "")?.immatriculation, parId.get(r.citerneId ?? "")?.immatriculation, r.evalue].filter(Boolean).join(" + ")}</td>
                    <td data-label="Par">{r.auteurNom}</td>
                    <td data-label="Écarts">{r.nbEcarts > 0 ? <span className="badge t-critical">{r.nbEcarts}</span> : <span className="muted">0</span>}</td>
                    <td data-label="Résultat"><Badge value={r.resultat ?? ""} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
