// Description de chaque module : champs, colonnes de liste, filtres.
// Les clés de champ sont les noms de colonnes Prisma.

export type FieldType = "text" | "textarea" | "select" | "date" | "int" | "photo" | "file" | "readonly" | "ref" | "time";

export type Field = {
  key: string;
  label: string;
  type: FieldType;
  options?: readonly string[];
  required?: boolean;
  full?: boolean;
  hint?: string;
  /** Pour le type « ref » : module dont on choisit une fiche (filtrée par entreprise). */
  ref?: ModuleKey;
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
  | "stock"
  | "stopwork"
  | "interventions"
  | "sites"
  | "vehicules"
  | "prestataires";

export type ModuleDef = {
  key: ModuleKey;
  model:
    | "risque" | "signalement" | "evenement" | "planPrevention" | "exposition" | "action" | "document" | "equipement" | "article"
    | "stopWork" | "intervention" | "site" | "vehicule" | "prestataire";
  title: string;
  one: string;
  feminine?: boolean;
  intro: string;
  group: "Terrain" | "Sécurité" | "Santé" | "Pilotage" | "Qualité" | "Moyens" | "Référentiel";
  titleField: string;
  statusField?: string;
  fields: Field[];
  columns: string[];
  defaultSort: { key: string; dir: "asc" | "desc" };
  /** Origine utilisée quand on crée une action depuis ce module. */
  actionOrigin?: string;
  /** Champs qu’un salarié peut remplir. S’il est défini, le salarié déclare et ne voit que ses propres fiches. */
  reporterFields?: string[];
  /** Champ rempli automatiquement avec le nom de l’auteur à la création. */
  authorField?: string;
  /** Statut posé à la création. */
  defaultStatus?: string;
  /** Libellé du bouton d’envoi pour le salarié, et message de confirmation. */
  reporterSubmit?: string;
  reporterThanks?: string;
};

const STATUT_SIGNALEMENT = ["Nouveau", "En analyse", "Traité", "Clos"] as const;

/** Types d’événements : ceux du code du travail, puis ceux de la fiche d’incident des transporteurs. */
export const TYPES_EVENEMENT = [
  "Presqu’accident",
  "Soin bénin",
  "Accident du travail",
  "Accident de trajet",
  "Accident de la route",
  "Déversement",
  "Incendie, explosion",
  "Incident technique sur le véhicule",
  "Incident chez le client",
  "Incident au dépôt",
  "Anomalie dans la zone de dépotage",
  "Non-respect des consignes de sécurité",
  "Incident sûreté",
  "Livraison partielle",
  "Accessibilité chez le client",
  "Autre",
] as const;

export const TYPES_VEHICULE = ["Tracteur", "Citerne", "Porteur", "Semi-remorque", "Véhicule léger"] as const;

export const MOTIFS_STOP = [
  "Équipement ou véhicule défectueux",
  "Fuite ou odeur de produit",
  "Zone de dépotage non conforme",
  "Consignes non respectées",
  "Météo ou visibilité",
  "Personne non habilitée ou sans EPI",
  "Coactivité dangereuse",
  "Autre",
] as const;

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
    group: "Terrain",
    titleField: "lieu",
    statusField: "statut",
    actionOrigin: "Situation dangereuse",
    reporterFields: ["date", "lieu", "description", "gravite", "photoId"],
    authorField: "auteur",
    defaultStatus: "Nouveau",
    reporterSubmit: "Envoyer le signalement",
    reporterThanks: "Merci, votre signalement a bien été envoyé.",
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
    intro: "Fiches d’incident, presqu’accidents, accidents du travail, de trajet et de la route, déversements, avec l’analyse des causes.",
    group: "Terrain",
    titleField: "type",
    statusField: "statut",
    actionOrigin: "Accident",
    reporterFields: ["date", "heure", "type", "siteId", "vehiculeId", "lieu", "description", "temoins", "actionsImmediates", "photoId"],
    authorField: "declarant",
    defaultStatus: "À analyser",
    reporterSubmit: "Envoyer la fiche d’incident",
    reporterThanks: "Merci, votre fiche d’incident a bien été envoyée.",
    fields: [
      { key: "date", label: "Date", type: "date", required: true },
      { key: "heure", label: "Heure", type: "time" },
      { key: "type", label: "Type", type: "select", options: TYPES_EVENEMENT, required: true },
      { key: "siteId", label: "Site", type: "ref", ref: "sites" },
      { key: "vehiculeId", label: "Véhicule", type: "ref", ref: "vehicules" },
      { key: "lieu", label: "Lieu précis", type: "text", hint: "Adresse, client, quai…" },
      { key: "victime", label: "Personne concernée", type: "text" },
      { key: "description", label: "Ce qui s’est passé", type: "textarea", full: true },
      { key: "temoins", label: "Témoins", type: "textarea", full: true, hint: "Noms et coordonnées" },
      { key: "actionsImmediates", label: "Actions immédiates prises", type: "textarea", full: true },
      { key: "photoId", label: "Photo", type: "photo", full: true },
      { key: "lesion", label: "Nature de la lésion", type: "text" },
      { key: "joursArret", label: "Jours d’arrêt", type: "int" },
      { key: "causes", label: "Analyse des causes", type: "textarea", full: true, hint: "Arbre des causes ou 5 pourquoi" },
      { key: "declarant", label: "Déclaré par", type: "readonly" },
      { key: "statut", label: "Statut", type: "select", options: ["À analyser", "Analysé", "Clos"] },
    ],
    columns: ["type", "date", "lieu", "joursArret", "statut"],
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
      { key: "origine", label: "Origine", type: "select", options: ["DUER", "Situation dangereuse", "Accident", "Contrôle", "Stop work", "Audit", "Non-conformité", "Plan de prévention", "Autre"] },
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
  stopwork: {
    key: "stopwork",
    model: "stopWork",
    title: "Stop work",
    one: "arrêt de travail",
    intro: "Droit d’arrêt : chacun peut arrêter un travail qu’il juge dangereux, sans crainte de sanction. Le travail ne reprend qu’après une reprise autorisée.",
    group: "Terrain",
    titleField: "lieu",
    statusField: "statut",
    actionOrigin: "Stop work",
    reporterFields: ["lieu", "motif", "description", "siteId", "vehiculeId", "photoId"],
    authorField: "declarant",
    defaultStatus: "Arrêt en cours",
    reporterSubmit: "Déclarer l’arrêt",
    reporterThanks: "Arrêt déclaré. Votre responsable est prévenu : ne reprenez pas avant son accord.",
    fields: [
      { key: "lieu", label: "Où ?", type: "text", required: true, hint: "Station, dépôt, client, route…" },
      { key: "motif", label: "Pourquoi ?", type: "select", options: MOTIFS_STOP, required: true },
      { key: "description", label: "Précisions", type: "textarea", full: true },
      { key: "siteId", label: "Site", type: "ref", ref: "sites" },
      { key: "vehiculeId", label: "Véhicule", type: "ref", ref: "vehicules" },
      { key: "photoId", label: "Photo", type: "photo", full: true },
      { key: "date", label: "Date", type: "readonly" },
      { key: "heure", label: "Heure", type: "readonly" },
      { key: "declarant", label: "Déclaré par", type: "readonly" },
      { key: "statut", label: "Statut", type: "select", options: ["Arrêt en cours", "Reprise autorisée", "Clos"] },
      { key: "mesures", label: "Mesures prises avant la reprise", type: "textarea", full: true },
      { key: "reprisePar", label: "Reprise autorisée par", type: "text" },
      { key: "repriseLe", label: "Date de reprise", type: "date" },
    ],
    columns: ["lieu", "date", "motif", "declarant", "statut"],
    defaultSort: { key: "date", dir: "desc" },
  },
  interventions: {
    key: "interventions",
    model: "intervention",
    title: "Demandes d’intervention",
    one: "demande d’intervention",
    feminine: true,
    intro: "Problèmes techniques signalés par les chauffeurs et le terrain, suivis par l’atelier.",
    group: "Terrain",
    titleField: "description",
    statusField: "statut",
    actionOrigin: "Non-conformité",
    reporterFields: ["vehiculeId", "urgence", "description", "localisation"],
    authorField: "demandeur",
    defaultStatus: "Nouvelle",
    reporterSubmit: "Envoyer la demande",
    reporterThanks: "Merci, votre demande d’intervention a bien été envoyée.",
    fields: [
      { key: "vehiculeId", label: "Véhicule concerné", type: "ref", ref: "vehicules" },
      { key: "urgence", label: "Urgence", type: "select", options: ["Faible", "Moyenne", "Urgente"], required: true, hint: "Urgente = intervention immédiate" },
      { key: "description", label: "Problème rencontré", type: "textarea", full: true, required: true },
      { key: "localisation", label: "Où se trouve le véhicule ?", type: "text", required: true },
      { key: "date", label: "Date", type: "readonly" },
      { key: "demandeur", label: "Demandé par", type: "readonly" },
      { key: "statut", label: "Statut", type: "select", options: ["Nouvelle", "En cours", "Réalisée"] },
      { key: "suite", label: "Suite donnée", type: "textarea", full: true },
    ],
    columns: ["description", "vehiculeId", "urgence", "date", "statut"],
    defaultSort: { key: "date", dir: "desc" },
  },
  sites: {
    key: "sites",
    model: "site",
    title: "Sites",
    one: "site",
    intro: "Dépôts, stations, agences et sites clients. Les contrôles, incidents et arrêts y sont rattachés.",
    group: "Référentiel",
    titleField: "nom",
    statusField: "statut",
    fields: [
      { key: "nom", label: "Nom", type: "text", required: true },
      { key: "type", label: "Type", type: "select", options: ["Dépôt", "Station-service", "Agence", "Site client", "Autre"] },
      { key: "adresse", label: "Adresse", type: "text", full: true },
      { key: "responsable", label: "Responsable", type: "text" },
      { key: "statut", label: "Statut", type: "select", options: ["Actif", "Inactif"] },
    ],
    columns: ["nom", "type", "adresse", "responsable", "statut"],
    defaultSort: { key: "nom", dir: "asc" },
  },
  vehicules: {
    key: "vehicules",
    model: "vehicule",
    title: "Flotte",
    one: "véhicule",
    intro: "Tracteurs, citernes et porteurs. Les équipements cochés adaptent les points de contrôle.",
    group: "Référentiel",
    titleField: "immatriculation",
    statusField: "etat",
    fields: [
      { key: "immatriculation", label: "Immatriculation", type: "text", required: true },
      { key: "type", label: "Type", type: "select", options: TYPES_VEHICULE, required: true },
      { key: "marque", label: "Marque et modèle", type: "text" },
      { key: "siteId", label: "Site de rattachement", type: "ref", ref: "sites" },
      { key: "prestataireId", label: "Transporteur sous-traitant", type: "ref", ref: "prestataires", hint: "Vide si le véhicule est à vous" },
      { key: "flexibles", label: "Équipé de flexibles", type: "select", options: ["Oui", "Non"], hint: "Active les points flexibles, câble de terre, bac à égouttures" },
      { key: "attelage", label: "Attelage à sellette", type: "select", options: ["Oui", "Non"], hint: "Active les points attelage et scellé de sellette" },
      { key: "etat", label: "État", type: "select", options: ["En service", "Immobilisé", "Hors parc"] },
    ],
    columns: ["immatriculation", "type", "marque", "siteId", "etat"],
    defaultSort: { key: "immatriculation", dir: "asc" },
  },
  prestataires: {
    key: "prestataires",
    model: "prestataire",
    title: "Sous-traitants et clients",
    one: "partenaire",
    intro: "Transporteurs sous-traitants, entreprises extérieures, clients et donneurs d’ordre.",
    group: "Référentiel",
    titleField: "nom",
    statusField: "statut",
    fields: [
      { key: "nom", label: "Raison sociale", type: "text", required: true },
      { key: "type", label: "Type", type: "select", options: ["Transporteur", "Entreprise extérieure", "Client", "Donneur d’ordre"] },
      { key: "contact", label: "Contact", type: "text" },
      { key: "telephone", label: "Téléphone", type: "text" },
      { key: "email", label: "E-mail", type: "text" },
      { key: "statut", label: "Statut", type: "select", options: ["Actif", "Inactif"] },
    ],
    columns: ["nom", "type", "contact", "telephone", "statut"],
    defaultSort: { key: "nom", dir: "asc" },
  },
};


export const MODULE_ORDER: ModuleKey[] = [
  "stopwork", "signalements", "evenements", "interventions",
  "risques", "prevention", "expositions", "actions", "documents", "equipements", "stock",
  "sites", "vehicules", "prestataires",
];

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
