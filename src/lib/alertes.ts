import "server-only";
import { prisma } from "./db";
import { departsSuivis, responsablesDepart, type PriseDePoste } from "./depart";
import { isoDate } from "./format";
import { jourPlanning } from "./planning";
import { envoyerPush } from "./push";

/**
 * Relance des responsables sur leur téléphone. Le premier est prévenu tout de suite, puis toutes les trois minutes
 * on passe au responsable suivant, jusqu’à une réponse.
 */
const DELAI = 3 * 60_000;
/** Une fois tout le monde prévenu, la liste est refaite deux fois. */
const RAPPELS = 2;
/** Un départ oublié depuis plus de deux heures reste à l’écran, mais ne sonne plus. */
const RETARD_MAX = 2 * 3_600_000;

type Ouverte = { cle: string; unique: boolean; texte: string };

/** Identifie l’alerte d’un départ. Un défaut signalé plus tard en ouvre une nouvelle. */
export function cleAlerte(p: PriseDePoste) {
  const dernier = Math.max(0, ...p.defauts.map((d) => d.le.getTime()));
  return [p.etat, p.userId, isoDate(p.date), p.cle, ...(p.etat === "defaut" ? [dernier] : [])].join("|");
}

/** Le texte peut s’afficher sur un écran verrouillé : ni nom, ni humeur, ni message. */
async function alertesOuvertes(orgId: string): Promise<Ouverte[]> {
  const [humeurs, prises] = await Promise.all([
    prisma.humeur.findMany({ where: { organizationId: orgId, date: { gte: jourPlanning(-1) }, niveau: { in: ["moyen", "mal"] }, vuLe: null }, select: { id: true } }),
    departsSuivis(orgId),
  ]);
  const heure = (p: PriseDePoste) => (p.heure ? `, départ ${p.heure}` : "");
  return [
    ...humeurs.map((h) => ({ cle: `message|${h.id}`, unique: false, texte: "Un chauffeur attend votre réponse avant de partir." })),
    ...prises.flatMap((p) => {
      const cle = cleAlerte(p);
      if (p.etat === "defaut") return [{ cle, unique: false, texte: `Défaut signalé sur ${p.vehicule}${heure(p)}. Votre décision est attendue.` }];
      if (p.etat === "retard" && Date.now() - p.limite.getTime() < RETARD_MAX) return [{ cle, unique: false, texte: `${p.vehicule}${heure(p)} : les contrôles ne sont pas terminés.` }];
      if (p.etat === "bientot") return [{ cle, unique: true, texte: `${p.vehicule}${heure(p)} : les contrôles sont encore en cours.` }];
      return [];
    }),
  ];
}

/** Responsables à prévenir l’un après l’autre : ceux qui ont activé les notifications, dans l’ordre d’appel. */
async function suitePrevue(orgId: string) {
  const { liste } = await responsablesDepart(orgId);
  const appareils = new Set((await prisma.abonnementPush.findMany({ where: { organizationId: orgId, userId: { in: liste.map((r) => r.userId) } }, select: { userId: true } })).map((a) => a.userId));
  const joignables = liste.map((r) => r.userId).filter((id) => appareils.has(id));
  return Array.from({ length: 1 + RAPPELS }, () => joignables).flat();
}

/** Ouvre, relance et ferme les alertes d’une entreprise. Peut être appelé aussi souvent qu’on veut. */
export async function avancerAlertes(orgId: string) {
  const org = { organizationId: orgId };
  const ouvertes = await alertesOuvertes(orgId);
  const cles = ouvertes.map((o) => o.cle);
  await prisma.alerteDepart.updateMany({ where: { ...org, closLe: null, cle: { notIn: cles } }, data: { closLe: new Date() } });
  if (ouvertes.length === 0) return 0;
  await prisma.alerteDepart.createMany({ data: ouvertes.map((o) => ({ ...org, cle: o.cle })), skipDuplicates: true });
  await prisma.alerteDepart.updateMany({ where: { ...org, cle: { in: cles }, closLe: { not: null } }, data: { closLe: null } });

  const suite = await suitePrevue(orgId);
  let envoyes = 0;
  // Un envoi qui échoue passe aussitôt à l’étape suivante, d’où la boucle.
  for (let tour = 0; tour < suite.length; tour++) {
    const dues = await prisma.alerteDepart.findMany({ where: { ...org, cle: { in: cles }, prisLe: null, closLe: null, prochainLe: { lte: new Date() } } });
    if (dues.length === 0) break;
    const lots = new Map<string, { id: string; o: Ouverte }[]>();
    for (const a of dues) {
      const o = ouvertes.find((x) => x.cle === a.cle)!;
      const userId = o.unique && a.palier > 0 ? undefined : suite[a.palier];
      // Réservé avant l’envoi : deux passages en même temps ne préviennent pas deux fois.
      const { count } = await prisma.alerteDepart.updateMany({
        where: { id: a.id, palier: a.palier, prisLe: null, closLe: null },
        data: userId ? { palier: a.palier + 1, prochainLe: new Date(Date.now() + DELAI) } : { prochainLe: null },
      });
      if (!count || !userId) continue;
      lots.set(userId, [...(lots.get(userId) ?? []), { id: a.id, o }]);
    }
    await Promise.all(
      [...lots].map(async ([userId, alertes]) => {
        // Plusieurs alertes pour la même personne : un seul message.
        const texte = alertes.length === 1 ? alertes[0].o.texte : `${alertes.length} départs attendent votre attention.`;
        const recus = await envoyerPush(orgId, userId, { titre: "Alerte avant départ", texte, lien: "/departs", tag: alertes.length === 1 ? alertes[0].id : "departs" });
        if (recus > 0) envoyes++;
        else await prisma.alerteDepart.updateMany({ where: { id: { in: alertes.map((a) => a.id) } }, data: { prochainLe: new Date() } });
      }),
    );
  }
  return envoyes;
}
