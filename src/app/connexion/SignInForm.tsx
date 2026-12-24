"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { deconnexionFaite } from "@/lib/hors-connexion/base";

export function SignInForm({ noOrg }: { noOrg?: boolean }) {
  const [error, setError] = useState<string | null>(noOrg ? "Votre compte n’est rattaché à aucune entreprise. Contactez votre administrateur." : null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setPending(true);
    setError(null);
    const { error } = await authClient.signIn.email({
      email: String(fd.get("email")),
      password: String(fd.get("password")),
    });
    if (error) {
      setPending(false);
      setError("Adresse e-mail ou mot de passe incorrect.");
      return;
    }
    // Une déconnexion demandée plus tôt sans réseau ne doit pas fermer cette nouvelle session.
    await deconnexionFaite().catch(() => {});
    window.location.href = "/";
  }

  return (
    <form onSubmit={onSubmit}>
      <div>
        <h1>Connexion</h1>
        <p className="muted" style={{ margin: "6px 0 0" }}>Accédez à l’espace QHSE de votre entreprise.</p>
      </div>
      {error && <div className="alert error" role="alert">{error}</div>}
      <div className="field">
        <label htmlFor="email">Adresse e-mail</label>
        <input id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <div className="field">
        <label htmlFor="password">Mot de passe</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required />
      </div>
      <button className="btn btn-primary" type="submit" disabled={pending}>
        {pending ? "Connexion…" : "Se connecter"}
      </button>
    </form>
  );
}
