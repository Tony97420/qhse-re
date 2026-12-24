// Données de démonstration pour le développement et les tests.
// Usage : npm run db:seed (refuse de tourner si une entreprise existe déjà, sauf SEED_FORCE=1).
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { hashPassword } from "better-auth/crypto";
import { BIBLIOTHEQUE } from "../src/lib/bibliotheque";
import { FICHES_PETROLE } from "../src/lib/bibliotheque-petrole";
import { EXIGENCES_DE_BASE } from "../src/lib/veille-base";

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
const day = (n: number) => { const d = new Date(); return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate() + n)); };

export const DEMO_PASSWORD = "demo-qhse-2026";
export const DEMO_USERS = [
  { email: "admin@demo.qhse.re", name: "Alice Admin", role: "admin" },
  { email: "animateur@demo.qhse.re", name: "Bruno Animateur", role: "animateur" },
  { email: "manager@demo.qhse.re", name: "Chloé Manager", role: "manager" },
  { email: "logisticien@demo.qhse.re", name: "Laure Logistique", role: "logisticien" },
  { email: "salarie@demo.qhse.re", name: "David Salarié", role: "salarie" },
];

async function compteDemo(orgId: string, u: (typeof DEMO_USERS)[number], hash: string) {
  const id = crypto.randomUUID();
  await prisma.user.create({ data: { id, email: u.email, name: u.name, emailVerified: true } });
  await prisma.account.create({ data: { id: crypto.randomUUID(), userId: id, accountId: id, providerId: "credential", password: hash } });
  await prisma.member.create({ data: { id: crypto.randomUUID(), organizationId: orgId, userId: id, role: u.role, createdAt: new Date() } });
}

