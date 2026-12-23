"use client";

import { startTransition, useActionState, useId, useState } from "react";
import { deciderDepart } from "@/app/(app)/departs/actions";

type Props = { userId: string; jour: string; cle: string; defauts: number; nom: string };

export function DecisionForm({ userId, jour, cle, defauts, nom }: Props) {
  const [motif, setMotif] = useState("");
  const [state, action, pending] = useActionState(deciderDepart.bind(null, userId, jour, cle, defauts), undefined);
  const id = useId();
  function envoyer(decision: "autorise" | "refuse") {
    const fd = new FormData();
    fd.set("decision", decision);
    fd.set("motif", motif);
    startTransition(() => action(fd));
  }
  return (
    <form className="decision" aria-label={`Décision pour ${nom}`} onSubmit={(e) => e.preventDefault()}>
      <div className="field">
        <label htmlFor={id}>Consigne pour le chauffeur *</label>
        <input id={id} value={motif} onChange={(e) => setMotif(e.target.value)} maxLength={500} autoComplete="off" />
      </div>
      <div className="decision-boutons">
        <button type="button" className="btn btn-danger" disabled={pending || !motif.trim()} onClick={() => envoyer("refuse")}>Ne pas partir</button>
        <button type="button" className="btn" disabled={pending || !motif.trim()} onClick={() => envoyer("autorise")}>Autoriser le départ</button>
      </div>
      {state?.error && <p className="field-err" role="alert">{state.error}</p>}
    </form>
  );
}
