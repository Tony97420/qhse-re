import Link from "next/link";
import { Check, ChevronRight, OctagonX } from "lucide-react";
import type { PriseDePoste } from "@/lib/depart";

/** Contrôles du départ : le prochain en jaune, ceux qui sont faits en vert. */
export function ListeControles({ p }: { p: PriseDePoste }) {
  const suivant = p.controles.find((c) => !c.fait);
  return (
    <ul className="depart-controles">
      {p.controles.map((c) => {
        const params = new URLSearchParams({ grille: c.grilleId, depart: p.cle });
        if (p.tracteurId) params.set("tracteur", p.tracteurId);
        if (p.citerneId) params.set("citerne", p.citerneId);
        return (
          <li key={c.grilleId}>
            {c.fait ? (
              <div className="fait"><span>{c.titre}<small>Fait{c.fait.par && ` par ${c.fait.par}`}</small></span><Check size={24} strokeWidth={3} aria-hidden /></div>
            ) : (
              <Link className={c === suivant ? "suivant" : undefined} href={`/controles/nouveau?${params}`}><span>{c.titre}</span><ChevronRight size={24} aria-hidden /></Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Seulement ce qui change ce que le chauffeur doit faire : attendre, ne pas partir, ou partir avec une consigne. */
export function Situation({ p, suiviPar }: { p: PriseDePoste; suiviPar: string | null }) {
  if (p.etat === "refuse")
    return (
      <div className="stopalert" role="alert">
        <h2><OctagonX size={20} aria-hidden /> Ne partez pas</h2>
        <p>{p.decision!.par} : {p.decision!.motif}</p>
      </div>
    );
  if (p.etat === "defaut")
    return (
      <div className="stopalert" role="alert">
        <h2><OctagonX size={20} aria-hidden /> Attendez une décision avant de partir</h2>
        <p>{p.defauts.map((d) => d.point).join(" ; ")}. {suiviPar ? `${suiviPar} s’en occupe.` : "Sans réponse, appelez votre responsable."}</p>
      </div>
    );
  if (p.etat === "autorise") return <p className="alert info" role="status"><b>Départ autorisé par {p.decision!.par}.</b> {p.decision!.motif}</p>;
  return null;
}