async function main() {
  if ((await prisma.organization.count()) > 0 && !process.env.SEED_FORCE) {
    // Préversion déjà installée : on ajoute seulement les exemples des nouveaux modules aux entreprises démo.
    for (const org of await prisma.organization.findMany({ where: { slug: { startsWith: "demo-" } } })) await complements(org.id);
    console.log("Une entreprise existe déjà : exemples complétés pour les entreprises démo.");
    return;
  }
  const org = await prisma.organization.create({ data: { id: crypto.randomUUID(), name: "Entreprise démo", slug: `demo-${Date.now()}`, createdAt: new Date() } });
  const hash = await hashPassword(DEMO_PASSWORD);
  for (const u of DEMO_USERS) await compteDemo(org.id, u, hash);
  const o = { organizationId: org.id };
  await prisma.risque.createMany({ data: [
    { ...o, unite: "Atelier découpe", danger: "Machines", situation: "Accès à la lame lors du changement d’outil", gravite: 4, probabilite: 3, mesures: "Carter, consignation", responsable: "Chef d’atelier", revision: day(40) },
    { ...o, unite: "Magasin", danger: "Manutention", situation: "Port de cartons de plus de 20 kg", gravite: 3, probabilite: 3, mesures: "Transpalette disponible", responsable: "Resp. logistique", revision: day(12) },
    { ...o, unite: "Bureaux", danger: "Travail sur écran", situation: "Postes mal réglés", gravite: 2, probabilite: 2, mesures: "Sièges réglables", responsable: "RH", revision: day(120) },
    { ...o, unite: "Laboratoire", danger: "Risque chimique", situation: "Transvasement de solvants", gravite: 3, probabilite: 2, mesures: "Sorbonne, gants nitrile", responsable: "Resp. labo", revision: day(-5) },
  ] });
  await prisma.signalement.createMany({ data: [
    { ...o, date: day(-2), lieu: "Quai de chargement", auteur: "David Salarié", description: "Plaque de quai fissurée, risque de chute de transpalette", gravite: "Élevée", statut: "Nouveau" },
    { ...o, date: day(-6), lieu: "Couloir B", auteur: "Chloé Manager", description: "Câble au sol en travers du passage", gravite: "Moyenne", statut: "Traité" },
  ] });
  await prisma.evenement.createMany({ data: [
    { ...o, date: day(-34), type: "Accident du travail", victime: "Magasinier", lieu: "Magasin", description: "Douleur lombaire après levée de carton", lesion: "Lumbago", joursArret: 3, causes: "Charge non signalée, pas d’aide à la manutention à proximité", statut: "Analysé" },
    { ...o, date: day(-9), type: "Presqu’accident", victime: "Cariste", lieu: "Allée 4", description: "Chute d’un colis depuis le 3e niveau du rack", statut: "À analyser" },
  ] });
  await prisma.action.createMany({ data: [
    { ...o, titre: "Remplacer la plaque de quai n°2", origine: "Situation dangereuse", responsable: "Maintenance", echeance: day(7), priorite: "Haute", statut: "En cours" },
    { ...o, titre: "Former les magasiniers aux gestes et postures", origine: "Accident", responsable: "RH", echeance: day(-3), priorite: "Normale", statut: "À faire" },
    { ...o, titre: "Installer un interverrouillage sur la scie", origine: "DUER", responsable: "Chef d’atelier", echeance: day(25), priorite: "Haute", statut: "À faire" },
    { ...o, titre: "Rédiger le mode opératoire de transvasement", origine: "DUER", responsable: "Resp. labo", echeance: day(-20), priorite: "Normale", statut: "Clôturée" },
  ] });
  await prisma.document.createMany({ data: [
    { ...o, type: "Procédure", processus: "QHSE", code: "PR-QHS-001", titre: "Gestion des situations dangereuses", version: "B", statut: "Diffusé", redacteur: "Bruno Animateur", verificateur: "Chloé Manager", approbateur: "Alice Admin", dateApplication: day(-60) },
    { ...o, type: "Instruction", processus: "Production", code: "IT-PRO-001", titre: "Changement de lame en sécurité", version: "A", statut: "Vérification", redacteur: "Chef d’atelier", verificateur: "Bruno Animateur", approbateur: "Alice Admin" },
  ] });
  await prisma.equipement.createMany({ data: [
    { ...o, nom: "Chariot élévateur 2", reference: "CE-002", emplacement: "Magasin", finGarantie: day(200), prochaineMaintenance: day(18), etat: "En service" },
    { ...o, nom: "Balance de précision", reference: "BAL-07", emplacement: "Laboratoire", prochaineMaintenance: day(90), prochaineMetrologie: day(-4), etat: "En service" },
  ] });
  await prisma.article.createMany({ data: [
    { ...o, article: "Gants nitrile taille M", categorie: "EPI", lot: "L2409", quantite: 40, seuil: 50, peremption: day(300), emplacement: "Armoire EPI" },
    { ...o, article: "Solution de rinçage oculaire", categorie: "Premiers secours", lot: "R118", quantite: 6, seuil: 2, peremption: day(20), emplacement: "Trousse atelier" },
  ] });
  await prisma.planPrevention.create({ data: { ...o, entreprise: "Nettoyage industriel", intervention: "Nettoyage des fosses", lieu: "Atelier découpe", visite: day(2), debut: day(5), fin: day(6), risques: "Co-activité avec la production, espace confiné", mesures: "Arrêt de la ligne, détecteur 4 gaz, surveillant", statut: "Signé" } });
  await prisma.exposition.create({ data: { ...o, salarie: "Technicien de laboratoire", poste: "Analyses", famille: "Chimique", agent: "Acétone", frequence: "2 h par jour", debut: day(-400), protection: "Sorbonne, gants nitrile" } });
  // Étape 1 : référentiel terrain, grilles de la bibliothèque, stop work.
  const depot = await prisma.site.create({ data: { ...o, nom: "Dépôt du Port", type: "Dépôt", adresse: "Zone portuaire", responsable: "Chloé Manager", statut: "Actif" } });
  await prisma.site.create({ data: { ...o, nom: "Station Saint-Denis Centre", type: "Station-service", adresse: "Boulevard Sud", statut: "Actif" } });
  const sous = await prisma.prestataire.create({ data: { ...o, nom: "Transports Océan", type: "Transporteur", contact: "Responsable exploitation", statut: "Actif" } });
  await prisma.prestataire.create({ data: { ...o, nom: "Pétrolier partenaire", type: "Donneur d’ordre", statut: "Actif" } });
  await prisma.vehicule.createMany({ data: [
    { ...o, immatriculation: "GA-101-AA", type: "Tracteur", marque: "Renault T 480", siteId: depot.id, etat: "En service" },
    { ...o, immatriculation: "GA-102-AB", type: "Tracteur", marque: "Volvo FH", siteId: depot.id, etat: "En service" },
    { ...o, immatriculation: "CT-201-BA", type: "Citerne", marque: "Magyar 38 000 L", siteId: depot.id, flexibles: "Oui", attelage: "Oui", etat: "En service" },
    { ...o, immatriculation: "CT-202-BB", type: "Citerne", marque: "Trailor 32 000 L", siteId: depot.id, flexibles: "Non", attelage: "Oui", etat: "En service" },
    { ...o, immatriculation: "PO-301-CA", type: "Porteur", marque: "Scania aviation", siteId: depot.id, flexibles: "Oui", attelage: "Non", etat: "En service" },
    { ...o, immatriculation: "GA-150-OC", type: "Tracteur", marque: "DAF XF", prestataireId: sous.id, etat: "En service" },
  ] });
  for (const m of BIBLIOTHEQUE) {
    await prisma.grille.create({ data: { ...o, titre: m.titre, code: m.code, categorie: m.categorie, frequence: m.frequence, cible: m.cible, actif: m.actif, modele: m.modele, structure: m.structure } });
  }
  await prisma.stopWork.create({ data: { ...o, date: day(0), heure: "07:42", lieu: "Station Saint-Denis Centre", motif: "Zone de dépotage non conforme", description: "Véhicules garés sur l’aire de dépotage, impossible de baliser.", declarant: "David Salarié", statut: "Arrêt en cours" } });
  await prisma.intervention.create({ data: { ...o, date: day(-1), urgence: "Moyenne", description: "Voyant ABS allumé par intermittence", localisation: "Dépôt du Port", demandeur: "David Salarié", statut: "Nouvelle" } });
  await complements(org.id);
  console.log(`Entreprise démo créée. Comptes : ${DEMO_USERS.map((u) => u.email).join(", ")} / ${DEMO_PASSWORD}`);
}

