import "server-only";
import { accesTerrain } from "./permissions";
import { prisma } from "./db";
import type { Ctx } from "./context";
import { daysFrom, stockAlert } from "./format";
import { estClose } from "./modules";
import { traiterEcheancesEchues } from "./plan";

export async function dashboardData(ctx: Ctx) {
  const org = { organizationId: ctx.orgId };
  // Les échéances du parc dépassées entrent au plan d’actions.
  if (!accesTerrain(ctx.role)) await traiterEcheancesEchues(ctx);
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1));
  const [lastAccident, actions, sigMonth, risques, equipements, stock, evenements, recentSig] = await Promise.all([
    prisma.evenement.findFirst({ where: { ...org, type: { in: ["Accident du travail", "Accident de trajet"] } }, orderBy: { date: "desc" }, select: { date: true } }),
    prisma.action.findMany({ where: org, select: { id: true, titre: true, echeance: true, statut: true, origine: true, responsable: true } }),
    prisma.signalement.count({ where: { ...org, date: { gte: monthStart } } }),
    prisma.risque.findMany({ where: org, select: { id: true, unite: true, gravite: true, probabilite: true, revision: true, responsable: true } }),
    prisma.equipement.findMany({ where: org, select: { id: true, nom: true, emplacement: true, prochaineMaintenance: true, prochaineMetrologie: true, finGarantie: true } }),
    prisma.article.findMany({ where: org, select: { quantite: true, seuil: true, peremption: true } }),
    prisma.evenement.groupBy({ by: ["type"], where: org, _count: true }),
    prisma.signalement.findMany({ where: org, orderBy: [{ date: "desc" }, { createdAt: "desc" }], take: 5, select: { id: true, date: true, lieu: true, description: true, gravite: true, photoId: true } }),
  ]);

  // Terrain : arrêts en cours et contrôles quotidiens du jour.
  const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const [stops, quotidiennes, tracteurs] = await Promise.all([
    prisma.stopWork.findMany({ where: { ...org, statut: "Arrêt en cours" }, orderBy: { createdAt: "desc" }, select: { id: true, lieu: true, motif: true, declarant: true, date: true, heure: true } }),
    prisma.grille.findMany({ where: { ...org, actif: true, frequence: "Quotidienne", cible: { in: ["tracteur_citerne", "vehicule"] } }, select: { id: true } }),
    prisma.vehicule.findMany({ where: { ...org, type: { in: ["Tracteur", "Porteur"] }, OR: [{ etat: null }, { etat: "En service" }] }, select: { id: true, immatriculation: true }, orderBy: { immatriculation: "asc" } }),
  ]);
  const faits = quotidiennes.length
    ? new Set((await prisma.releve.findMany({ where: { ...org, date: today, grilleId: { in: quotidiennes.map((g) => g.id) } }, select: { tracteurId: true } })).map((r) => r.tracteurId))
    : new Set<string | null>();
  const nonControles = tracteurs.filter((t) => !faits.has(t.id));

  const echeances = await prisma.echeance.findMany({
    where: { ...org, dateLimite: { lte: new Date(today.getTime() + 30 * 86_400_000) }, OR: [{ statut: null }, { statut: { not: "Fait" } }] },
    orderBy: { dateLimite: "asc" },
    take: 50,
  });
  const immat = new Map(
    (await prisma.vehicule.findMany({ where: { ...org, id: { in: echeances.map((e) => e.vehiculeId) } }, select: { id: true, immatriculation: true } })).map((v) => [v.id, v.immatriculation]),
  );

  const open = actions.filter((a) => !estClose(a.statut));
  const late = open.filter((a) => (daysFrom(a.echeance) ?? 1) < 0);
  const byOrigin = new Map<string, number>();
  for (const a of open) byOrigin.set(a.origine ?? "Autre", (byOrigin.get(a.origine ?? "Autre") ?? 0) + 1);

  const due = [
    ...open.map((a) => ({ label: a.titre, date: a.echeance, href: `/actions/${a.id}`, who: a.responsable ?? "" })),
    ...equipements.flatMap((e) => [
      { label: `Maintenance : ${e.nom}`, date: e.prochaineMaintenance, href: `/equipements/${e.id}`, who: e.emplacement ?? "" },
      { label: `Métrologie : ${e.nom}`, date: e.prochaineMetrologie, href: `/equipements/${e.id}`, who: e.emplacement ?? "" },
    ]),
    ...risques.map((r) => ({ label: `Révision DUER : ${r.unite}`, date: r.revision, href: `/risques/${r.id}`, who: r.responsable ?? "" })),
    ...echeances.map((e) => ({ label: `${e.nature} : ${immat.get(e.vehiculeId) ?? "véhicule"}`, date: e.dateLimite, href: `/echeances/${e.id}`, who: e.operateur ?? "" })),
  ]
    .filter((x): x is typeof x & { date: Date } => x.date instanceof Date)
    .sort((a, b) => a.date.getTime() - b.date.getTime())
    .slice(0, 8);

  return {
    daysWithoutAccident: lastAccident?.date ? -(daysFrom(lastAccident.date) ?? 0) : null,
    openActions: open.length,
    lateActions: late.length,
    doneActions: actions.length - open.length,
    signalementsThisMonth: sigMonth,
    criticalRisks: risques.filter((r) => (r.gravite ?? 0) * (r.probabilite ?? 0) >= 12).length,
    equipmentDue: equipements.filter((e) => [e.prochaineMaintenance, e.prochaineMetrologie, e.finGarantie].some((d) => { const n = daysFrom(d); return n !== null && n <= 30; })).length,
    stockAlerts: stock.filter((s) => stockAlert(s) !== "OK").length,
    byOrigin: [...byOrigin.entries()].sort((a, b) => b[1] - a[1]),
    eventsByType: ["Presqu’accident", "Soin bénin", "Accident du travail", "Accident de trajet"].map((t) => [t, evenements.find((e) => e.type === t)?._count ?? 0] as const),
    due,
    recentSignalements: recentSig,
    stops,
    controles: { suivis: quotidiennes.length > 0, total: tracteurs.length, faits: tracteurs.length - nonControles.length, manquants: nonControles },
    echeancesParc: { depassees: echeances.filter((e) => (daysFrom(e.dateLimite) ?? 1) < 0).length, sous30: echeances.length },
    ecartsControle: open.filter((a) => a.origine === "Contrôle").length,
  };
}
