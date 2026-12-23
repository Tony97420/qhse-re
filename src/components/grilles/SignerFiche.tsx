"use client";

import { useActionState, useState } from "react";
import type { SubmitState } from "@/app/(app)/controles/actions";
import { SignaturePad } from "./SignaturePad";

/** Signature posée après le contrôle, au nom du compte connecté. */
export function SignerFiche({ libelle, action }: { libelle: string; action: (prev: SubmitState, fd: FormData) => Promise<SubmitState> }) {
  const [ouvert, setOuvert] = useState(false);
  const [image, setImage] = useState<string | null>(null);
  const [state, envoyer, pending] = useActionState(action, undefined);
  return (
    <section className="run-section noprint">
      <h2>{libelle}</h2>
      {!ouvert ? (
        <button type="button" className="btn btn-ghost" onClick={() => setOuvert(true)}>Signer</button>
      ) : (
        <form action={envoyer} style={{ display: "grid", gap: 12, maxWidth: 520 }}>
          <input type="hidden" name="signature" value={image ?? ""} />
          <SignaturePad value={null} onChange={setImage} label={libelle} />
          <p className="muted" style={{ margin: 0, fontSize: "0.875rem" }}>Votre nom et l’heure seront imprimés sur la fiche. Une signature ne peut pas être remplacée.</p>
          {state?.error && <div className="alert error" role="alert">{state.error}</div>}
          <button type="submit" className="btn btn-primary" style={{ justifySelf: "start" }} disabled={!image || pending}>{pending ? "Envoi…" : "Enregistrer la signature"}</button>
        </form>
      )}
    </section>
  );
}