/** Exemples du plan d’actions (constats) et de la veille réglementaire. Ne fait rien s’ils existent déjà. */
async function complements(orgId: string) {
  await societesEtParc(orgId);
  await diffusionExemple(orgId);
  await planningExemple(orgId);
  if ((await prisma.constat.count({ where: { organizationId: orgId } })) > 0) return;
  const o = { organizationId: orgId };
  const an = new Date().getFullYear();
  const client = await prisma.prestataire.findFirst({ where: { ...o, type: "Donneur d’ordre" } });
  const site = await prisma.site.findFirst({ where: { ...o, type: "Station-service" } });
  const tracteur = await prisma.vehicule.findFirst({ where: { ...o, type: "Tracteur" }, orderBy: { immatriculation: "asc" } });
  const stop = await prisma.stopWork.findFirst({ where: o });
  const c1 = await prisma.constat.create({ data: { ...o, numero: `${an}-0001`, date: day(-12), categorie: "Tournée sécurité", typeControle: "Tournée sûreté sécurité mensuelle", siteId: site?.id, clientId: client?.id, lieu: "Aire de dépotage", declarant: "Bruno Animateur", description: "Extincteur de l’aire de dépotage non vérifié depuis plus d’un an, plombage absent.", graviteReelle: 1, gravitePotentielle: 4, probabilite: 2, impacts: "Sécurité, Réglementaire", causesImmediates: "Contrôle annuel non planifié", causesProfondes: "Pas de suivi des vérifications périodiques sur ce site", statut: "En traitement" } });
  const c2 = await prisma.constat.create({ data: { ...o, numero: `${an}-0002`, date: day(-30), categorie: "Fiche incident", typeEvenement: "Déversement", vehiculeId: tracteur?.id, clientId: client?.id, lieu: "Station Saint-Denis Centre", declarant: "David Salarié", description: "Égouttures de gazole au débranchement du flexible, environ 2 litres, absorbées.", graviteReelle: 2, gravitePotentielle: 3, probabilite: 3, impacts: "Environnement, Image", analyse: "Flexible vidangé trop tôt", causesImmediates: "Vanne de pied fermée après le débranchement", causesProfondes: "Mode opératoire de dépotage pas affiché en cabine", consequences: "Absorbant utilisé, pas de pollution du réseau", statut: "Clôturé", dateCloture: day(-8), cloturePar: "Bruno Animateur" } });
  if (stop) await prisma.constat.create({ data: { ...o, numero: `${an}-0003`, date: stop.date ?? day(0), heure: stop.heure, categorie: "Stop work", lieu: stop.lieu, declarant: stop.declarant, description: `${stop.motif} : ${stop.description ?? ""}`, statut: "Ouvert", sourceModule: "stopwork", sourceId: stop.id } });
  await prisma.constat.create({ data: { ...o, numero: `${an}-0004`, date: day(-5), categorie: "Toolbox", rattrapage: "Oui", declarant: "Bruno Animateur", description: "Toolbox « Dépotage en station » : 6 conducteurs présents, aucun écart.", statut: "Clôturé", dateCloture: day(-5) } });
  await prisma.action.createMany({ data: [
    { ...o, constatId: c1.id, type: "Corrective", titre: "Faire vérifier et plomber l’extincteur de l’aire de dépotage", origine: "Contrôle", responsable: "Chloé Manager", echeance: day(-2), priorite: "Haute", statut: "En cours" },
    { ...o, constatId: c1.id, type: "Préventive", titre: "Ajouter les vérifications périodiques de chaque site au planning QHSE", origine: "Contrôle", responsable: "Bruno Animateur", echeance: day(20), priorite: "Normale", statut: "À faire" },
    { ...o, constatId: c2.id, type: "Corrective", titre: "Rappeler la séquence de fermeture des vannes aux conducteurs", origine: "Accident", responsable: "Bruno Animateur", echeance: day(-20), priorite: "Normale", statut: "Clôturée", dateCloture: day(-22), cloturePar: "Bruno Animateur", dateVerification: day(-1), resultat: "Toolbox faite le 3 du mois" },
    { ...o, constatId: c2.id, type: "Préventive", titre: "Afficher le mode opératoire de dépotage dans chaque cabine", origine: "Accident", responsable: "Chloé Manager", echeance: day(-10), priorite: "Normale", statut: "Clôturée", dateCloture: day(-8), cloturePar: "Chloé Manager", dateVerification: day(22), actionClient: "Le client rappelle l’interdiction de stationner sur l’aire de dépotage" },
  ] });
  if ((await prisma.exigence.count({ where: o })) === 0) {
    for (const [i, e] of EXIGENCES_DE_BASE.entries()) {
      await prisma.exigence.create({ data: { ...o, ...e, applicable: i < 6 ? "Applicable" : "À évaluer", conformite: i === 4 ? "Partiellement conforme" : i < 4 ? "Conforme" : "À évaluer", prochaineEvaluation: day(i === 4 ? -3 : 60 + i * 10), responsable: "Bruno Animateur" } });
    }
  }
}

