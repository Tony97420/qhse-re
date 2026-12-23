// Ce qui circule entre le serveur, la page et le service worker pour les contrôles hors connexion.
import type { Cible, Reponses, Structure } from "../grilles";

/** Personne qui utilise l’appareil. Tout ce qui est gardé sur l’appareil lui est rattaché. */
export type Utilisateur = { id: string; orgId: string; nom: string };
export const cleUtilisateur = (u: Pick<Utilisateur, "id" | "orgId">) => `${u.orgId}|${u.id}`;

/** Grille signée par le serveur : il accepte ainsi un contrôle rempli sur une version remplacée entre-temps. */
export type GrilleScellee = {
  id: string;
  version: number;
  titre: string;
  code: string | null;
  categorie: string;
  cible: Cible;
  structure: Structure;
  sceau: string;
};

export type VehiculeChoix = { id: string; immatriculation: string; type: string; flexibles: string | null; attelage: string | null };
export type SiteChoix = { id: string; nom: string; type: string | null };
export type Responsable = { nom: string; telephone: string | null };

export type DepartPaquet = {
  cle: string;
  jour: string;
  quand: string;
  /** Un contrôle fait plus tôt ne compte pas pour ce départ. */
  ouvreLe: number;
  vehicules: string;
  tracteurId: string | null;
  citerneId: string | null;
  controles: { grilleId: string; titre: string; fait: boolean }[];
};

/** Tout ce qu’il faut pour remplir une fiche sans réseau, préparé pour une seule personne. */
export type Paquet = {
  utilisateur: Utilisateur;
  prepareLe: number;
  grilles: GrilleScellee[];
  vehicules: VehiculeChoix[];
  sites: SiteChoix[];
  noms: string[];
  departs: DepartPaquet[];
  responsables: Responsable[];
};

export type Saisie = {
  tracteurId: string;
  citerneId: string;
  siteId: string;
  evalue: string;
  entete: Record<string, string>;
  reponses: Reponses;
  eliminatoires: string[];
  commentaire: string;
  lu: boolean;
};
export type AutreSignature = { image?: string | null; absent?: boolean; motif?: string };
export type LienDepart = { cle: string; jour: string };

/** Fiche commencée. */
export type Brouillon = {
  cle: string;
  proprietaire: string;
  nom: string;
  majLe: number;
  grille: GrilleScellee;
  objet: string;
  saisie: Saisie;
  signature: string | null;
  autres: Record<string, AutreSignature>;
  depart?: LienDepart;
};

/** Photo gardée à part : son identifiant est aussi celui reconnu par le serveur. */
export type Photo = { id: string; parent: string; item: string; nom: string; image: Blob; envoyee?: boolean };

/** Contenu envoyé au serveur (JSON). Les photos partent avant, une par une. */
export type CorpsReleve = {
  cle: string;
  utilisateur: string;
  /** Temps écoulé depuis la fin de la saisie : ne dépend pas du réglage de l’horloge de l’appareil. */
  ageMs: number;
  grille: GrilleScellee;
  siteId?: string;
  tracteurId?: string;
  citerneId?: string;
  evalue?: string;
  entete: Record<string, string>;
  reponses: Reponses;
  eliminatoires: string[];
  commentaire?: string;
  signature?: string;
  signatures?: { id: string; image?: string; motif?: string }[];
  photos: Record<string, string>;
};

/** Fiche terminée, gardée jusqu’à la confirmation du serveur. */
export type Envoi = {
  id: string;
  proprietaire: string;
  nom: string;
  termineLe: number;
  resultat: string;
  ecarts: string[];
  /** Au moins un point non conforme : un responsable doit être prévenu. */
  alerte: boolean;
  corps: Omit<CorpsReleve, "ageMs" | "photos">;
  brouillon: Brouillon;
  statut: "attente" | "refuse";
  erreur?: string;
};

/** Ce contrôle terminé est-il celui demandé avant ce départ ? */
export function couvre(e: Envoi, d: DepartPaquet, grilleId: string) {
  if (e.corps.grille.id !== grilleId) return false;
  if (e.brouillon.depart) return e.brouillon.depart.cle === d.cle && e.brouillon.depart.jour === d.jour;
  return !!d.tracteurId && e.corps.tracteurId === d.tracteurId && (!d.citerneId || e.corps.citerneId === d.citerneId) && e.termineLe >= d.ouvreLe;
}

/** « reseau » : pas de réponse. « serveur » : réponse inattendue, on réessaiera. */
export type Issue = { etat: "recu"; releveId: string } | { etat: "refuse"; erreur: string } | { etat: "reseau" | "serveur" | "session" | "compte" };
