// Contrôles pétroliers de l’auditeur, repris des fiches Excel fournies :
// EN-LOG 003 (Safe to Load), EN-LOG 013 v4 (audit opérationnel), EN-LOG 019 (Safe to Operate).
// Les textes imprimés sur les fiches sont repris tels quels ; ils se modifient dans l’éditeur de grilles.
import type { Champ, GrilleInput, Item, Section, Structure } from "./grilles";
import { STO } from "./bibliotheque-sto";

type Modele = GrilleInput & { modele: string; description: string };

/** Identifiants stables, propres à chaque fiche. */
function compteur(prefixe: string) {
  let n = 0;
  const suivant = () => `${prefixe}${String(++n).padStart(3, "0")}`;
  return {
    sec: (titre: string, items: Item[], extra: Partial<Section> = {}): Section => ({ id: suivant(), titre, items, ...extra }),
    it: (libelle: string, extra: Partial<Item> = {}): Item => ({ id: suivant(), libelle, type: "conformite", commentaire: "libre", ...extra }),
  };
}

const CHAUFFEUR: Champ = { id: "chauffeur", libelle: "Chauffeur", type: "texte", obligatoire: true, annuaire: true };
const TRANSPORTEUR: Champ = { id: "transporteur", libelle: "Transporteur", type: "texte", aide: "Laissez vide pour reprendre celui de la fiche véhicule." };
const LIEU: Champ = { id: "lieu", libelle: "Lieu précis", type: "texte", aide: "À remplir si le site n’est pas dans la liste." };

const base = { signature: true, encadrement: true, eliminatoires: [], bareme: [] } satisfies Partial<Structure>;

// ---------- EN-LOG 003 ----------
const stl = compteur("stl");
const p = (repere: string, libelle: string, aide?: string, extra: Partial<Item> = {}) => stl.it(libelle, { repere, aide, ...extra });

const safeToLoad: Modele = {
  modele: "safe-to-load",
  description: "Contrôle du camion citerne avant départ du dépôt, 21 points, véhicule accepté ou refusé.",
  titre: "Safe to Load",
  code: "EN-LOG 003",
  categorie: "Inspection",
  frequence: "Ponctuelle",
  cible: "tracteur_citerne",
  actif: true,
  structure: {
    ...base,
    reponses: ["conforme", "non_conforme"],
    signatureLibelle: "Signature du contrôleur",
    signataires: [
      { id: "chauffeur", libelle: "Signature du chauffeur", moment: "sur_place" },
      { id: "qhse", libelle: "Signature du Responsable QHSE", moment: "apres" },
      { id: "direction", libelle: "Signature de la Direction", moment: "apres" },
    ],
    verdicts: { ok: "Accepté", refus: "Refusé", reserve: "Accepté, dernier chargement" },
    fiche: { modele: "safe_to_load", revision: "20/08/2024 (3)", titre: "SAFE TO LOAD", sousTitre: "CONTRÔLE DES CAMIONS CITERNES AVANT DEPART DU DEPOT" },
    entete: [CHAUFFEUR, TRANSPORTEUR, LIEU],
    sections: [
      stl.sec("Ensemble véhicule", [
        p("1", "Coupe-batterie conforme et opérationnel", "Visible et indiquée. Positions ON et OFF clairement signalées", { surligne: true }),
        p("2", "Plots de mise à la terre", "Non rouillé - sans peinture", { surligne: true }),
        p("3", "Extincteurs (citerne et cabine)", "2 Extincteurs à poudre(6kg) citerne  - 1 Extincteur à poudre (2kg) cabine- Date de validité conforme - scellés"),
        p("4", "Pare-flamme conforme (échappement)", "Non rouillé - EURO 6 exempté"),
        p("5", "Etat des pneus", "Sculptures apparentes sur toute la surface de roulement (min 2 mm)"),
        p("6", "Roues/jantes (fissures; boulons …)", "Présence d'indicateurs de desserrage d'écrous de roue en bonne position"),
        p("7", "Feux de signalisation (phares;stops,clignotants…)", "Doivent être opérationnels -  Protections en bon état"),
        p("8", "Redémarrage / Fonctionnement freinage", "Véhicule doit être capable de démarrer sans assistance extérieure", { surligne: true }),
        p("9", "Visibilté (Rétroviseurs, Vitres, Pare-brise, Essuies glace …)", "R si manque de visibilité flagrante", { sanction: "derniere_chance" }),
        p("10", "Etat général des cablages électriques", "Canalisations électriques isolées et placées sous gaine de protection"),
        p("11", "Ceintures de sécurité", "En bon état - 3 points de fixation - Chauffeur et passagers"),
        p("12", "Echelle; Passerelle; Rambarde", "En bon état - bonne fixation - passerelle non glissante"),
        p("13", "Contrôle Technique", "Document en conformité (les flexibles (contrôle hydraulique 1/an et contrôle de continuité électrique 1/an), sondes (1/an), épreuve d’étanchéité (1/3 ans), épreuve hydraulique (1/6 ans), jaugeage (1/6 ans)"),
        p("14", "Soudure fissures sur citerne", "Pas de présence de fissure sur citerne", { surligne: true }),
        p("15", "N° d'urgence", "Visibile sur l'ensemble"),
        p("16", "Fuite d'air", "Absence de fuite d'air (Bruit à l'arrêt en dessous du véhicule)"),
        p("17", "Kit d'intervention anti-pollution", "Absorbant, récipient, pelle", { surligne: true }),
      ]),
      stl.sec("Conducteur", [
        // La fiche d’origine numérote deux fois 17 : conservé en attendant la correction du document.
        p("17", "Permis / FCO / ADR"),
        p("18", "EPI du chauffeur (casque, chaussures, vêtements anti-stat., gants)", undefined, { surligne: true }),
        p("19", "Prise du camion matin"),
        p("20", "Consigne de sécurité ADR"),
      ]),
    ],
  },
};