/** Exemples fictifs : sociétés du groupe, annuaire, échéances du parc, grilles ajoutées depuis. */
async function societesEtParc(orgId: string) {
  const o = { organizationId: orgId };
  const deja = new Set((await prisma.grille.findMany({ where: { ...o, modele: { not: null } }, select: { modele: true } })).map((g) => g.modele));
  for (const m of BIBLIOTHEQUE.filter((x) => !deja.has(x.modele))) {
    await prisma.grille.create({ data: { ...o, titre: m.titre, code: m.code, categorie: m.categorie, frequence: m.frequence, cible: m.cible, actif: m.actif, modele: m.modele, structure: m.structure } });
  }
  // Numéro fictif (tranche réservée aux fictions) : proposé au chauffeur qui signale un défaut sans réseau.
  const contact = { email: "manager@demo.qhse.re", telephone: "06 39 98 00 12" };
  await prisma.personne.updateMany({ where: { ...o, nom: "Chloé Manager", telephone: null }, data: contact });
  // Fiches pétrolières encore en mise au point : remises à jour tant que personne ne les a modifiées (version 1).
  for (const m of FICHES_PETROLE)
    await prisma.grille.updateMany({ where: { ...o, modele: m.modele, version: 1 }, data: { titre: m.titre, categorie: m.categorie, structure: m.structure } });
  if ((await prisma.societe.count({ where: o })) > 0) return;
  await prisma.societe.create({ data: { ...o, nom: "Groupe Démo", code: "GD", type: "Groupe", statut: "Active" } });
  const transports = await prisma.societe.create({ data: { ...o, nom: "Transports Démo", code: "TD", type: "Filiale", statut: "Active" } });
  const levage = await prisma.societe.create({ data: { ...o, nom: "Levage Démo", code: "LD", type: "Filiale", statut: "Active" } });
  await prisma.vehicule.updateMany({ where: o, data: { societeId: transports.id } });
  await prisma.site.updateMany({ where: o, data: { societeId: transports.id } });
  await prisma.constat.updateMany({ where: o, data: { societeId: transports.id } });
  await prisma.personne.createMany({ data: [
    { ...o, nom: "Bruno Animateur", societeId: transports.id, service: "QHSE", fonction: "Animateur QHSE", statut: "Actif" },
    { ...o, nom: "Chloé Manager", ...contact, societeId: transports.id, service: "Exploitation", fonction: "Responsable d’exploitation", statut: "Actif" },
    { ...o, nom: "David Salarié", societeId: transports.id, service: "ADR/TMD", fonction: "Conducteur citerne", statut: "Actif" },
    { ...o, nom: "Émilie Atelier", societeId: transports.id, service: "Maintenance", fonction: "Cheffe d’atelier", statut: "Actif" },
    { ...o, nom: "Farid Levage", societeId: levage.id, service: "Levage", fonction: "Grutier", statut: "Actif" },
  ] });
  const grue = await prisma.vehicule.create({ data: { ...o, immatriculation: "GR-401-LD", codeParc: "000401", type: "Porteur", categorie: "Grue", marque: "Liebherr", societeId: levage.id, etat: "En service", dateCT: day(45) } });
  const parImmat = new Map((await prisma.vehicule.findMany({ where: o, select: { id: true, immatriculation: true } })).map((v) => [v.immatriculation, v.id]));
  const v = (i: string) => parImmat.get(i);
  const ech = [
    { immat: "GA-101-AA", nature: "Visite technique", d: 18, statut: "RDV pris", rdv: 15 },
    { immat: "GA-101-AA", nature: "Contrôle du limiteur de vitesse", d: -4, statut: "À planifier" },
    { immat: "GA-102-AB", nature: "Chronotachygraphe", d: 9, statut: "À planifier" },
    { immat: "CT-201-BA", nature: "Épreuve ou inspection de citerne (ADR)", d: 75, statut: "À planifier" },
    { immat: "CT-202-BB", nature: "Contrôle périodique des extincteurs", d: 26, statut: "À planifier" },
  ];
  for (const e of ech) {
    const id = v(e.immat);
    if (id) await prisma.echeance.create({ data: { ...o, vehiculeId: id, nature: e.nature, dateLimite: day(e.d), statut: e.statut, rdvDate: e.rdv ? day(e.rdv) : null, operateur: e.nature === "Visite technique" ? "Centre de contrôle poids lourds" : null } });
  }
  await prisma.echeance.create({ data: { ...o, vehiculeId: grue.id, nature: "VGP (vérification générale périodique)", dateLimite: day(12), statut: "À planifier", operateur: "Organisme agréé" } });
}

