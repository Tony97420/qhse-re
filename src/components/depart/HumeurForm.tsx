"use client";

import { startTransition, useActionState, useState } from "react";
import { ChevronRight } from "lucide-react";
import { enregistrerHumeur } from "@/app/(app)/depart/actions";
import type { Niveau } from "@/lib/depart";
import { VISAGES } from "./Visage";

/**
 * Trois visages à toucher. « Tout va bien » part tout de suite ; les deux autres demandent un mot au responsable.
 * La réponse du jour reste affichée ; un message déjà envoyé ne se reprend pas.
 */
export function HumeurForm({ cle, lecteurs, titreId, choisi }: { cle: string; lecteurs: string; titreId: string; choisi?: Niveau }) {
  const [niveau, setNiveau] = useState<Niveau | null>(choisi ?? null);
  const [commentaire, setCommentaire] = useState("");
  const [state, action, pending] = useActionState(enregistrerHumeur.bind(null, cle), undefined);
  const envoyer = (n: Niveau) => {
    const fd = new FormData();
    fd.set("niveau", n);
    fd.set("commentaire", commentaire);
    startTransition(() => action(fd));
  };
  const detail = niveau !== null && niveau !== "bien" && niveau !== choisi;
  const envoye = !!choisi && choisi !== "bien";
  return (
    <form
      className="humeur"
      onSubmit={(e) => {
        // Envoi manuel : la saisie reste si le serveur refuse.
        e.preventDefault();
        if (niveau) envoyer(niveau);
      }}
    >
      <div className="visages" role="group" aria-labelledby={titreId}>
        {VISAGES.map(({ niveau: n, label, Icone }) => (
          <button
            key={n}
            type="button"
            className={`visage v-${n}`}
            aria-pressed={niveau === n}
            disabled={pending || envoye}
            onClick={() => {
              setNiveau(n);
              if (n === "bien" && choisi !== "bien") envoyer(n);
            }}
          >
            <span><Icone size={56} strokeWidth={1.75} aria-hidden /></span>
            {label}
          </button>
        ))}
      </div>
      {detail && (
        <div className="humeur-mot">
          <div className="field">
            <label htmlFor="h-com">Que se passe-t-il ? *</label>
            <textarea id="h-com" name="commentaire" autoFocus value={commentaire} onChange={(e) => setCommentaire(e.target.value)} rows={3} maxLength={1000} required aria-describedby="h-aide" />
            <span className="hint" id="h-aide">Lu seulement par {lecteurs}. Pas de détail médical.</span>
          </div>
          <button className="btn btn-primary btn-lg" type="submit" disabled={pending || !commentaire.trim()}>
            {pending ? "Envoi…" : "Envoyer"} <ChevronRight size={18} aria-hidden />
          </button>
        </div>
      )}
      {state?.error && <div className="alert error" role="alert">{state.error}</div>}
    </form>
  );
}
