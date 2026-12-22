"use client";

import { useState, useTransition } from "react";
import { Check, FileSpreadsheet } from "lucide-react";
import { importerPlanning } from "@/app/(app)/planning/actions";
import { frVoyages } from "@/lib/format";
import { lireFichier, type PlanningLu } from "@/lib/planning-excel";
import { associer, type Compte } from "@/lib/planning-noms";

type Props = { comptes: Compte[]; annuaire: string[]; habitudes: Record<string, string> };

export function ImportPlanning({ comptes, annuaire, habitudes }: Props) {
  const [lu, setLu] = useState<(PlanningLu & { fichier: string }) | null>(null);
  const [date, setDate] = useState("");
  const [exclus, setExclus] = useState<ReadonlySet<string>>(new Set());
  const [choix, setChoix] = useState<Record<string, string>>({});
  const [erreur, setErreur] = useState("");
  const [lecture, setLecture] = useState(false);
  const [envoi, demarrer] = useTransition();

  async function choisir(f: File | undefined) {
    if (!f) return;
    setErreur("");
    setLu(null);
    setLecture(true);
    try {
      const r = await lireFichier(f);
      if (r.lignes.length === 0) setErreur("Aucune tournée n’a été trouvée dans ce fichier.");
      else {
        setLu({ ...r, fichier: f.name });
        setDate(r.date);
        setExclus(new Set());
        setChoix({});
      }
    } catch {
      setErreur("Ce fichier ne s’ouvre pas. Enregistrez-le au format .xlsx puis réessayez.");
    }
    setLecture(false);
  }

  const lignes = lu?.lignes.filter((l) => !exclus.has(l.section)) ?? [];
  const noms = [...new Set(lignes.map((l) => l.nom).filter(Boolean))].map((nom) => {
    const auto = associer(nom, comptes, annuaire, habitudes);
    return { nom, etat: auto.etat, userId: choix[nom] ?? auto.userId };
  });
  const compteDe = new Map(noms.map((n) => [n.nom, n.userId]));
  // L’ordre suit le résultat automatique : une ligne ne saute pas quand on choisit un compte.
  const rang = { plusieurs: 0, trouve: 1, aucun: 2 };
  const tries = [...noms].sort((a, b) => rang[a.etat] - rang[b.etat] || a.nom.localeCompare(b.nom, "fr"));
  const relies = noms.filter((n) => n.userId).length;

  function enregistrer() {
    setErreur("");
    demarrer(async () => {
      const r = await importerPlanning({ date, lignes: lignes.map((l) => ({ ...l, userId: compteDe.get(l.nom) ?? "" })) });
      if (r?.error) setErreur(r.error);
    });
  }

  return (
    <>
      <label className="photobtn">
        <FileSpreadsheet size={18} /> {lecture ? "Lecture en cours…" : lu ? "Choisir un autre fichier" : "Choisir le fichier Excel"}
        <input type="file" accept=".xlsx,.xlsm" className="visually-hidden" disabled={lecture || envoi} onChange={(e) => { void choisir(e.target.files?.[0]); e.target.value = ""; }} />
      </label>
      {!lu && erreur && <div className="alert error" role="alert" style={{ marginTop: 18 }}>{erreur}</div>}
      {lu && (
        <>
          <p className="muted planning-lu" role="status">{lu.fichier} : {lu.lignes.length} lignes lues{lu.ignores.length > 0 && `. Onglets sans tournée ou non repris : ${lu.ignores.join(", ")}`}.</p>
          <div className="field planning-date">
            <label htmlFor="p-date">Date du planning <span aria-hidden="true">*</span></label>
            <input id="p-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </div>
          {lu.sections.length > 1 && (
            <fieldset className="planning-sections">
              <legend>Onglets à importer</legend>
              <div className="checks">
                {lu.sections.map((s) => (
                  <label key={s} className="checkopt">
                    <input type="checkbox" checked={!exclus.has(s)} onChange={(e) => { const x = new Set(exclus); if (e.target.checked) x.delete(s); else x.add(s); setExclus(x); }} />
                    {s} ({lu.lignes.filter((l) => l.section === s).length})
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <section className="planning-groupe">
            <h2>Personnes : {relies} sur {noms.length} reliée{relies > 1 ? "s" : ""} à un compte</h2>
            <p className="muted">Chacun ne voit que ses tournées. Vérifiez les comptes proposés ; vos choix sont retenus pour les prochains imports.</p>
            <ul className="planning-noms">
              {tries.map((n) => (
                <li key={n.nom}>
                  <label htmlFor={`c-${n.nom}`}><b>{n.nom}</b>{n.etat === "plusieurs" && !n.userId && <span className="retard">Plusieurs personnes possibles</span>}</label>
                  <select id={`c-${n.nom}`} value={n.userId} onChange={(e) => setChoix({ ...choix, [n.nom]: e.target.value })}>
                    <option value="">Sans compte</option>
                    {comptes.map((c) => <option key={c.userId} value={c.userId}>{c.nom}</option>)}
                  </select>
                </li>
              ))}
            </ul>
          </section>
          <section className="planning-groupe">
            <h2>Aperçu</h2>
            <div className="tablewrap">
              <table className="stack planning">
                <thead><tr><th scope="col">Activité</th><th scope="col">Personne</th><th scope="col">Horaire</th><th scope="col">Véhicule</th><th scope="col">Mission</th><th scope="col">Client</th></tr></thead>
                <tbody>
                  {lignes.map((l, i) => (
                    <tr key={i}>
                      <td data-label="Activité">{l.activite}</td>
                      <td data-label="Personne"><b>{l.nom || "Sans chauffeur"}</b></td>
                      <td data-label="Horaire">{[l.horaire, l.creneau, frVoyages(l.voyages)].filter(Boolean).join(" · ")}</td>
                      <td data-label="Véhicule">{[l.vehicule, l.remorque].filter(Boolean).join(" + ")}</td>
                      <td data-label="Mission">{(l.mission || l.consigne) && <span className="multi">{[l.mission, l.consigne].filter(Boolean).join("\n")}</span>}</td>
                      <td data-label="Client">{l.client}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <div className="savebar">
            {erreur && <div className="alert error" role="alert" style={{ margin: 0, width: "100%" }}>{erreur}</div>}
            <button className="btn btn-primary" type="button" disabled={envoi || !date || lignes.length === 0} onClick={enregistrer}><Check size={18} /> {envoi ? "Enregistrement…" : `Enregistrer ${lignes.length} ligne${lignes.length > 1 ? "s" : ""}`}</button>
            <span className="muted">Remplace les mêmes onglets s’ils existent déjà à cette date.</span>
          </div>
        </>
      )}
    </>
  );
}