/** PDF d’une page, écrit à la main pour ne dépendre d’aucune bibliothèque. */
function pdfExemple(lignes: string[]) {
  const latin = (t: string) => t.replace(/’/g, "'").replace(/[\\()]/g, "\\$&");
  const texte = `BT /F1 13 Tf 60 780 Td 22 TL ${lignes.map((l) => `(${latin(l)}) Tj T*`).join(" ")} ET`;
  const objets = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${texte.length} >>\nstream\n${texte}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
  ];
  let pdf = "%PDF-1.4\n";
  const debuts = objets.map((o, i) => { const d = pdf.length; pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; return d; });
  const xref = pdf.length;
  pdf += `xref\n0 ${objets.length + 1}\n0000000000 65535 f \n${debuts.map((d) => `${String(d).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objets.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Uint8Array(Buffer.from(pdf, "latin1"));
}

/** Exemple fictif de document envoyé aux salariés. */
async function diffusionExemple(orgId: string) {
  const o = { organizationId: orgId };
  if ((await prisma.diffusion.count({ where: o })) > 0) return;
  const membres = await prisma.member.findMany({ where: o, select: { userId: true, role: true, user: { select: { name: true } } } });
  const dest = membres.filter((m) => m.role === "salarie" || m.role === "manager");
  if (dest.length === 0) return;
  const contenu = pdfExemple(["PROTOCOLE DE SÉCURITÉ (exemple fictif)", "Chargement et déchargement, Station Saint-Denis Centre", "", "1. Se présenter au responsable du site.", "2. Baliser la zone et caler le véhicule.", "3. Porter casque, gilet, gants et chaussures de sécurité.", "4. Ne pas fumer, ne pas téléphoner dans la zone.", "5. Signaler tout incident sans délai."]);
  const nom = "Protocole de sécurité - exemple.pdf";
  const f = await prisma.fichier.create({ data: { ...o, nom, typeMime: "application/pdf", taille: contenu.length, contenu } });
  await prisma.diffusion.create({ data: {
    ...o, titre: "Protocole de sécurité : Station Saint-Denis Centre", categorie: "Protocole de sécurité", auteurNom: "Bruno Animateur", dateLimite: day(3),
    message: "À lire avant toute livraison sur ce site.",
    fichiers: { create: { ...o, fichierId: f.id, nom, taille: contenu.length } },
    destinataires: { create: dest.map((m) => ({ ...o, userId: m.userId, nom: m.user.name })) },
  } });
}

