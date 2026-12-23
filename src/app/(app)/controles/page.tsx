import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight, Settings2 } from "lucide-react";
import { Badge } from "@/components/Cell";
import { getCtx } from "@/lib/context";
import { prisma } from "@/lib/db";
import { frDate } from "@/lib/format";
import { can, ownOnly, peutRemplir } from "@/lib/permissions";
import { estPetrolier, lireStructure } from "@/lib/releves";

export const metadata: Metadata = { title: "Contrôles et évaluations" };

export default async function ControlesPage({ searchParams }: PageProps<"/controles">) {
  const ctx = await getCtx();
  if (!can(ctx.role, "read", "releves")) notFound();
  const sp = await searchParams;
  const filtre = String(sp.grille ?? "");
  const ecarts = sp.ecarts === "1";

  // Les contrôles pétroliers de l’auditeur ont leur propre page (/petrole).
  const petrole = (await prisma.grille.findMany({ where: { organizationId: ctx.orgId }, select: { id: true, structure: true } })).filter((g) => estPetrolier(lireStructure(g.structure))).map((g) => g.id);
  const [toutes, releves, vehicules] = await Promise.all([
    prisma.grille.findMany({ where: { organizationId: ctx.orgId, actif: true }, orderBy: [{ categorie: "asc" }, { titre: "asc" }], select: { id: true, titre: true, code: true, frequence: true, categorie: true, structure: true } }),
    prisma.releve.findMany({
      where: { organizationId: ctx.orgId, ...(ownOnly(ctx.role, "releves") ? { createdById: ctx.userId } : {}), grilleId: { notIn: petrole, ...(filtre ? { equals: filtre } : {}) }, ...(ecarts ? { nbEcarts: { gt: 0 } } : {}) },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      take: 200,
      select: { id: true, titre: true, code: true, date: true, createdAt: true, tracteurId: true, citerneId: true, evalue: true, auteurNom: true, resultat: true, nbEcarts: true, score: true, scoreMax: true },
    }),
    prisma.vehicule.findMany({ where: { organizationId: ctx.orgId }, select: { id: true, immatriculation: true } }),
  ]);
  const grilles = toutes.filter((g) => !petrole.includes(g.id) && peutRemplir(ctx.role, lireStructure(g.structure)));
  const immat = new Map(vehicules.map((v) => [v.id, v.immatriculation]));
  const heure = (d: Date) => d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Indian/Reunion" });

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>Contrôles et évaluations</h1>
          <p>Choisissez une grille, remplissez-la point par point sur le téléphone, signez. Chaque écart part dans le plan d’actions.</p>
        </div>
        {can(ctx.role, "read", "grilles") && (
          <Link className="btn btn-ghost" href="/grilles"><Settings2 size={18} /> Gérer les grilles</Link>
        )}
      </div>

      {sp.ok && <div className="alert success" role="status">Contrôle enregistré.</div>}

      <section aria-labelledby="t-faire" style={{ marginBottom: 32 }}>
        <h2 id="t-faire">Faire un contrôle</h2>
        <p className="muted" style={{ margin: "-4px 0 12px" }}>Sans réseau, <Link href="/hors-connexion" prefetch={false}>ouvrez vos fiches gardées sur cet appareil</Link>.</p>
        {grilles.length === 0 ? (
          <div className="empty"><b>Aucune grille active</b>Un administrateur doit d’abord créer ou activer une grille.</div>
        ) : (
          <div className="tiles">
            {grilles.map((g) => (
              <Link key={g.id} className="tile" href={`/controles/nouveau?grille=${g.id}`}>
                <span className="k">{g.frequence} · {g.categorie}</span>
                <b>{g.titre}</b>
                {g.code && <span className="muted">{g.code}</span>}
                <ChevronRight className="go" size={20} />
              </Link>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="t-hist">
        <h2 id="t-hist">{ownOnly(ctx.role, "releves") ? "Mes contrôles" : "Historique"}</h2>
        <form className="toolbar" role="search">
          <select name="grille" defaultValue={filtre} aria-label="Grille">
            <option value="">Toutes les grilles</option>
            {grilles.map((g) => <option key={g.id} value={g.id}>{g.titre}</option>)}
          </select>
          <label className="check" style={{ margin: 0 }}><input type="checkbox" name="ecarts" value="1" defaultChecked={ecarts} /> Avec écarts seulement</label>
          <button className="btn btn-ghost" type="submit">Filtrer</button>
        </form>
        {releves.length === 0 ? (
          <div className="empty"><b>Aucun contrôle enregistré</b>Les contrôles remplis apparaîtront ici.</div>
        ) : (
          <div className="tablewrap">
            <table className="stack">
              <thead><tr><th>Date</th><th>Grille</th><th>Objet</th><th>Par</th><th>Écarts</th><th>Résultat</th></tr></thead>
              <tbody>
                {releves.map((r) => (
                  <tr key={r.id}>
                    <td data-label="Date"><Link className="rowlink" href={`/controles/${r.id}`}>{frDate(r.date)} · {heure(r.createdAt)}</Link></td>
                    <td data-label="Grille" className="clip">{r.code ? `${r.code} · ` : ""}{r.titre}</td>
                    <td data-label="Objet">{[immat.get(r.tracteurId ?? ""), immat.get(r.citerneId ?? ""), r.evalue].filter(Boolean).join(" + ")}</td>
                    <td data-label="Par">{r.auteurNom}</td>
                    <td data-label="Écarts">{r.nbEcarts > 0 ? <span className="badge t-critical">{r.nbEcarts}</span> : <span className="muted">0</span>}</td>
                    <td data-label="Résultat"><Badge value={r.resultat ?? ""} />{r.scoreMax ? <span className="muted"> {Math.round(((r.score ?? 0) / r.scoreMax) * 100)} %</span> : null}</td>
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