// ---------- EN-LOG 013 v4 ----------
const aud = compteur("aud");
const a = (libelle: string, precision?: string, repere?: string) => aud.it(libelle, { precision, repere });

const auditOperationnel: Modele = {
  modele: "audit-operationnel-carburant",
  description: "Chargement, dépotage, documents et itinéraire, 40 points avec les règles d’or.",
  titre: "Audit opérationnel transport carburant",
  code: "EN-LOG 013",
  categorie: "Audit",
  frequence: "Ponctuelle",
  cible: "tracteur_citerne",
  actif: true,
  structure: {
    ...base,
    reponses: ["conforme", "non_conforme", "sans_objet"],
    signatureLibelle: "Signature de l'auditeur",
    signataires: [
      { id: "chauffeur", libelle: "Signature du Chauffeur", moment: "sur_place" },
      { id: "hse", libelle: "Signature du Responsable HSE", moment: "apres" },
    ],
    fiche: { modele: "audit", revision: "15/10/2025 (4)", titre: "Audit opérationnel transport carburant" },
    entete: [CHAUFFEUR, { id: "audit", libelle: "Audit", type: "choix", options: ["inopiné", "prévenu"], obligatoire: true }, TRANSPORTEUR, LIEU],
    sections: [
      aud.sec("Chargement à la SRPP", [
        a("Port complet des EPI réglementaires (casque jugulaire 4 points, lunettes, gants, chaussures, veste manches longues et pantalon ATEX)", "Vérification visuelle à l’entrée de la zone", "RO 4"),
        a("Respect du plan et de la zone de chargement", "Aucun stationnement hors zone délimitée", "RO 2"),
        a("Respect de la procédure de chargement (ouverture des cuves les unes après les autres, branchement...)", "Une seule cuve ouverte à la fois", "RO 5"),
        a("Vérification du bon de chargement (quantité, produit, citerne)", "Concordance documents / produit", "RO 5"),
      ]),
      aud.sec("Arrivée camion chez le client", [
        a("Aide d'une personne sur site à l'arrivée du camion", "Guidage assuré par le réceptionnaire", "RO 1"),
        a("Respect du plan de circulation interne", "Vitesse, trajectoire, zones piétonnes", "RO 2"),
        a("Zone d’accueil dégagée et sécurisée", "Aucun obstacle ni autre véhicule", "RO 12"),
        a("Cabine fermée, frein à main serré", "Clé retirée pendant opération", "RO 1"),
        a("Communication chauffeur / réceptionnaire avant dépotage", "Présence confirmée et contact établi", "RO 1"),
      ]),
      aud.sec("Réception – Préparation du Dépotage", [
        a("Présence du réceptionnaire formé", "EPI conformes", "RO 1"),
        a("Présence et positionnement des cônes", "Cônes installés avant dépotage", "RO 12"),
        a("2 panneaux de signalisation \"Interdiction de fumer/téléphoner\" visibles", "Contrôle visuel à l’entrée", "RO 11"),
        a("Livraison conforme (BL + FACTURE + Ticket de chargement)", "Vérification documentaire", "RO 5"),
        a("Présence scellés (sur barre ou chaque vannes)", "Aucune altération visible", "RO 7"),
        a("Zone de réception propre, dégagée et éclairée", "Inspection visuelle complète", "RO 12"),
      ]),
      aud.sec("Dépotage – Opération à risque", [
        a("EPI chauffeur : (casque jugulaire 4 points, lunettes, gants, chaussures, veste manches longues et pantalon ATEX)", "Port observé", "RO 4"),
        a("EPI pour Réceptionnaire si dans la zone de dépotage", "Vérification visuelle", "RO 4"),
        a("3 flexibles maximum + flexible récupération vapeur", "Conforme ADR 8.2.3", "RO 6"),
        a("Mise à la terre branchée et en bon état", "Test continuité validé", "RO 7"),
        a("Présence d’une cale de roue avant dépotage", "Vérifiée", "RO 4"),
        a("Absence de fuite / d’odeur anormale", "Observation continue", "RO 3"),
        a("Présence de 2 extincteur au niveau de la zone de dépotage", "Accessibles et à jour", "RO 11"),
        a("Respect de la séquence d’ouverture / fermeture", "Aucun écart observé", "RO 5"),
        a("Absence de distribution à moins de 3m du dépotage", "Aucun écart observé", "RO 6"),
        a("Communication permanente chauffeur / réceptionnaire", "Contact gestuel maintenu", "RO 1"),
      ]),
      aud.sec("Véhicule et Accessoires", [
        a("Extincteurs Tracteur ou porteur et remorques contrôlés, plombés et valides", "Vérification ADR 8.1.4 – certificat visible sur les appareils", "RO 11"),
        a("Sabrage Magnétique + certificat de jaugeage", "Document disponible dans la cabine", "RO 7"),
        a("Équipement ADR complet (absorbants, gants, lampe ATEX, triangle, trousse de secours, cônes)", "Conformité au chapitre ADR 8.1.5", "RO 11"),
        a("Présence et conformité des plaques ADR (panneaux orange + code ONU / danger) et numéro d'urgence", "Vérifier lisibilité des plaques (n° ONU, code danger, symbole “inflammable” visible et non déformé).", "RO 7"),
        a("Flexibles et joints en bon état, sans fissures ni suintement", "Vérification visuelle", "RO 4"),
        a("Pneus, réservoirs, absence de fuite d’air / carburant", "Inspection visuelle + écoute", "RO 2"),
        a("Présence d’eau ou trousse de lavage d’urgence", "Dispositif fonctionnel et accessible", "RO 8"),
      ]),
      aud.sec("Documents et conformité réglementaire", [
        a("Chauffeur : validité Permis, FCO, ADR (Attestation de présence en formation est non conforme)", "Vérifiés par l’auditeur", "RO 5"),
        a("Véhicule : Carte Grise, Assurance, Attestation d'Agrément TMD, Attestation de citerne, Certificat de jaugeage", "Documents à jour", "RO 5"),
        a("Manuel chauffeur + livret comportemental", "Présent dans cabine ou QFILE", "RO 3"),
        a("Présence des Consignes de Sécurité ADR / fiches de données sécurité", "À bord du véhicule", "RO 5"),
      ]),
      aud.sec("Départ du véhicule du site", [
        a("Aide d'une personne sur site en cas de manœuvre", "Guidage effectué", "RO 1"),
        a("Inspection visuelle finale du camion (fuites, propreté)", "Conforme avant départ", "RO 12"),
      ]),
      aud.sec("Itinéraire", [a("Vérifier via la géolocalisation le bon itinéraire emprunté par le chauffeur"), a("Respect du code de la route")]),
    ],
  },
};

