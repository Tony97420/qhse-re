"use client";

import { useEffect, useState } from "react";
import { CloudUpload, OctagonX } from "lucide-react";
import { Appeler } from "./Appeler";
import { ecouter } from "@/lib/hors-connexion/base";
import type { Envoi, Utilisateur } from "@/lib/hors-connexion/types";

/** Fin d’un contrôle qui n’a pas pu partir : où il est, ce qui n’est pas encore signalé, et quoi faire. */
export function Garde({ envoi, garde, session, utilisateur, onRetry }: { envoi: Envoi; /** Faux si l’appareil a refusé de l’enregistrer : il n’est que dans cette page. */ garde: boolean; session: boolean; utilisateur: Utilisateur; onRetry: () => void }) {
  const [recu, setRecu] = useState<string | null>(null);
  useEffect(() => ecouter((m) => { if (m.type === "envoye" && m.id === envoi.id) setRecu(m.releveId); }), [envoi.id]);
  const depart = envoi.brouillon.depart;
  const suite = depart ? { href: `/depart?${new URLSearchParams({ d: depart.cle })}`, label: "Continuer avant le départ" } : { href: "/hors-connexion", label: "Faire un autre contrôle" };
  if (recu)
    return (
      <div className="run">
        <h1>Contrôle envoyé</h1>
        <p className="alert success" role="status">Le réseau est revenu et votre contrôle est bien enregistré.</p>
        <div className="run-bar"><a className="btn btn-ghost" href={`/controles/${recu}`}>Voir le contrôle</a><a className="btn btn-primary btn-lg" href={suite.href}>{suite.label}</a></div>
      </div>
    );
  return (
    <div className="run">
      <h1>{garde ? "Contrôle gardé sur cet appareil" : "Contrôle pas encore envoyé"}</h1>
      <div className="alert info garde" role="status">
        <CloudUpload size={22} aria-hidden />
        <p>
          {!garde ? "L’appareil n’a pas pu l’enregistrer. Ne fermez pas cette page et réessayez dès que le réseau revient."
            : session ? "Votre connexion a expiré. Reconnectez-vous sur cet appareil : le contrôle partira tout seul."
            : "Il n’est pas encore envoyé. Il partira tout seul au retour du réseau, avec ses photos et ses signatures."}
        </p>
      </div>
      {envoi.alerte && (
        <div className="stopalert" role="alert">
          <h2><OctagonX size={20} aria-hidden /> Vos responsables ne sont pas prévenus</h2>
          <p>Point non conforme : {envoi.ecarts.join(" ; ")}. Téléphonez{depart ? " et attendez une décision avant de partir" : " à votre responsable"}.</p>
          <Appeler utilisateur={utilisateur} />
        </div>
      )}
      <div className="run-bar">
        {session ? <a className="btn btn-ghost" href="/connexion">Se connecter</a> : <button type="button" className="btn btn-ghost" onClick={onRetry}>Réessayer l’envoi</button>}
        {garde && <a className="btn btn-primary btn-lg" href={suite.href}>{suite.label}</a>}
      </div>
    </div>
  );
}
