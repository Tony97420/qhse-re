"use client";

import { useRef, useState } from "react";
import { LogOut } from "lucide-react";
import { desinscrireAppareil } from "@/components/depart/NotificationsDepart";
import { authClient } from "@/lib/auth-client";
import { oublierCourant } from "@/lib/hors-connexion/base";
import type { Utilisateur } from "@/lib/hors-connexion/types";
import { pluriel, useAppareil } from "./useAppareil";

/** Déconnexion. Prévient s’il reste des fiches sur l’appareil, et efface les listes préparées pour ce compte. */
export function Deconnexion({ utilisateur, className = "navlink" }: { utilisateur: Utilisateur; className?: string }) {
  const contenu = useAppareil(utilisateur);
  const dialogue = useRef<HTMLDialogElement>(null);
  const [encours, setEncours] = useState(false);
  const attente = contenu?.envois.length ?? 0;
  const commencees = contenu?.brouillons.length ?? 0;

  async function sortir() {
    setEncours(true);
    // Un téléphone partagé ne doit plus recevoir les alertes de la personne qui se déconnecte.
    await desinscrireAppareil().catch(() => {});
    const echec = await authClient.signOut().then((r) => !!r.error && !r.error.status, () => true);
    await oublierCourant(echec).catch(() => {});
    window.location.href = echec ? "/hors-connexion" : "/connexion";
  }
  return (
    <>
      <button type="button" className={className} disabled={encours} onClick={() => (attente || commencees ? dialogue.current?.showModal() : void sortir())}>
        <LogOut size={18} strokeWidth={1.75} aria-hidden /> Se déconnecter
      </button>
      <dialog ref={dialogue} className="dialogue" aria-labelledby="t-sortir">
        <h2 id="t-sortir">Des fiches sont encore sur cet appareil</h2>
        {attente > 0 && <p><b>{pluriel(attente, "contrôle n’est pas envoyé", "contrôles ne sont pas envoyés")}.</b> {attente > 1 ? "Ils partiront" : "Il partira"} seulement quand vous vous reconnecterez ici.</p>}
        {commencees > 0 && <p>{pluriel(commencees, "fiche commencée reste gardée", "fiches commencées restent gardées")} pour vous.</p>}
        <p className="muted">Les autres comptes ne peuvent pas les ouvrir.</p>
        <div className="dialogue-actions">
          <button type="button" className="btn btn-ghost" disabled={encours} onClick={() => void sortir()}>Se déconnecter quand même</button>
          <button type="button" className="btn btn-primary" autoFocus onClick={() => dialogue.current?.close()}>Rester connecté</button>
        </div>
      </dialog>
    </>
  );
}