// ---------- EN-LOG 019 ----------
const NOUVEAU = "Nouveau véhicule ou inspection des 15 ans";
const RENOUVELLEMENT = "Renouvellement (6 mois)";

function safeToOperate(cle: keyof typeof STO, objet: string, titre: string, typesVehicule: string[], compteurKm: boolean): Modele {
  const c = compteur(`sto${cle[0]}`);
  const sections = STO[cle].map((s) =>
    c.sec(
      s.titre,
      s.lignes.map(([repere, libelle, aide, precision, fige]) => c.it(libelle, { repere, aide: aide || undefined, precision: precision || undefined, fige })),
      s.titre.startsWith("Section F") ? { siEntete: { champ: "inspection", valeur: NOUVEAU } } : {},
    ),
  );
  const nb = sections.reduce((t, s) => t + s.items.filter((i) => !i.fige).length, 0);
  return {
    modele: `safe-to-operate-${cle}`,
    description: `Inspection tous les 6 mois, jusqu’à ${nb} points, réussi ou échoué.`,
    titre: `Safe to Operate, ${objet}`,
    code: "EN-LOG 019",
    categorie: "Inspection",
    frequence: "Semestrielle",
    cible: "vehicule",
    actif: true,
    structure: {
      ...base,
      reponses: ["conforme", "non_conforme", "sans_objet"],
      signatureLibelle: "Signature de l’inspecteur",
      typesVehicule,
      verdicts: { ok: "Réussi", refus: "Échoué" },
      fiche: { modele: "safe_to_operate", titre, sousTitre: `${objet} tous les 6 mois` },
      entete: [
        { id: "inspection", libelle: "Type d’inspection", type: "choix", options: [RENOUVELLEMENT, NOUVEAU], obligatoire: true },
        ...(compteurKm ? [{ id: "compteur", libelle: "Relevé du compteur kilométrique", type: "nombre", obligatoire: true } satisfies Champ] : []),
        { id: "depot", libelle: "OU / Dépôt", type: "texte", aide: "« REUNION » si vous laissez vide, comme sur la fiche." },
        TRANSPORTEUR,
      ],
      sections,
    },
  };
}

export const FICHES_PETROLE: Modele[] = [
  safeToLoad,
  auditOperationnel,
  safeToOperate("tracteur", "tracteur", "Truck Tractor - Safe-to-Operate Checklist", ["Tracteur"], true),
  safeToOperate("porteur", "porteur citerne", "Rigid - Safe To Operate Checklist", ["Porteur"], true),
  safeToOperate("citerne", "citerne", "tanker - Safe To Operate Checklist", ["Citerne", "Semi-remorque"], false),
];
