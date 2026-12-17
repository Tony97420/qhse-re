// Description de chaque module : champs, colonnes de liste, filtres.
// Les clés de champ sont les noms de colonnes Prisma.

export type FieldType = "text" | "textarea" | "select" | "date" | "int" | "photo" | "file" | "readonly";

export type Field = {
  key: string;
  label: string;
  type: FieldType;
  options?: readonly string[];
  required?: boolean;
  full?: boolean;
  hint?: string;
};

export type ModuleKey =
  | "risques"
  | "signalements"
  | "evenements"
  | "prevention"
  | "expositions"
  | "actions"
  | "documents"
  | "equipements"
  | "stock";

export type ModuleDef = {
  key: ModuleKey;
  model: "risque" | "signalement" | "evenement" | "planPrevention" | "exposition" | "action" | "document" | "equipement" | "article";
  title: string;
  one: string;
  feminine?: boolean;
  intro: string;
  group: "Sécurité" | "Santé" | "Pilotage" | "Qualité" | "Moyens";
  titleField: string;
  statusField?: string;
  fields: Field[];
  columns: string[];
  defaultSort: { key: string; dir: "asc" | "desc" };
  /** Origine utilisée quand on crée une action depuis ce module. */
  actionOrigin?: string;
};

const STATUT_SIGNALEMENT = ["Nouveau", "En analyse", "Traité", "Clos"] as const;

