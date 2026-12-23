"use client";

import { startTransition, useActionState } from "react";
import { enregistrerLigne } from "@/app/(app)/planning/actions";
import type { Compte } from "@/lib/planning-noms";

type Valeurs = Record<"date" | "activite" | "nom" | "userId" | "creneau" | "horaire" | "vehicule" | "remorque" | "mission" | "client" | "voyages" | "consigne", string>;
type Props = { id: string | null; valeurs: Valeurs; comptes: Compte[]; creneaux: readonly string[]; vehicules: string[]; activites: string[] };

export function LigneForm({ id, valeurs: v, comptes, creneaux, vehicules, activites }: Props) {
  const [state, action, pending] = useActionState(enregistrerLigne.bind(null, id), undefined);
  return (
    <form
      onSubmit={(e) => {
        // Envoi manuel : la saisie reste si le serveur refuse.
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => action(fd));
      }}
    >
      <datalist id="l-vehicules">{vehicules.map((x) => <option key={x} value={x} />)}</datalist>
      <datalist id="l-activites">{activites.map((x) => <option key={x} value={x} />)}</datalist>
      <div className="fields">
        <div className="field"><label htmlFor="p-date">Date <span aria-hidden="true">*</span></label><input id="p-date" name="date" type="date" defaultValue={v.date} required /></div>
        <div className="field"><label htmlFor="p-act">Activité <span aria-hidden="true">*</span></label><input id="p-act" name="activite" list="l-activites" defaultValue={v.activite} maxLength={200} required /></div>
        <div className="field">
          <label htmlFor="p-compte">Compte du salarié <span className="hint">· pour qu’il voie sa tournée</span></label>
          <select id="p-compte" name="userId" defaultValue={v.userId}>
            <option value="">Sans compte</option>
            {comptes.map((c) => <option key={c.userId} value={c.userId}>{c.nom}</option>)}
          </select>
        </div>
        <div className="field"><label htmlFor="p-nom">Nom affiché <span className="hint">· facultatif si un compte est choisi</span></label><input id="p-nom" name="nom" defaultValue={v.nom} maxLength={200} /></div>
        <div className="field"><label htmlFor="p-heure">Heure de départ</label><input id="p-heure" name="horaire" type="time" defaultValue={v.horaire} /></div>
        <div className="field">
          <label htmlFor="p-creneau">Créneau</label>
          <select id="p-creneau" name="creneau" defaultValue={v.creneau}><option value="">Journée</option>{creneaux.map((c) => <option key={c}>{c}</option>)}</select>
        </div>
        <div className="field"><label htmlFor="p-veh">Véhicule</label><input id="p-veh" name="vehicule" list="l-vehicules" defaultValue={v.vehicule} maxLength={200} autoComplete="off" /></div>
        <div className="field"><label htmlFor="p-rem">Remorque ou citerne</label><input id="p-rem" name="remorque" list="l-vehicules" defaultValue={v.remorque} maxLength={200} autoComplete="off" /></div>
        <div className="field"><label htmlFor="p-client">Client</label><input id="p-client" name="client" defaultValue={v.client} maxLength={200} /></div>
        <div className="field"><label htmlFor="p-voy">Voyages ou rotations</label><input id="p-voy" name="voyages" defaultValue={v.voyages} maxLength={200} /></div>
        <div className="field full"><label htmlFor="p-mission">Mission</label><textarea id="p-mission" name="mission" defaultValue={v.mission} maxLength={2000} /></div>
        <div className="field full"><label htmlFor="p-consigne">Consigne ou contact</label><textarea id="p-consigne" name="consigne" defaultValue={v.consigne} maxLength={2000} /></div>
      </div>
      {state?.error && <div className="alert error" role="alert" style={{ margin: "18px 0 0" }}>{state.error}</div>}
      <div className="formbar"><button className="btn btn-primary" type="submit" disabled={pending}>{pending ? "Enregistrement…" : "Enregistrer"}</button></div>
    </form>
  );
}
