"use client";

import { useActionState } from "react";
import Link from "next/link";
import { setup } from "./actions";

export function SetupForm() {
  const [state, action, pending] = useActionState(setup, undefined);
  if (state?.done)
    return (
      <form>
        <h1>C’est prêt</h1>
        <p className="muted">Votre entreprise et votre compte administrateur sont créés.</p>
        <Link className="btn btn-primary" href="/connexion">Se connecter</Link>
      </form>
    );
  return (
    <form action={action}>
      <div>
        <h1>Installation</h1>
        <p className="muted" style={{ margin: "6px 0 0" }}>Créez votre entreprise et le compte administrateur.</p>
      </div>
      {state?.error && <div className="alert error" role="alert">{state.error}</div>}
      <div className="field"><label htmlFor="company">Nom de l’entreprise</label><input id="company" name="company" required /></div>
      <div className="field"><label htmlFor="name">Votre nom</label><input id="name" name="name" autoComplete="name" required /></div>
      <div className="field"><label htmlFor="email">Adresse e-mail</label><input id="email" name="email" type="email" autoComplete="email" required /></div>
      <div className="field">
        <label htmlFor="password">Mot de passe <span className="hint">10 caractères minimum</span></label>
        <input id="password" name="password" type="password" autoComplete="new-password" minLength={10} required />
      </div>
      <button className="btn btn-primary" type="submit" disabled={pending}>{pending ? "Création…" : "Créer l’espace"}</button>
    </form>
  );
}
