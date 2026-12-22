import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { ChevronLeft, ChevronRight, FileSpreadsheet, Plus } from "lucide-react";
import { ConfirmSubmit } from "@/components/grilles/ConfirmSubmit";
import { MesTournees } from "@/components/planning/MesTournees";
import { getCtx } from "@/lib/context";
import { prisma } from "@/lib/db";
import { frVoyages, isoDate } from "@/lib/format";
import { can, ownOnly } from "@/lib/permissions";
import { plusJours } from "@/lib/plan";
import { jourLong, jourPlanning, mesTournees } from "@/lib/planning";
import { parseDate } from "@/lib/records";
import { viderJour } from "./actions";

export const metadata: Metadata = { title: "Planning" };

export default async function PlanningPage({ searchParams }: PageProps<"/planning">) {
  const ctx = await getCtx();

  if (ownOnly(ctx.role, "planning")) {
    const tournees = await mesTournees(ctx, jourPlanning(), jourPlanning(14));
    return (
      <>
        <div className="pagehead">
          <div>
            <h1>Mon planning</h1>
            <p>Vos tournées d’aujourd’hui et des prochains jours.</p>
          </div>
        </div>
        <MesTournees tournees={tournees} />
        {tournees.length === 0 && <div className="empty"><b>Aucune tournée prévue</b>Votre planning s’affiche ici dès que la logistique l’a ajouté.</div>}
      </>
    );
  }

  const sp = await searchParams;
  const demande = typeof sp.jour === "string" ? parseDate(sp.jour) : null;
  const jour = demande && !Number.isNaN(demande.getTime()) ? demande : jourPlanning();
  const iso = isoDate(jour);
  const lignes = await prisma.planningLigne.findMany({ where: { organizationId: ctx.orgId, date: jour }, orderBy: [{ ordre: "asc" }, { createdAt: "asc" }] });
  const groupes = [...new Set(lignes.map((l) => l.activite))];
  const sansPersonne = lignes.filter((l) => !l.nom).length;
  const sansCompte = new Set(lignes.filter((l) => l.nom && !l.userId).map((l) => l.nom)).size;
  const peutModifier = can(ctx.role, "update", "planning");
  const s = (n: number) => (n > 1 ? "s" : "");

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>Planning</h1>
          <p>Chaque salarié voit ses propres tournées sur son téléphone, dès l’accueil.</p>
        </div>
        {peutModifier && (
          <div className="planning-actions">
            <Link className="btn btn-ghost" href={`/planning/nouveau?jour=${iso}`}><Plus size={18} /> Ajouter une ligne</Link>
            <Link className="btn btn-primary" href="/planning/importer"><FileSpreadsheet size={18} /> Importer un Excel</Link>
          </div>
        )}
      </div>
      {sp.ok && <div className="alert success" role="status">{sp.ok === "import" ? "Planning importé. Les salariés reliés à un compte le voient maintenant." : "Ligne enregistrée."}</div>}

      <nav className="jours" aria-label="Choisir le jour">
        <Link className="iconbtn" href={`/planning?jour=${isoDate(plusJours(jour, -1))}`} aria-label="Jour précédent"><ChevronLeft size={22} /></Link>
        <h2>{jourLong(jour)}</h2>
        <Link className="iconbtn" href={`/planning?jour=${isoDate(plusJours(jour, 1))}`} aria-label="Jour suivant"><ChevronRight size={22} /></Link>
        <Form action="/planning" key={iso}>
          <input type="date" name="jour" defaultValue={iso} aria-label="Aller à une date" required />
          <button className="btn btn-ghost" type="submit">Afficher</button>
        </Form>
      </nav>

      {lignes.length === 0 ? (
        <div className="empty"><b>Aucun planning pour ce jour</b>Importez le fichier Excel de la journée, ou ajoutez les lignes une par une.</div>
      ) : (
        <>
          <p className="muted">
            {lignes.length} ligne{s(lignes.length)}
            {sansPersonne > 0 && ` · ${sansPersonne} sans chauffeur`}
            {sansCompte > 0 && ` · ${sansCompte} personne${s(sansCompte)} sans compte, qui ne ${sansCompte > 1 ? "voient" : "voit"} pas ${sansCompte > 1 ? "leur" : "sa"} tournée`}
          </p>
          {groupes.map((g) => (
            <section key={g} className="planning-groupe">
              <h3>{g}</h3>
              <div className="tablewrap">
                <table className="stack planning">
                  <thead><tr><th scope="col">Personne</th><th scope="col">Horaire</th><th scope="col">Véhicule</th><th scope="col">Mission</th><th scope="col">Client</th></tr></thead>
                  <tbody>
                    {lignes.filter((l) => l.activite === g).map((l) => {
                      const nom = l.nom ?? "Sans chauffeur";
                      return (
                        <tr key={l.id}>
                          <td data-label="Personne">
                            <span>
                              {peutModifier ? <Link className="rowlink" href={`/planning/${l.id}`}>{nom}</Link> : <b>{nom}</b>}
                              {l.nom && !l.userId && <span className="muted sous">Sans compte</span>}
                            </span>
                          </td>
                          <td data-label="Horaire">{[l.horaire, l.creneau, frVoyages(l.voyages)].filter(Boolean).join(" · ")}</td>
                          <td data-label="Véhicule">{[l.vehicule, l.remorque].filter(Boolean).join(" + ")}</td>
                          <td data-label="Mission">{(l.mission || l.consigne) && <span className="multi">{[l.mission, l.consigne].filter(Boolean).join("\n")}</span>}</td>
                          <td data-label="Client">{l.client}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
          {can(ctx.role, "delete", "planning") && (
            <form action={viderJour.bind(null, iso)} className="formbar"><ConfirmSubmit label="Supprimer ce planning" confirm={`Supprimer les ${lignes.length} lignes`} /></form>
          )}
        </>
      )}
    </>
  );
}
