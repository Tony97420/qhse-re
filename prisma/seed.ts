// Données de démonstration pour le développement et les tests.
// Usage : npm run db:seed (refuse de tourner si une entreprise existe déjà, sauf SEED_FORCE=1).
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { hashPassword } from "better-auth/crypto";

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
const day = (n: number) => { const d = new Date(); return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate() + n)); };

export const DEMO_PASSWORD = "demo-qhse-2026";
export const DEMO_USERS = [
  { email: "admin@demo.qhse.re", name: "Alice Admin", role: "admin" },
  { email: "animateur@demo.qhse.re", name: "Bruno Animateur", role: "animateur" },
  { email: "manager@demo.qhse.re", name: "Chloé Manager", role: "manager" },
  { email: "salarie@demo.qhse.re", name: "David Salarié", role: "salarie" },
];

async function main() {
  if ((await prisma.organization.count()) > 0 && !process.env.SEED_FORCE) {
    console.log("Une entreprise existe déjà : rien à faire.");
    return;
  }
  const org = await prisma.organization.create({ data: { id: crypto.randomUUID(), name: "Entreprise démo", slug: `demo-${Date.now()}`, createdAt: new Date() } });
  const hash = await hashPassword(DEMO_PASSWORD);
  for (const u of DEMO_USERS) {
    const id = crypto.randomUUID();
    await prisma.user.create({ data: { id, email: u.email, name: u.name, emailVerified: true } });
    await prisma.account.create({ data: { id: crypto.randomUUID(), userId: id, accountId: id, providerId: "credential", password: hash } });
    await prisma.member.create({ data: { id: crypto.randomUUID(), organizationId: org.id, userId: id, role: u.role, createdAt: new Date() } });
  }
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
    { ...o, titre: "Rédiger le mode opératoire de transvasement", origine: "DUER", responsable: "Resp. labo", echeance: day(-20), priorite: "Normale", statut: "Fait" },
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
  console.log(`Entreprise démo créée. Comptes : ${DEMO_USERS.map((u) => u.email).join(", ")} / ${DEMO_PASSWORD}`);
}

main().finally(() => prisma.$disconnect());
