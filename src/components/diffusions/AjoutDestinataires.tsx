"use client";

import { useActionState } from "react";
import { ajouterDestinataires } from "@/app/(app)/diffusions/actions";
import type { Candidat } from "@/lib/diffusions";
import { Destinataires } from "./Destinataires";

export function AjoutDestinataires({ id, candidats }: { id: string; candidats: Candidat[] }) {
  const [state, action, pending] = useActionState(ajouterDestinataires.bind(null, id), undefined);
  return (
    <details className="more noprint">
      <summary>Ajouter des destinataires</summary>
      <form action={action}>
        <Destinataires candidats={candidats} />
        {state?.error && <div className="alert error" role="alert">{state.error}</div>}
        <button className="btn" type="submit" disabled={pending} style={{ marginTop: 14 }}>{pending ? "Envoi en cours…" : "Envoyer à ces personnes"}</button>
      </form>
    </details>
  );
}
