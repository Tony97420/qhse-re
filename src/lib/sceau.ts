import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { Cible, Structure } from "./grilles";
import type { GrilleScellee } from "./hors-connexion/types";

function signer(orgId: string, g: Omit<GrilleScellee, "sceau">) {
  const texte = JSON.stringify(["grille", orgId, g.id, g.version, g.titre, g.code, g.categorie, g.cible, g.structure]);
  return createHmac("sha256", process.env.BETTER_AUTH_SECRET!).update(texte).digest("base64url");
}

/** Grille remise à l’appareil, signée : elle peut revenir plus tard, remplie, même si le modèle a changé. */
export function sceller(orgId: string, g: { id: string; version: number; titre: string; code: string | null; categorie: string; cible: string; structure: Structure }): GrilleScellee {
  const x = { id: g.id, version: g.version, titre: g.titre, code: g.code, categorie: g.categorie, cible: g.cible as Cible, structure: g.structure };
  return { ...x, sceau: signer(orgId, x) };
}

/** Vrai si cette grille a bien été remise telle quelle par le serveur à cette entreprise. */
export function sceauValide(orgId: string, g: GrilleScellee) {
  const attendu = Buffer.from(signer(orgId, g));
  const recu = Buffer.from(String(g.sceau));
  return attendu.length === recu.length && timingSafeEqual(attendu, recu);
}