export const MODULES: Record<ModuleKey, ModuleDef> = {
  risques: {
    key: "risques",
    model: "risque",
    title: "Évaluation des risques",
    one: "risque",
    intro: "Document unique (DUER) : dangers par unité de travail, cotés gravité × probabilité.",
    group: "Sécurité",
    titleField: "unite",
    actionOrigin: "DUER",
    fields: [
      { key: "unite", label: "Unité de travail", type: "text", required: true },
      {
        key: "danger",
        label: "Danger",
        type: "select",
        options: ["Chute de plain-pied", "Chute de hauteur", "Manutention", "Risque chimique", "Risque biologique", "Bruit", "Vibrations", "Électrique", "Machines", "Circulation", "Incendie, explosion", "Risques psychosociaux", "Travail sur écran", "Ambiance thermique", "Autre"],
      },
      { key: "situation", label: "Situation dangereuse", type: "textarea", full: true },
      { key: "gravite", label: "Gravité", type: "select", options: ["1", "2", "3", "4"], hint: "1 = sans arrêt, 4 = grave ou mortel" },
      { key: "probabilite", label: "Probabilité", type: "select", options: ["1", "2", "3", "4"], hint: "1 = très rare, 4 = fréquent" },
      { key: "mesures", label: "Mesures de prévention existantes", type: "textarea", full: true },
      { key: "responsable", label: "Responsable", type: "text" },
      { key: "revision", label: "Prochaine révision", type: "date" },
    ],
    columns: ["unite", "danger", "score", "responsable", "revision"],
    defaultSort: { key: "unite", dir: "asc" },
  },
  signalements: {
    key: "signalements",
    model: "signalement",
    title: "Situations dangereuses",
    one: "signalement",
    intro: "Remontées du terrain : une photo, un lieu, une description.",
    group: "Sécurité",
    titleField: "lieu",
    statusField: "statut",
    actionOrigin: "Situation dangereuse",
    fields: [
      { key: "date", label: "Date", type: "date", required: true },
      { key: "lieu", label: "Lieu", type: "text", required: true },
      { key: "description", label: "Ce que vous avez vu", type: "textarea", full: true, required: true },
      { key: "gravite", label: "Gravité perçue", type: "select", options: ["Faible", "Moyenne", "Élevée"] },
      { key: "photoId", label: "Photo", type: "photo", full: true },
      { key: "auteur", label: "Signalé par", type: "readonly" },
      { key: "statut", label: "Statut", type: "select", options: STATUT_SIGNALEMENT },
    ],
    columns: ["lieu", "date", "description", "gravite", "statut"],
    defaultSort: { key: "date", dir: "desc" },
  },
  evenements: {
    key: "evenements",
    model: "evenement",
    title: "Accidents et incidents",
    one: "événement",
    intro: "Presqu’accidents, soins bénins, accidents du travail et de trajet, avec l’analyse des causes.",
    group: "Sécurité",
    titleField: "type",
    statusField: "statut",
    actionOrigin: "Accident",
    fields: [
      { key: "date", label: "Date", type: "date", required: true },
      { key: "type", label: "Type", type: "select", options: ["Presqu’accident", "Soin bénin", "Accident du travail", "Accident de trajet"], required: true },
      { key: "victime", label: "Personne concernée", type: "text" },
      { key: "lieu", label: "Lieu", type: "text" },
      { key: "description", label: "Circonstances", type: "textarea", full: true },
      { key: "lesion", label: "Nature de la lésion", type: "text" },
      { key: "joursArret", label: "Jours d’arrêt", type: "int" },
      { key: "causes", label: "Analyse des causes", type: "textarea", full: true, hint: "Arbre des causes ou 5 pourquoi" },
      { key: "statut", label: "Statut", type: "select", options: ["À analyser", "Analysé", "Clos"] },
    ],
    columns: ["type", "date", "victime", "joursArret", "statut"],
    defaultSort: { key: "date", dir: "desc" },
  },
  prevention: {
    key: "prevention",
    model: "planPrevention",
    title: "Plans de prévention",
    one: "plan de prévention",
    intro: "Interventions d’entreprises extérieures : visite commune, risques d’interférence, mesures.",
    group: "Sécurité",
    titleField: "entreprise",
    statusField: "statut",
    actionOrigin: "Plan de prévention",
    fields: [
      { key: "entreprise", label: "Entreprise extérieure", type: "text", required: true },
      { key: "intervention", label: "Nature de l’intervention", type: "text" },
      { key: "lieu", label: "Lieu", type: "text" },
      { key: "visite", label: "Inspection commune préalable", type: "date" },
      { key: "debut", label: "Début", type: "date" },
      { key: "fin", label: "Fin", type: "date" },
      { key: "risques", label: "Risques d’interférence", type: "textarea", full: true },
      { key: "mesures", label: "Mesures de prévention", type: "textarea", full: true },
      { key: "statut", label: "Statut", type: "select", options: ["Brouillon", "Signé", "En cours", "Terminé"] },
    ],
    columns: ["entreprise", "intervention", "debut", "fin", "statut"],
    defaultSort: { key: "debut", dir: "desc" },
  },
  expositions: {
    key: "expositions",
    model: "exposition",
    title: "Suivi des expositions",
    one: "exposition",
    feminine: true,
    intro: "Traçabilité des expositions chimiques, biologiques et physiques de chaque salarié.",
    group: "Santé",
    titleField: "salarie",
    fields: [
      { key: "salarie", label: "Salarié", type: "text", required: true },
      { key: "poste", label: "Poste", type: "text" },
      { key: "famille", label: "Famille d’agent", type: "select", options: ["Chimique", "Biologique", "Physique"] },
      { key: "agent", label: "Agent", type: "text", hint: "Produit, bruit, vibrations, rayonnements…" },
      { key: "frequence", label: "Fréquence et durée", type: "text" },
      { key: "debut", label: "Début d’exposition", type: "date" },
      { key: "fin", label: "Fin d’exposition", type: "date" },
      { key: "protection", label: "Protections collectives et individuelles", type: "textarea", full: true },
    ],
    columns: ["salarie", "poste", "famille", "agent", "debut"],
    defaultSort: { key: "salarie", dir: "asc" },
  },
  actions: {
    key: "actions",
    model: "action",
    title: "Plan d’actions",
    one: "action",
    feminine: true,
    intro: "Toutes les actions correctives et préventives, quelle que soit leur origine.",
    group: "Pilotage",
    titleField: "titre",
    statusField: "statut",
    fields: [
      { key: "titre", label: "Action", type: "text", required: true, full: true },
      { key: "origine", label: "Origine", type: "select", options: ["DUER", "Situation dangereuse", "Accident", "Audit", "Non-conformité", "Plan de prévention", "Autre"] },
      { key: "reference", label: "Référence liée", type: "text" },
      { key: "responsable", label: "Responsable", type: "text" },
      { key: "echeance", label: "Échéance", type: "date" },
      { key: "priorite", label: "Priorité", type: "select", options: ["Basse", "Normale", "Haute"] },
      { key: "statut", label: "Statut", type: "select", options: ["À faire", "En cours", "Fait"] },
      { key: "efficacite", label: "Vérification de l’efficacité", type: "textarea", full: true },
    ],
    columns: ["titre", "origine", "responsable", "echeance", "statut"],
    defaultSort: { key: "echeance", dir: "asc" },
  },
  documents: {
    key: "documents",
    model: "document",
    title: "Documents qualité",
    one: "document",
    intro: "Codification automatique, circuit rédaction, vérification, approbation, et versions.",
    group: "Qualité",
    titleField: "titre",
    statusField: "statut",
    fields: [
      { key: "type", label: "Type", type: "select", options: ["Procédure", "Instruction", "Formulaire", "Enregistrement", "Manuel"], required: true },
      { key: "processus", label: "Processus", type: "select", options: ["Management", "Production", "Achats", "RH", "Maintenance", "QHSE"], required: true },
      { key: "code", label: "Code", type: "readonly", hint: "Attribué à l’enregistrement" },
      { key: "version", label: "Version", type: "readonly" },
      { key: "titre", label: "Titre", type: "text", required: true, full: true },
      { key: "statut", label: "Statut", type: "select", options: ["Rédaction", "Vérification", "Approbation", "Diffusé", "Archivé"] },
      { key: "redacteur", label: "Rédacteur", type: "text" },
      { key: "verificateur", label: "Vérificateur", type: "text" },
      { key: "approbateur", label: "Approbateur", type: "text" },
      { key: "dateApplication", label: "Date d’application", type: "date" },
      { key: "fichierId", label: "Fichier", type: "file", full: true },
      { key: "historique", label: "Historique des versions", type: "readonly", full: true },
    ],
    columns: ["code", "titre", "version", "statut", "dateApplication"],
    defaultSort: { key: "code", dir: "asc" },
  },
  equipements: {
    key: "equipements",
    model: "equipement",
    title: "Équipements et maintenance",
    one: "équipement",
    intro: "Parc matériel, garanties, maintenance préventive et métrologie.",
    group: "Moyens",
    titleField: "nom",
    statusField: "etat",
    fields: [
      { key: "nom", label: "Équipement", type: "text", required: true },
      { key: "reference", label: "N° de série ou d’inventaire", type: "text" },
      { key: "emplacement", label: "Emplacement", type: "text" },
      { key: "etat", label: "État", type: "select", options: ["En service", "En maintenance", "Hors service"] },
      { key: "finGarantie", label: "Fin de garantie ou de contrat", type: "date" },
      { key: "prochaineMaintenance", label: "Prochaine maintenance", type: "date" },
      { key: "prochaineMetrologie", label: "Prochaine métrologie", type: "date" },
      { key: "journal", label: "Journal d’intervention", type: "textarea", full: true, hint: "Nettoyage, maintenance préventive ou corrective" },
    ],
    columns: ["nom", "emplacement", "prochaineMaintenance", "prochaineMetrologie", "etat"],
    defaultSort: { key: "nom", dir: "asc" },
  },
  stock: {
    key: "stock",
    model: "article",
    title: "Stock",
    one: "article",
    intro: "Consommables et EPI suivis par lot, avec seuils d’alerte et péremption.",
    group: "Moyens",
    titleField: "article",
    fields: [
      { key: "article", label: "Article", type: "text", required: true },
      { key: "categorie", label: "Catégorie", type: "select", options: ["EPI", "Produit chimique", "Consommable", "Premiers secours", "Autre"] },
      { key: "lot", label: "N° de lot", type: "text" },
      { key: "quantite", label: "Quantité", type: "int" },
      { key: "seuil", label: "Seuil d’alerte", type: "int" },
      { key: "peremption", label: "Péremption", type: "date" },
      { key: "emplacement", label: "Emplacement", type: "text" },
    ],
    columns: ["article", "lot", "quantite", "peremption", "alerte"],
    defaultSort: { key: "article", dir: "asc" },
  },
};

