"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { deconnexionFaite } from "@/lib/hors-connexion/base";
import { AuthArt } from "@/components/AuthArt";

export default function Page() {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    const code = String(new FormData(e.currentTarget).get("code")).replace(/\s/g, "");
    const { error } = await authClient.twoFactor.verifyTotp({ code, trustDevice: true });
    if (error) {
      setPending(false);
      setError("Code incorrect ou expiré.");
      return;
    }
    // Une déconnexion demandée plus tôt sans réseau ne doit pas fermer cette nouvelle session.
    await deconnexionFaite().catch(() => {});
    window.location.href = "/";
  }

  return (
    <div className="auth">
      <AuthArt />
      <main className="auth-form">
        <form onSubmit={onSubmit}>
          <div>
            <h1>Double authentification</h1>
            <p className="muted" style={{ margin: "6px 0 0" }}>Saisissez le code à 6 chiffres de votre application d’authentification.</p>
          </div>
          {error && <div className="alert error" role="alert">{error}</div>}
          <div className="field">
            <label htmlFor="code">Code</label>
            <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" required />
          </div>
          <button className="btn btn-primary" type="submit" disabled={pending}>{pending ? "Vérification…" : "Valider"}</button>
        </form>
      </main>
    </div>
  );
}
