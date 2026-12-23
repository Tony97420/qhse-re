// Moteur de grilles : description d’une grille (contrôle, évaluation, visite, audit),
// règles d’affichage, validation et calcul du résultat. Partagé entre le navigateur et le serveur.
import { z } from "zod";

export const REPONSES = {
  conforme: "Conforme",
  non_conforme: "Non conforme",
  a_reporter: "À reporter",
  sans_objet: "Sans objet",
} as const;
export type Reponse = keyof typeof REPONSES;
/** Réponses qui constituent un écart et créent une action. */
export const ECARTS: Reponse[] = ["non_conforme", "a_reporter"];

export const ITEM_TYPES = {
  conformite: "Conforme / non conforme",
  note: "Note sur un barème",
  texte: "Texte libre",
  nombre: "Nombre",
  liste: "Liste numérotée (n°, date de validité, état)",
} as const;
export type ItemType = keyof typeof ITEM_TYPES;

/** Points affichés seulement si le véhicule possède l’équipement (renseigné dans la flotte). */
export const CONDITIONS = {
  flexibles: "Véhicule équipé de flexibles",
  attelage: "Véhicule avec attelage à sellette",
} as const;
export type Condition = keyof typeof CONDITIONS;

export const CIBLES = {
  tracteur_citerne: "Un tracteur et une citerne",
  vehicule: "Un véhicule",
  site: "Un site",
  personne: "Une personne évaluée",
  aucune: "Rien de particulier",
} as const;
export type Cible = keyof typeof CIBLES;

export const CATEGORIES = ["Contrôle véhicule", "Contrôle de site", "Évaluation", "Visite de sécurité", "Audit", "Inspection", "Autre"] as const;
export const FREQUENCES = ["Quotidienne", "Hebdomadaire", "Mensuelle", "Trimestrielle", "Semestrielle", "Annuelle", "Ponctuelle"] as const;

/** Suite donnée à un point refusé, quand la fiche laisse le choix au contrôleur. */
export const SANCTIONS = { dernier_chargement: "Dernier chargement", refuse: "Refusé" } as const;
export type Sanction = keyof typeof SANCTIONS;

/** Mises en page du PDF calquées sur les fiches Excel d’origine. */
export const FICHES = { safe_to_load: "Safe to Load", safe_to_operate: "Safe to Operate", audit: "Audit opérationnel" } as const;
export type ModeleFiche = keyof typeof FICHES;

const id = z.string().min(1).max(40);
const txt = (max: number) => z.string().trim().max(max);

export const itemSchema = z.object({
  id,
  libelle: txt(300).min(1, "Chaque point doit avoir un libellé."),
  aide: txt(2000).optional(),
  /** Numéro, règle d’or ou rubrique, tel qu’imprimé sur la fiche d’origine. */
  repere: txt(80).optional(),
  /** Observation déjà imprimée sur la fiche d’origine. */
  precision: txt(400).optional(),
  type: z.enum(Object.keys(ITEM_TYPES) as [ItemType, ...ItemType[]]),
  points: z.number().int().min(1).max(100).optional(),
  date: z.boolean().optional(),
  commentaire: z.enum(["si_ecart", "libre", "toujours"]).optional(),
  condition: z.enum(Object.keys(CONDITIONS) as [Condition, ...Condition[]]).optional(),
  facultatif: z.boolean().optional(),
  /** Sans objet d’office : imprimé sur la fiche, jamais demandé. */
  fige: z.boolean().optional(),
  /** En cas d’écart, le contrôleur choisit entre refus et dernier chargement. */
  sanction: z.literal("derniere_chance").optional(),
  surligne: z.boolean().optional(),
});
export type Item = z.infer<typeof itemSchema>;

export const sectionSchema = z.object({
  id,
  titre: txt(200),
  condition: z.enum(Object.keys(CONDITIONS) as [Condition, ...Condition[]]).optional(),
  /** Section demandée seulement pour une valeur donnée d’une information de départ. */
  siEntete: z.object({ champ: id, valeur: txt(120) }).optional(),
  items: z.array(itemSchema).max(200),
});
export type Section = z.infer<typeof sectionSchema>;

export const champSchema = z.object({
  id,
  libelle: txt(120).min(1, "Chaque champ d’en-tête doit avoir un libellé."),
  type: z.enum(["texte", "date", "nombre", "choix"]),
  options: z.array(txt(120)).max(30).optional(),
  obligatoire: z.boolean().optional(),
  aide: txt(200).optional(),
  /** Propose les noms de l’annuaire pendant la saisie. */
  annuaire: z.boolean().optional(),
});
export type Champ = z.infer<typeof champSchema>;

