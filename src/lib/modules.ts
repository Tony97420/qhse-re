// Description de chaque module : champs, colonnes de liste, filtres.
// Les clés de champ sont les noms de colonnes Prisma.

export type FieldType = "text" | "textarea" | "select" | "multi" | "date" | "int" | "photo" | "file" | "readonly" | "ref" | "time";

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
  /** Liste de choix dont les valeurs sont des nombres (gravité, probabilité). */
  numeric?: boolean;
  /** Intertitre affiché avant ce champ dans le formulaire. */
  section?: string;
  /** Propose les noms de l’annuaire (référentiel Personnes) pendant la saisie. */
  suggest?: "personnes";
  /** Liste de choix présentée par groupes (intertitres dans la liste déroulante). */
  groups?: Record<string, readonly string[]>;
  /** Champ du formulaire qui n’est pas une colonne du module (traité par l’action serveur). */
  virtual?: boolean;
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
  | "prestataires"
  | "constats"
  | "exigences"
  | "societes"
  | "personnes"
  | "echeances";

export type ModuleDef = {
  key: ModuleKey;
  model:
    | "risque" | "signalement" | "evenement" | "planPrevention" | "exposition" | "action" | "document" | "equipement" | "article"
    | "stopWork" | "intervention" | "site" | "vehicule" | "prestataire" | "constat" | "exigence" | "societe" | "personne" | "echeance";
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

/**
 * Catégories du plan d’actions (colonne H du registre EN-QUA 011), rangées par famille.
 * « Rattrapage » n’est pas une catégorie : c’est une case à cocher sur le constat.
 */
export const FAMILLES_CATEGORIE: Record<string, readonly string[]> = {
  Terrain: ["Tournée sécurité", "Safe To Load", "Contrôle véhicule", "Contrôle équipement", "Contrôle alcoolémie", "Stop work", "Situation dangereuse"],
  Formation: ["Toolbox", "Causerie", "QCM", "Defensive driving", "Test de conduite / écoconduite", "Driver league challenge"],
  Événements: ["Fiche incident", "REX", "Réclamation client", "Exercice d’urgence", "Incendie"],
  Management: ["Audit opérationnel", "Revue de direction", "Réunion HSE", "Analyse des tâches critiques", "Évaluation fournisseur"],
  Conformité: ["Veille réglementaire", "Gestion documentaire"],
  Autre: ["Autre"],
};
export const CATEGORIES = Object.values(FAMILLES_CATEGORIE).flat();
export function familleDe(categorie: unknown): string {
  return Object.entries(FAMILLES_CATEGORIE).find(([, cats]) => cats.includes(String(categorie)))?.[0] ?? "Autre";
}

/** États d’une action. Seul « Clôturée » ferme l’action. */
export const ETATS_ACTION = ["À faire", "En cours", "En attente validation", "En attente client", "Clôturée"] as const;
export const ETAT_CLOS = "Clôturée";
export function estClose(statut: unknown) {
  return statut === ETAT_CLOS;
}
export const VERDICTS = ["Efficace", "Partiellement efficace", "Non efficace"] as const;
export const IMPACTS = ["Sécurité", "Santé", "Environnement", "Qualité", "Sûreté", "Image", "Financier", "Réglementaire"] as const;
export const THEMES_VEILLE = [
  "Transport de matières dangereuses",
  "Transport routier",
  "Santé et sécurité au travail",
  "Installations classées (ICPE)",
  "Environnement et déchets",
  "Incendie et secours",
  "Qualité et management",
  "Autre",
] as const;

export const NATURES_ECHEANCE = [
  "Visite technique",
  "Contrôle du limiteur de vitesse",
  "Chronotachygraphe",
  "Contrôle périodique des extincteurs",
  "VGP (vérification générale périodique)",
  "Contrôle préventif",
  "Essais de freinage",
  "Safe to Operate",
  "Chaînes de levage",
  "Sondes anti-débordement",
  "Épreuve ou inspection de citerne (ADR)",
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
      { key: "responsable", label: "Responsable", type: "text", suggest: "personnes" },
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
      { key: "societeId", label: "Société", type: "ref", ref: "societes" },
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
      { key: "societeId", label: "Société", type: "ref", ref: "societes" },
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
    intro: "Actions correctives et préventives, rattachées à leur constat, avec vérification de l’efficacité.",
    group: "Pilotage",
    titleField: "titre",
    statusField: "statut",
    fields: [
      { key: "titre", label: "Action", type: "text", required: true, full: true },
      { key: "constatId", label: "Constat", type: "ref", ref: "constats", full: true, hint: "Laisser vide pour en créer un avec la catégorie choisie" },
      { key: "categorie", label: "Catégorie", type: "select", options: CATEGORIES, groups: FAMILLES_CATEGORIE, virtual: true, hint: "Celle du constat" },
      { key: "type", label: "Type d’action", type: "select", options: ["Corrective", "Préventive", "Curative"] },
      { key: "origine", label: "Origine", type: "select", options: ["DUER", "Situation dangereuse", "Accident", "Contrôle", "Stop work", "Audit", "Non-conformité", "Plan de prévention", "Veille réglementaire", "Autre"] },
      { key: "reference", label: "Référence liée", type: "text" },
      { key: "responsable", label: "Responsable", type: "text", suggest: "personnes" },
      { key: "echeance", label: "Échéance", type: "date" },
      { key: "priorite", label: "Priorité", type: "select", options: ["Basse", "Normale", "Haute"] },
      { key: "statut", label: "État", type: "select", options: ETATS_ACTION },
      { key: "actionClient", label: "Action demandée au client", type: "textarea", full: true },
      { key: "resultat", label: "Résultat", type: "textarea", full: true },
      { key: "dateCloture", label: "Date de clôture", type: "date", section: "Clôture et efficacité", hint: "Remplie seule à la clôture" },
      { key: "cloturePar", label: "Clôturée par", type: "text", suggest: "personnes" },
      { key: "dateVerification", label: "Vérification de l’efficacité prévue le", type: "date", hint: "Par défaut 30 jours après la clôture" },
      { key: "verdict", label: "Efficacité", type: "select", options: VERDICTS },
      { key: "efficacite", label: "Constat de vérification", type: "textarea", full: true },
    ],
    columns: ["titre", "constatId", "responsable", "echeance", "statut"],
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
      { key: "societeId", label: "Société", type: "ref", ref: "societes" },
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
      { key: "societeId", label: "Société", type: "ref", ref: "societes" },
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
      { key: "societeId", label: "Société", type: "ref", ref: "societes" },
      { key: "type", label: "Type", type: "select", options: ["Dépôt", "Station-service", "Agence", "Site client", "Autre"] },
      { key: "adresse", label: "Adresse", type: "text", full: true },
      { key: "responsable", label: "Responsable", type: "text", suggest: "personnes" },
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
      { key: "codeParc", label: "Code parc", type: "text" },
      { key: "societeId", label: "Société", type: "ref", ref: "societes" },
      { key: "type", label: "Type", type: "select", options: TYPES_VEHICULE, required: true },
      { key: "marque", label: "Marque et modèle", type: "text" },
      { key: "categorie", label: "Catégorie", type: "text", hint: "Tracteur carburant, citerne Jet, grue…" },
      { key: "secteur", label: "Secteur", type: "text" },
      { key: "siteId", label: "Site de rattachement", type: "ref", ref: "sites" },
      { key: "prestataireId", label: "Transporteur sous-traitant", type: "ref", ref: "prestataires", hint: "Vide si le véhicule est à vous" },
      { key: "flexibles", label: "Équipé de flexibles", type: "select", options: ["Oui", "Non"], hint: "Active les points flexibles, câble de terre, bac à égouttures" },
      { key: "attelage", label: "Attelage à sellette", type: "select", options: ["Oui", "Non"], hint: "Active les points attelage et scellé de sellette" },
      { key: "etat", label: "État", type: "select", options: ["En service", "Immobilisé", "Hors parc"] },
      { key: "dateMEC", label: "Mise en circulation", type: "date" },
      { key: "dateCT", label: "Prochain contrôle technique", type: "date" },
      { key: "compteur", label: "Compteur (km ou heures)", type: "int" },
    ],
    columns: ["immatriculation", "codeParc", "type", "societeId", "dateCT", "etat"],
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
  constats: {
    key: "constats",
    model: "constat",
    title: "Constats",
    one: "constat",
    intro: "Registre des faits (EN-QUA 011) : chaque contrôle, incident, stop work ou audit y entre, avec ses causes et ses actions.",
    group: "Pilotage",
    titleField: "numero",
    statusField: "statut",
    actionOrigin: "Autre",
    defaultStatus: "Ouvert",
    fields: [
      { key: "numero", label: "N°", type: "readonly", hint: "Attribué à l’enregistrement" },
      { key: "date", label: "Date", type: "date", required: true },
      { key: "heure", label: "Heure", type: "time" },
      { key: "categorie", label: "Catégorie", type: "select", options: CATEGORIES, required: true },
      { key: "societeId", label: "Société", type: "ref", ref: "societes" },
      { key: "rattrapage", label: "Rattrapage", type: "select", options: ["Oui", "Non"], hint: "Session de rattrapage (Toolbox, REX, causerie…)" },
      { key: "typeControle", label: "Type de contrôle", type: "text", hint: "Mensuel, avant départ dépôt, ADR…" },
      { key: "clientId", label: "Client impacté", type: "ref", ref: "prestataires" },
      { key: "siteId", label: "Site", type: "ref", ref: "sites" },
      { key: "vehiculeId", label: "Véhicule", type: "ref", ref: "vehicules" },
      { key: "lieu", label: "Lieu", type: "text" },
      { key: "declarant", label: "Déclarant", type: "text", suggest: "personnes" },
      { key: "reclamation", label: "Réclamation client", type: "select", options: ["Oui", "Non"] },
      { key: "typeEvenement", label: "Type d’événement", type: "select", options: TYPES_EVENEMENT },
      { key: "description", label: "Description des faits", type: "textarea", full: true },
      { key: "graviteReelle", label: "Gravité réelle", type: "select", options: ["1", "2", "3", "4", "5"], numeric: true, section: "Cotation", hint: "1 à 5" },
      { key: "gravitePotentielle", label: "Gravité potentielle", type: "select", options: ["1", "2", "3", "4", "5"], numeric: true },
      { key: "probabilite", label: "Probabilité", type: "select", options: ["1", "2", "3", "4"], numeric: true, hint: "1 = rare, 4 = fréquente" },
      { key: "impacts", label: "Impacts", type: "multi", options: IMPACTS, full: true },
      { key: "ficheEnquete", label: "Fiche d’enquête", type: "text", section: "Analyse", hint: "Référence ou lien" },
      { key: "analyse", label: "Analyse", type: "textarea", full: true },
      { key: "causesImmediates", label: "Causes immédiates", type: "textarea", full: true },
      { key: "causesProfondes", label: "Causes profondes", type: "textarea", full: true },
      { key: "consequences", label: "Conséquences", type: "textarea", full: true },
      { key: "referenceDoc", label: "Référence documentaire", type: "text" },
      { key: "statut", label: "Statut", type: "select", options: ["Ouvert", "En traitement", "Clôturé"], section: "Suivi" },
      { key: "dateCloture", label: "Date de clôture", type: "date" },
      { key: "cloturePar", label: "Clôturé par", type: "text", suggest: "personnes" },
      { key: "commentaires", label: "Commentaires", type: "textarea", full: true },
    ],
    columns: ["numero", "date", "categorie", "description", "criticite", "statut"],
    defaultSort: { key: "date", dir: "desc" },
  },
  societes: {
    key: "societes",
    model: "societe",
    title: "Sociétés du groupe",
    one: "société",
    feminine: true,
    intro: "Les sociétés du groupe. Chaque fiche (véhicule, site, constat, incident…) est rattachée à une société et se filtre par société.",
    group: "Référentiel",
    titleField: "nom",
    statusField: "statut",
    fields: [
      { key: "nom", label: "Raison sociale", type: "text", required: true },
      { key: "code", label: "Code court", type: "text", hint: "SRTI, RR…" },
      { key: "type", label: "Type", type: "select", options: ["Groupe", "Filiale"], hint: "Le logo du groupe s’affiche en tête d’écran" },
      { key: "logoId", label: "Logo", type: "photo", full: true },
      { key: "adresse", label: "Adresse", type: "text", full: true },
      { key: "telephone", label: "Téléphone", type: "text" },
      { key: "email", label: "E-mail", type: "text" },
      { key: "statut", label: "Statut", type: "select", options: ["Active", "Inactive"] },
    ],
    columns: ["nom", "code", "type", "telephone", "statut"],
    defaultSort: { key: "nom", dir: "asc" },
  },
  personnes: {
    key: "personnes",
    model: "personne",
    title: "Personnes",
    one: "personne",
    feminine: true,
    intro: "L’annuaire du personnel. Les noms sont proposés dans les champs responsable, déclarant et clôturé par.",
    group: "Référentiel",
    titleField: "nom",
    statusField: "statut",
    fields: [
      { key: "nom", label: "Nom et prénom", type: "text", required: true },
      { key: "societeId", label: "Société", type: "ref", ref: "societes" },
      { key: "service", label: "Service", type: "text", hint: "ADR/TMD, container, levage, maintenance…" },
      { key: "fonction", label: "Fonction", type: "text" },
      { key: "telephone", label: "Téléphone professionnel", type: "text" },
      { key: "email", label: "E-mail professionnel", type: "text" },
      { key: "statut", label: "Statut", type: "select", options: ["Actif", "Parti"] },
    ],
    columns: ["nom", "societeId", "service", "telephone", "statut"],
    defaultSort: { key: "nom", dir: "asc" },
  },
  echeances: {
    key: "echeances",
    model: "echeance",
    title: "Échéances du parc",
    one: "échéance",
    feminine: true,
    intro: "Visites techniques, limiteurs, chronotachygraphes, extincteurs, VGP… Une échéance dépassée crée un constat et une action.",
    group: "Référentiel",
    titleField: "nature",
    statusField: "statut",
    actionOrigin: "Contrôle",
    defaultStatus: "À planifier",
    fields: [
      { key: "vehiculeId", label: "Véhicule", type: "ref", ref: "vehicules", required: true },
      { key: "nature", label: "Nature", type: "select", options: NATURES_ECHEANCE, required: true },
      { key: "dateLimite", label: "Date limite", type: "date", required: true },
      { key: "datePrecedente", label: "Date du précédent contrôle", type: "date" },
      { key: "rdvDate", label: "Rendez-vous le", type: "date" },
      { key: "rdvHeure", label: "Heure du rendez-vous", type: "time" },
      { key: "operateur", label: "Organisme ou atelier", type: "text" },
      { key: "statut", label: "Statut", type: "select", options: ["À planifier", "RDV pris", "Fait"] },
      { key: "observations", label: "Observations", type: "textarea", full: true },
    ],
    columns: ["vehiculeId", "nature", "dateLimite", "rdvDate", "statut"],
    defaultSort: { key: "dateLimite", dir: "asc" },
  },
  exigences: {
    key: "exigences",
    model: "exigence",
    title: "Veille réglementaire",
    one: "exigence",
    feminine: true,
    intro: "Registre des textes qui s’appliquent à l’entreprise, avec l’évaluation de conformité et les preuves.",
    group: "Pilotage",
    titleField: "titre",
    statusField: "conformite",
    actionOrigin: "Veille réglementaire",
    fields: [
      { key: "titre", label: "Texte", type: "text", required: true, full: true },
      { key: "reference", label: "Référence", type: "text", hint: "NOR, article, numéro" },
      { key: "theme", label: "Thème", type: "select", options: THEMES_VEILLE },
      { key: "source", label: "Source", type: "select", options: ["Légifrance", "EUR-Lex", "ONU (ADR)", "Préfecture", "Client", "Autre"] },
      { key: "url", label: "Lien vers le texte", type: "text", full: true },
      { key: "datePublication", label: "Publié le", type: "date" },
      { key: "dateVigueur", label: "En vigueur le", type: "date" },
      { key: "resume", label: "Ce que le texte exige", type: "textarea", full: true },
      { key: "applicable", label: "Applicable à l’entreprise", type: "select", options: ["À évaluer", "Applicable", "Non applicable"], section: "Évaluation" },
      { key: "conformite", label: "Conformité", type: "select", options: ["À évaluer", "Conforme", "Partiellement conforme", "Non conforme", "Sans objet"] },
      { key: "preuve", label: "Preuve de conformité", type: "textarea", full: true, hint: "Document, enregistrement, contrôle" },
      { key: "responsable", label: "Responsable", type: "text", suggest: "personnes" },
      { key: "prochaineEvaluation", label: "Prochaine évaluation", type: "date" },
      { key: "commentaires", label: "Commentaires", type: "textarea", full: true },
    ],
    columns: ["titre", "theme", "applicable", "conformite", "prochaineEvaluation"],
    defaultSort: { key: "prochaineEvaluation", dir: "asc" },
  },
};


export const MODULE_ORDER: ModuleKey[] = [
  "stopwork", "signalements", "evenements", "interventions",
  "risques", "prevention", "expositions", "constats", "actions", "exigences", "documents", "equipements", "stock",
  "sites", "vehicules", "echeances", "personnes", "societes", "prestataires",
];

export const COLUMN_LABELS: Record<string, string> = { score: "Score", alerte: "Alerte", criticite: "Criticité", famille: "Famille" };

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

/** Criticité d’un constat : gravité potentielle (ou réelle) × probabilité. */
export function criticite(c: { graviteReelle?: unknown; gravitePotentielle?: unknown; probabilite?: unknown }) {
  const g = Number(c.gravitePotentielle ?? c.graviteReelle ?? 0) || 0;
  return g * (Number(c.probabilite ?? 0) || 0);
}