export const MODULE_ORDER: ModuleKey[] = ["risques", "signalements", "evenements", "prevention", "expositions", "actions", "documents", "equipements", "stock"];

export const COLUMN_LABELS: Record<string, string> = { score: "Score", alerte: "Alerte" };

export function isModuleKey(k: string): k is ModuleKey {
  return k in MODULES;
}

export function columnLabel(def: ModuleDef, key: string) {
  return COLUMN_LABELS[key] ?? def.fields.find((f) => f.key === key)?.label ?? key;
}

export const DOC_TYPE_PREFIX: Record<string, string> = { Procédure: "PR", Instruction: "IT", Formulaire: "FO", Enregistrement: "EN", Manuel: "MQ" };
export const DOC_PROCESS_PREFIX: Record<string, string> = { Management: "MAN", Production: "PRO", Achats: "ACH", RH: "RH", Maintenance: "MNT", QHSE: "QHS" };

export function nextVersion(v: string) {
  return /^[A-Y]$/.test(v) ? String.fromCharCode(v.charCodeAt(0) + 1) : `${v}.1`;
}

export function riskScore(r: { gravite?: number | null; probabilite?: number | null }) {
  return (r.gravite ?? 0) * (r.probabilite ?? 0);
}

export function riskLevel(score: number) {
  if (score >= 12) return { label: "Critique", tone: "critical" } as const;
  if (score >= 8) return { label: "Élevé", tone: "high" } as const;
  if (score >= 4) return { label: "Modéré", tone: "medium" } as const;
  if (score > 0) return { label: "Faible", tone: "low" } as const;
  return { label: "Non coté", tone: "none" } as const;
}