/** Signature demandée en plus de celle de l’auteur : sur place, ou plus tard depuis le rapport. */
export const signataireSchema = z.object({ id, libelle: txt(80).min(1), moment: z.enum(["sur_place", "apres"]) });
export type Signataire = z.infer<typeof signataireSchema>;

export const structureSchema = z.object({
  consigne: txt(2000).optional(),
  reponses: z.array(z.enum(Object.keys(REPONSES) as [Reponse, ...Reponse[]])).min(2).max(4),
  signature: z.boolean(),
  signatureLibelle: txt(80).optional(),
  signataires: z.array(signataireSchema).max(6).optional(),
  /** Réservée à l’encadrement : ni proposée ni ouverte aux comptes de terrain. */
  encadrement: z.boolean().optional(),
  typesVehicule: z.array(txt(40)).max(10).optional(),
  /** Mots du résultat, à la place de « Conforme » et « Non conforme ». */
  verdicts: z.object({ ok: txt(60).min(1), refus: txt(60).min(1), reserve: txt(60).optional() }).optional(),
  fiche: z.object({ modele: z.enum(Object.keys(FICHES) as [ModeleFiche, ...ModeleFiche[]]), revision: txt(60).optional(), titre: txt(120).optional(), sousTitre: txt(120).optional() }).optional(),
  entete: z.array(champSchema).max(20),
  sections: z.array(sectionSchema).min(1, "Ajoutez au moins une section.").max(40),
  eliminatoires: z.array(txt(200)).max(20),
  /** Seuils en pourcentage, du plus bas au plus haut : le résultat est le libellé du dernier seuil atteint. */
  bareme: z.array(z.object({ min: z.number().min(0).max(100), libelle: txt(60).min(1) })).max(10),
});
export type Structure = z.infer<typeof structureSchema>;

export const grilleSchema = z.object({
  titre: txt(200).min(1, "Donnez un titre à la grille."),
  code: txt(40).optional(),
  categorie: z.enum(CATEGORIES),
  frequence: z.enum(FREQUENCES),
  cible: z.enum(Object.keys(CIBLES) as [Cible, ...Cible[]]),
  actif: z.boolean(),
  structure: structureSchema,
});
export type GrilleInput = z.infer<typeof grilleSchema>;

// ---------- Réponses ----------

export type Ligne = { numero: string; date: string; etat: "conforme" | "non_conforme" | ""; commentaire: string };
export type ReponseItem = {
  r?: Reponse;
  note?: number;
  texte?: string;
  date?: string;
  commentaire?: string;
  photoId?: string;
  sanction?: Sanction;
  lignes?: Ligne[];
};
export type Reponses = Record<string, ReponseItem>;

export type Equipement = { flexibles?: string | null; attelage?: string | null };

/** Un point conditionnel est masqué si l’un des véhicules choisis n’a pas l’équipement (« Non »). */
export function conditionOk(c: Condition | undefined, vehicules: Equipement[]) {
  if (!c) return true;
  return !vehicules.some((v) => v[c] === "Non");
}

/** Sections et points à remplir. Les points figés de la fiche d’origine n’en font pas partie. */
export function sectionsVisibles(s: Structure, vehicules: Equipement[], entete: Record<string, string> = {}): Section[] {
  return s.sections
    .filter((sec) => conditionOk(sec.condition, vehicules) && (!sec.siEntete || entete[sec.siEntete.champ] === sec.siEntete.valeur))
    .map((sec) => ({ ...sec, items: sec.items.filter((it) => !it.fige && conditionOk(it.condition, vehicules)) }))
    .filter((sec) => sec.items.length > 0);
}

export function estNotation(s: Structure) {
  return s.sections.some((sec) => sec.items.some((it) => it.type === "note"));
}

export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function ecartItem(it: Item, rep: ReponseItem | undefined) {
  if (it.type === "conformite") return !!rep?.r && ECARTS.includes(rep.r);
  if (it.type === "liste") return (rep?.lignes ?? []).some((l) => l.etat === "non_conforme");
  return false;
}

