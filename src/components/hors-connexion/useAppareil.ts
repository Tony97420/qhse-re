"use client";

import { useCallback, useEffect, useState } from "react";
import { ecouter, lireBrouillons, lireEnvois } from "@/lib/hors-connexion/base";
import { cleUtilisateur, type Brouillon, type Envoi, type Utilisateur } from "@/lib/hors-connexion/types";

export type Contenu = { envois: Envoi[]; brouillons: Brouillon[]; /** Fiches d’autres comptes, sur un appareil partagé : seuls le nom et le nombre sont montrés. */ autres: { nom: string; n: number }[] };

/** Fiches gardées sur l’appareil, tenues à jour. `null` tant qu’elles ne sont pas lues ou si le stockage est indisponible. */
export function useAppareil(u: Utilisateur | null | undefined): Contenu | null {
  const [contenu, setContenu] = useState<Contenu | null>(null);
  const cle = u ? cleUtilisateur(u) : null;
  const relire = useCallback(async () => {
    try {
      const [envois, brouillons] = await Promise.all([lireEnvois(), lireBrouillons()]);
      const compte = new Map<string, number>();
      for (const e of envois) if (e.proprietaire !== cle) compte.set(e.nom, (compte.get(e.nom) ?? 0) + 1);
      setContenu({
        envois: envois.filter((e) => e.proprietaire === cle),
        brouillons: brouillons.filter((b) => b.proprietaire === cle).sort((a, b) => b.majLe - a.majLe),
        autres: [...compte].map(([nom, n]) => ({ nom, n })),
      });
    } catch {}
  }, [cle]);
  useEffect(() => {
    void relire(); // eslint-disable-line react-hooks/set-state-in-effect -- lecture asynchrone du stockage
    return ecouter(() => void relire());
  }, [relire]);
  return contenu;
}

const ZONE = "Indian/Reunion";
export const heureDe = (t: number) => new Date(t).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: ZONE });
export const jourDe = (t: number) => new Date(t).toLocaleDateString("sv-SE", { timeZone: ZONE });
export const momentDe = (t: number) => (jourDe(t) === jourDe(Date.now()) ? `à ${heureDe(t)}` : `le ${new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: ZONE })} à ${heureDe(t)}`);
export const pluriel = (n: number, un: string, plusieurs = `${un}s`) => `${n} ${n > 1 ? plusieurs : un}`;
