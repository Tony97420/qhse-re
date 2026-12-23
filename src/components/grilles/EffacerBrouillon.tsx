"use client";

import { useEffect } from "react";

/** Le serveur a bien reçu le contrôle : le brouillon gardé sur l’appareil n’est plus utile. */
export function EffacerBrouillon({ cle }: { cle: string }) {
  useEffect(() => {
    try {
      localStorage.removeItem(cle);
    } catch {}
  }, [cle]);
  return null;
}
