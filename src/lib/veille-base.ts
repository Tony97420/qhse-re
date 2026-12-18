// Données de départ de la veille réglementaire (sans dépendance serveur : utilisées aussi par le seed).

export type MotCle = { theme: string; mot: string };

/** Mots-clés suivis par défaut pour un transporteur de produits pétroliers ou un dépôt. */
export const MOTS_CLES_DEFAUT: MotCle[] = [
  { theme: "Transport de matières dangereuses", mot: "marchandises dangereuses" },
  { theme: "Transport routier", mot: "transport routier" },
  { theme: "Transport routier", mot: "temps de conduite" },
  { theme: "Santé et sécurité au travail", mot: "santé et sécurité au travail" },
  { theme: "Santé et sécurité au travail", mot: "risques professionnels" },
  { theme: "Installations classées (ICPE)", mot: "installations classées" },
  { theme: "Installations classées (ICPE)", mot: "liquides inflammables" },
  { theme: "Environnement et déchets", mot: "déchets dangereux" },
  { theme: "Incendie et secours", mot: "sécurité incendie" },
];

/** Registre de départ : textes souvent applicables, à confirmer par l’animateur QHSE. */
export const EXIGENCES_DE_BASE = [
  {
    titre: "Arrêté du 29 mai 2009 relatif aux transports de marchandises dangereuses par voies terrestres (arrêté TMD)",
    theme: "Transport de matières dangereuses",
    source: "Légifrance",
    resume: "Rend l’ADR applicable en France et fixe les dispositions nationales : conseiller à la sécurité, formation, contrôles, signalisation des véhicules.",
  },
  {
    titre: "Accord relatif au transport international des marchandises dangereuses par route (ADR), édition en vigueur",
    theme: "Transport de matières dangereuses",
    source: "ONU (ADR)",
    resume: "Règles techniques de transport des matières dangereuses : classement, emballages et citernes, documents de bord, équipement des véhicules, formation des conducteurs. Nouvelle édition tous les deux ans.",
  },
  {
    titre: "Règlement (CE) n° 561/2006 : temps de conduite et de repos des conducteurs",
    theme: "Transport routier",
    source: "EUR-Lex",
    resume: "Durées maximales de conduite, pauses et repos journaliers et hebdomadaires ; contrôle par chronotachygraphe.",
  },
  {
    titre: "Code des transports : formation initiale et continue des conducteurs (FIMO, FCO)",
    theme: "Transport routier",
    source: "Légifrance",
    resume: "Qualification initiale et formation continue obligatoires des conducteurs de transport routier de marchandises.",
  },
  {
    titre: "Code du travail, articles R4121-1 à R4121-4 : document unique d’évaluation des risques (DUER)",
    theme: "Santé et sécurité au travail",
    source: "Légifrance",
    resume: "Évaluer les risques et les transcrire dans le document unique, le mettre à jour au moins chaque année (entreprises de 11 salariés et plus) et après tout changement important.",
  },
  {
    titre: "Code du travail, articles R4515-1 à R4515-11 : protocole de sécurité pour le chargement et le déchargement",
    theme: "Santé et sécurité au travail",
    source: "Légifrance",
    resume: "Protocole écrit entre l’entreprise d’accueil et le transporteur pour chaque opération de chargement ou de déchargement.",
  },
  {
    titre: "Code du travail, articles R4511-1 et suivants : travaux réalisés par une entreprise extérieure (plan de prévention)",
    theme: "Santé et sécurité au travail",
    source: "Légifrance",
    resume: "Inspection commune préalable et plan de prévention écrit pour les interventions d’entreprises extérieures à risque ou de plus de 400 heures.",
  },
  {
    titre: "Code du travail, article R4228-20 : boissons alcoolisées sur le lieu de travail",
    theme: "Santé et sécurité au travail",
    source: "Légifrance",
    resume: "Encadre l’alcool sur le lieu de travail ; les restrictions et les contrôles d’alcoolémie se prévoient dans le règlement intérieur.",
  },
  {
    titre: "Code de l’environnement, nomenclature des installations classées (rubriques des produits pétroliers et des stations-service)",
    theme: "Installations classées (ICPE)",
    source: "Légifrance",
    resume: "Déclaration, enregistrement ou autorisation selon les quantités stockées ou distribuées ; prescriptions des arrêtés de la rubrique.",
  },
] as const;