/** Compte logisticien et planning fictif du jour et du lendemain. */
async function planningExemple(orgId: string) {
  const o = { organizationId: orgId };
  const logisticien = DEMO_USERS.find((u) => u.role === "logisticien")!;
  if (!(await prisma.user.findUnique({ where: { email: logisticien.email } }))) await compteDemo(orgId, logisticien, await hashPassword(DEMO_PASSWORD));
  await responsablesExemple(orgId);
  const david = await prisma.member.findFirst({ where: { ...o, user: { email: "salarie@demo.qhse.re" } }, select: { userId: true } });
  const base = { ...o, section: "ADR" };
  // Préversion : deux semaines d’avance à chaque mise en ligne, pour pouvoir essayer « Avant le départ » tous les jours.
  for (let n = 0; n < (process.env.VERCEL ? 14 : 2); n++) {
    if ((await prisma.planningLigne.count({ where: { ...o, date: day(n) } })) > 0) continue;
    await prisma.planningLigne.createMany({ data: [
      { ...base, date: day(n), ordre: 0, activite: "Carburants", nom: "SALARIÉ D", userId: david?.userId, creneau: "Matin", horaire: "05:30", vehicule: "GA-101-AA", remorque: "CT-201-BA", mission: "Station Saint-Denis Centre, puis dépôt du Port", voyages: "2" },
      { ...base, date: day(n), ordre: 1, activite: "Carburants", nom: "EXEMPLE P", creneau: "Après-midi", horaire: "12:30", vehicule: "GA-101-AA", remorque: "CT-201-BA", mission: "Station Saint-Denis Centre", voyages: "1" },
      { ...base, date: day(n), ordre: 2, activite: "Aviation", vehicule: "PO-301-CA", mission: "Avitaillement, chauffeur à désigner", client: "Pétrolier partenaire" },
      { ...base, date: day(n), ordre: 3, activite: "Carburants", nom: "SALARIÉ D", userId: david?.userId, creneau: "Nuit", horaire: "22:00", vehicule: "GA-102-AB", remorque: "CT-202-BB", mission: "Livraison de nuit à Saint-Pierre" },
    ] });
  }
}

/** Alice et Chloé lisent l’humeur des chauffeurs ; Bruno, animateur, ne la voit pas. */
async function responsablesExemple(orgId: string) {
  const o = { organizationId: orgId };
  if ((await prisma.responsableDepart.count({ where: o })) > 0 || (await prisma.humeur.count({ where: o })) > 0) return;
  const designes = await prisma.member.findMany({ where: { ...o, user: { email: { in: ["admin@demo.qhse.re", "manager@demo.qhse.re"] } } }, select: { userId: true } });
  await prisma.responsableDepart.createMany({ data: designes.map((m) => ({ ...o, userId: m.userId })) });
}

main().finally(() => prisma.$disconnect());
