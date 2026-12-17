"use client";

import { useActionState } from "react";
import { ROLES, ROLE_LABELS } from "@/lib/permissions";
import { createUser } from "./actions";

export function NewUserForm() {
  const [state, action, pending] = useActionState(createUser, undefined);
  return (
    <form action={action} key={state?.ok}>
      {state?.error && <div className="alert error" role="alert">{state.error}</div>}
      {state?.ok && <div className="alert success" role="status">{state.ok}</div>}
      <div className="fields">
        <div className="field"><label htmlFor="u-name">Nom et prénom</label><input id="u-name" name="name" required /></div>
        <div className="field"><label htmlFor="u-email">Adresse e-mail</label><input id="u-email" name="email" type="email" required /></div>
        <div className="field">
          <label htmlFor="u-role">Rôle</label>
          <select id="u-role" name="role" defaultValue="salarie">
            {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
          </select>
        </div>
        <div className="field"><label htmlFor="u-pass">Mot de passe provisoire <span className="hint">· 10 caractères minimum</span></label><input id="u-pass" name="password" type="text" minLength={10} required autoComplete="off" /></div>
      </div>
      <div className="formbar"><button className="btn btn-primary" type="submit" disabled={pending}>{pending ? "Création…" : "Créer le compte"}</button></div>
    </form>
  );
}
