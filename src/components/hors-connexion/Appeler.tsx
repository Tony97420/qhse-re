"use client";

import { useEffect, useState } from "react";
import { Phone } from "lucide-react";
import { lirePaquet } from "@/lib/hors-connexion/base";
import type { Responsable, Utilisateur } from "@/lib/hors-connexion/types";

/** Responsables à appeler quand l’alerte ne peut pas partir. */
export function Appeler({ utilisateur }: { utilisateur: Utilisateur }) {
  const [liste, setListe] = useState<Responsable[]>([]);
  useEffect(() => {
    lirePaquet(utilisateur).then((p) => setListe(p?.responsables ?? []), () => {});
  }, [utilisateur]);
  const avec = liste.filter((r) => r.telephone);
  const sans = liste.filter((r) => !r.telephone).map((r) => r.nom);
  return (
    <>
      {avec.length > 0 && (
        <div className="appeler">
          {avec.map((r) => <a key={r.nom} className="btn btn-primary btn-lg" href={`tel:${r.telephone!.replace(/[^\d+]/g, "")}`}><Phone size={18} aria-hidden /> Appeler {r.nom}</a>)}
        </div>
      )}
      {sans.length > 0 && <p>{avec.length ? "Ou appelez" : "Appelez"} {sans.join(" ou ")}.</p>}
    </>
  );
}
