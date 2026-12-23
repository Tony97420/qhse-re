"use client";

import { startTransition, useActionState, useState } from "react";
import { ChevronRight } from "lucide-react";
import { enregistrerHumeur } from "@/app/(app)/depart/actions";
import type { Niveau } from "@/lib/depart";
import { VISAGES } from "./Visage";

export function HumeurForm({ cle, lecteurs }: { cle: string; lecteurs: string }) {
  const [niveau, setNiveau] = useState<Niveau | null>(null);
  const [commentaire, setCommentaire] = useState("");
  const [state, action, pending] = useActionState(enregistrerHumeur.bind(null, cle), undefined);
  const detail = niveau !== null && niveau !== "bien";
  return (
    <form
      onSubmit={(e) => {
        // Envoi manuel : la saisie reste si le serveur refuse.
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => action(fd));
      }}
    >
      <fieldset className="visages">
        <legend>Comment vous sentez-vous ?</legend>
        {VISAGES.map(({ niveau: n, label, Icone }) => (
          <label key={n} className={`visage v-${n}`}>
            <input type="radio" name="niveau" value={n} checked={niveau === n} onChange={() => setNiveau(n)} />
            <Icone size={44} strokeWidth={1.75} aria-hidden />
            <span>{label}</span>
          </label>
        ))}
      </fieldset>
      {detail && (
        <div className="field">
          <label htmlFor="h-com">Votre message *</label>
          <textarea id="h-com" name="commentaire" value={commentaire} onChange={(e) => setCommentaire(e.target.value)} rows={3} maxLength={1000} required aria-describedby="h-aide" />
          <span className="hint" id="h-aide">Lu seulement par {lecteurs}. Ne donnez pas de détail médical.</span>
        </div>
      )}
      {state?.error && <div className="alert error" role="alert">{state.error}</div>}
      <button className="btn btn-primary btn-lg" type="submit" disabled={pending || !niveau || (detail && !commentaire.trim())}>
        {pending ? "Enregistrement…" : detail ? "Envoyer et continuer" : "Continuer"} <ChevronRight size={18} aria-hidden />
      </button>
    </form>
  );
}
