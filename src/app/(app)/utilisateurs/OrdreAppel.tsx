"use client";

import { startTransition, useActionState } from "react";
import { reglerResponsables } from "./actions";

type Personne = { userId: string; nom: string; pret: boolean };

export function OrdreAppel({ personnes }: { personnes: Personne[] }) {
  const [state, action, pending] = useActionState(reglerResponsables, undefined);
  return (
    <form
      onSubmit={(e) => {
        // Envoi manuel : la saisie reste si le serveur refuse.
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => action(fd));
      }}
    >
      <ol className="ordre-appel">
        {personnes.map((p, i) => (
          <li key={p.userId}>
            <div className="field"><label htmlFor={`o-${p.userId}`}>Ordre</label><input id={`o-${p.userId}`} name={`ordre_${p.userId}`} type="number" min={1} max={99} defaultValue={i + 1} aria-label={`Ordre de ${p.nom}`} /></div>
            <div><b>{p.nom}</b>{p.pret ? <span className="badge t-ok">Téléphone inscrit</span> : <span className="badge t-critical">Aucun téléphone inscrit</span>}</div>
          </li>
        ))}
      </ol>
      {state?.error && <div className="alert error" role="alert">{state.error}</div>}
      {state?.ok && <div className="alert success" role="status">{state.ok}</div>}
      <button className="btn btn-primary" type="submit" disabled={pending}>{pending ? "Enregistrement…" : "Enregistrer l’ordre"}</button>
    </form>
  );
}
