import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Badge } from "@/components/Cell";
import { ALire } from "@/components/diffusions/ALire";
import { getCtx } from "@/lib/context";
import { prisma } from "@/lib/db";
import { RETIREE, dateHeure, enRetard, listeALire, listeLus } from "@/lib/diffusions";
import { frDate } from "@/lib/format";
import { accesTerrain, can } from "@/lib/permissions";

export const metadata: Metadata = { title: "Diffusion de documents" };

export default async function DiffusionsPage({ searchParams }: PageProps<"/diffusions">) {
  const ctx = await getCtx();
  const aLire = await listeALire(ctx);

  if (accesTerrain(ctx.role)) {
    const lus = await listeLus(ctx);
    return (
      <>
        <div className="pagehead">
          <div>
            <h1>Documents à lire</h1>
            <p>Les documents que votre entreprise vous a envoyés. Ouvrez-les, puis confirmez votre lecture.</p>
          </div>
        </div>
        <ALire items={aLire} />
        {aLire.length === 0 && <div className="empty" style={{ marginBottom: 32 }}><b>Vous êtes à jour</b>Aucun document n’attend votre lecture.</div>}
        {lus.length > 0 && (
          <section>
            <h2>Déjà lus</h2>
            <ul className="feed">
              {lus.map((x) => (
                <li key={x.id}>
                  <span>
                    <Link href={`/diffusions/${x.id}`}>{x.titre}</Link>
                    <span className="muted" style={{ display: "block", fontSize: "0.875rem" }}>{x.categorie} · lu le {dateHeure(x.confirmeLe)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </>
    );
  }

  const q = String((await searchParams).q ?? "").trim();
  const envois = await prisma.diffusion.findMany({
    where: { organizationId: ctx.orgId, ...(q ? { OR: [{ titre: { contains: q, mode: "insensitive" } }, { categorie: { contains: q, mode: "insensitive" } }, { destinataires: { some: { nom: { contains: q, mode: "insensitive" } } } }] } : {}) },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: { id: true, titre: true, categorie: true, createdAt: true, dateLimite: true, statut: true, destinataires: { select: { confirmeLe: true } } },
  });
  return (
    <>
      <div className="pagehead">
        <div>
          <h1>Diffusion de documents</h1>
          <p>Envoyez un protocole, une consigne ou un plan aux salariés concernés, et suivez qui l’a lu.</p>
        </div>
        {can(ctx.role, "create", "diffusions") && <Link className="btn btn-primary" href="/diffusions/nouveau"><Plus size={18} /> Envoyer un document</Link>}
      </div>
      <ALire items={aLire} />
      {envois.length === 0 && !q ? (
        <div className="empty"><b>Aucun document envoyé pour le moment</b>Les salariés voient les documents reçus dès leur page d’accueil.</div>
      ) : (
        <>
          <form className="toolbar" role="search">
            <input type="search" name="q" defaultValue={q} placeholder="Titre, catégorie ou destinataire" aria-label="Rechercher" />
            <button className="btn btn-ghost" type="submit">Rechercher</button>
          </form>
          {envois.length === 0 ? <div className="empty"><b>Aucun résultat</b>Modifiez la recherche.</div> : (
            <div className="tablewrap">
              <table className="stack">
                <thead><tr><th scope="col">Document</th><th scope="col">Catégorie</th><th scope="col">Envoyé le</th><th scope="col">À lire avant le</th><th scope="col">Lecture</th></tr></thead>
                <tbody>
                  {envois.map((e) => {
                    const lus = e.destinataires.filter((x) => x.confirmeLe).length;
                    const total = e.destinataires.length;
                    return (
                      <tr key={e.id}>
                        <td data-label="Document"><Link className="rowlink" href={`/diffusions/${e.id}`}>{e.titre}</Link></td>
                        <td data-label="Catégorie">{e.categorie}</td>
                        <td data-label="Envoyé le">{dateHeure(e.createdAt)}</td>
                        <td data-label="À lire avant le">{frDate(e.dateLimite)}</td>
                        <td data-label="Lecture">
                          {e.statut === RETIREE ? <Badge value="Retiré" /> : lus < total && enRetard(e) ? <span className="badge t-critical">{lus} sur {total}, en retard</span> : <span className={`badge ${lus === total ? "t-ok" : "t-high"}`}>{lus} sur {total}</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </>
  );
}