/** Message d’erreur pour un point, ou null s’il est correctement rempli. */
export function erreurItem(it: Item, rep: ReponseItem | undefined): string | null {
  const opt = it.facultatif;
  switch (it.type) {
    case "conformite": {
      if (!rep?.r) return opt ? null : "Choisissez une réponse.";
      const ecart = ECARTS.includes(rep.r);
      if ((ecart || it.commentaire === "toujours") && !rep.commentaire?.trim()) return ecart ? "Un commentaire est obligatoire en cas d’écart." : "Le commentaire est obligatoire.";
      if (it.sanction && ecart && !rep.sanction) return "Choisissez la suite : dernier chargement ou refus.";
      if (it.date && rep.r !== "sans_objet") {
        if (!rep.date) return "La date de validité est obligatoire.";
        if (rep.r === "conforme" && rep.date < today()) return "Date dépassée : l’élément ne peut pas être conforme.";
      }
      return null;
    }
    case "note":
      if (rep?.note === undefined || rep.note === null || Number.isNaN(rep.note)) return opt ? null : "Attribuez une note.";
      if (rep.note < 0 || rep.note > (it.points ?? 1)) return `La note doit être entre 0 et ${it.points ?? 1}.`;
      return null;
    case "texte":
      return !opt && !rep?.texte?.trim() ? "Ce champ est obligatoire." : null;
    case "nombre":
      return !opt && (rep?.texte ?? "").trim() === "" ? "Ce champ est obligatoire." : (rep?.texte ?? "").trim() !== "" && Number.isNaN(Number(rep?.texte?.replace(",", "."))) ? "Saisissez un nombre." : null;
    case "liste": {
      const lignes = rep?.lignes ?? [];
      for (const [i, l] of lignes.entries()) {
        if (!l.numero.trim()) return `Ligne ${i + 1} : numéro manquant.`;
        if (!l.date) return `Ligne ${i + 1} : date de validité manquante.`;
        if (!l.etat) return `Ligne ${i + 1} : choisissez l’état.`;
        if (l.etat === "conforme" && l.date < today()) return `Ligne ${i + 1} : date dépassée, l’élément ne peut pas être conforme.`;
        if (l.etat === "non_conforme" && !l.commentaire.trim()) return `Ligne ${i + 1} : commentaire obligatoire.`;
      }
      return null;
    }
  }
}

/** Un porteur citerne est contrôlé seul : la citerne n’est demandée qu’avec un tracteur. */
export function citerneRequise(cible: string, typeVehicule: string | undefined) {
  return cible === "tracteur_citerne" && typeVehicule !== "Porteur";
}

/** Brouillon gardé sur l’appareil, effacé une fois le contrôle reçu par le serveur. */
export function cleBrouillon(grilleId: string, version: number, depart?: { cle: string; jour: string }) {
  return `qhse-releve-${grilleId}-v${version}${depart ? `-${depart.jour}-${depart.cle}` : ""}`;
}

export type Bilan = {
  ecarts: { section: string; item: Item; rep: ReponseItem }[];
  score: number | null;
  scoreMax: number | null;
  pourcentage: number | null;
  resultat: string;
  elimine: boolean;
};

export function bilan(s: Structure, sections: Section[], reps: Reponses, eliminatoires: string[]): Bilan {
  const ecarts: Bilan["ecarts"] = [];
  let score = 0;
  let max = 0;
  for (const sec of sections)
    for (const it of sec.items) {
      const rep = reps[it.id];
      if (ecartItem(it, rep)) ecarts.push({ section: sec.titre, item: it, rep: rep! });
      if (it.type === "note") {
        max += it.points ?? 1;
        score += Math.max(0, Math.min(it.points ?? 1, rep?.note ?? 0));
      }
    }
  const notation = max > 0;
  const pourcentage = notation ? Math.round((score / max) * 1000) / 10 : null;
  const elimine = eliminatoires.length > 0;
  let resultat: string;
  if (elimine) resultat = "Éliminé";
  else if (notation && s.bareme.length) resultat = [...s.bareme].sort((a, b) => a.min - b.min).filter((b) => (pourcentage ?? 0) >= b.min).pop()?.libelle ?? "";
  else if (notation) resultat = `${pourcentage} %`;
  else if (s.verdicts) {
    const reserve = s.verdicts.reserve && ecarts.every((e) => e.item.sanction && e.rep.sanction === "dernier_chargement");
    resultat = !ecarts.length ? s.verdicts.ok : reserve ? s.verdicts.reserve! : s.verdicts.refus;
  } else resultat = ecarts.length ? "Non conforme" : "Conforme";
  return { ecarts, score: notation ? score : null, scoreMax: notation ? max : null, pourcentage, resultat, elimine };
}

export function nouvelId(prefix = "p") {
  return `${prefix}${Math.random().toString(36).slice(2, 9)}`;
}
