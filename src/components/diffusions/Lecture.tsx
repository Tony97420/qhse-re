"use client";

import { useState, useTransition } from "react";
import { CheckCircle2, FileText } from "lucide-react";
import { confirmerLecture } from "@/app/(app)/diffusions/actions";

type Props = {
  id: string;
  fichiers: { id: string; nom: string; taille: string; ouvert: boolean }[];
  /** La personne connectée est destinataire et doit confirmer. */
  aConfirmer: boolean;
  confirmeLe: string;
  destinataire: boolean;
};

/** Liste des fichiers, puis « J’ai lu et compris » une fois tous les fichiers ouverts. */
export function Lecture({ id, fichiers, aConfirmer, confirmeLe, destinataire }: Props) {
  const [ouverts, setOuverts] = useState<ReadonlySet<string>>(new Set(fichiers.filter((f) => f.ouvert).map((f) => f.id)));
  const [erreur, setErreur] = useState("");
  const [pending, start] = useTransition();
  const reste = fichiers.filter((f) => !ouverts.has(f.id)).length;
  return (
    <>
      <ul className="fichiers">
        {fichiers.map((f) => (
          <li key={f.id}>
            <a href={`/api/fichiers/${f.id}?diffusion=${id}`} target="_blank" rel="noreferrer" onClick={() => setOuverts((s) => new Set(s).add(f.id))}>
              <FileText size={22} />
              <span><b>{f.nom}</b><span className="muted">{f.taille}</span></span>
              {destinataire && <span className={`badge ${ouverts.has(f.id) ? "t-ok" : "t-high"}`}>{ouverts.has(f.id) ? "Ouvert" : "À ouvrir"}</span>}
            </a>
          </li>
        ))}
      </ul>
      {confirmeLe && <p className="alert success lu" role="status"><CheckCircle2 size={20} /> Vous avez confirmé la lecture le {confirmeLe}.</p>}
      {aConfirmer && (
        <div className="confirmer noprint">
          <button
            type="button"
            className="btn btn-primary btn-lg"
            disabled={reste > 0 || pending}
            aria-describedby={reste ? "aide-lecture" : undefined}
            onClick={() => start(async () => setErreur((await confirmerLecture(id))?.error ?? ""))}
          >
            {pending ? "Enregistrement…" : "J’ai lu et compris"}
          </button>
          {reste > 0 && <p className="muted" id="aide-lecture">{fichiers.length === 1 ? "Ouvrez le document pour pouvoir confirmer." : `Encore ${reste} document${reste > 1 ? "s" : ""} à ouvrir avant de confirmer.`}</p>}
          {erreur && <p className="field-err" role="alert">{erreur}</p>}
        </div>
      )}
    </>
  );
}
