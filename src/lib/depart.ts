import "server-only";
import { cache } from "react";
import { aDemander, dernierPrevu, type Periodique } from "./calendrier-controles";
import type { Ctx } from "./context";
import { prisma } from "./db";
import { isoDate } from "./format";
import type { Reponses } from "./grilles";
import { accesTerrain, asRole } from "./permissions";
import { plusJours } from "./plan";
import { jourPlanning } from "./planning";
import { immatriculation } from "./planning-excel";
import { lireStructure } from "./releves";

/**
 * Avant le départ : pour chaque véhicule prévu au planning, le chauffeur indique son humeur, fait les contrôles
 * dus (quotidien, et l’hebdomadaire ou le mensuel aux jours de `calendrier-controles`), puis vérifie la route et la météo.
 * Rien ne bloque l’application : un défaut ou un retard alerte les responsables, qui décident.
 */
const HEURE = 3_600_000;
const DECALAGE = 4 * HEURE; // La Réunion : UTC+4 toute l’année.
/** Les étapes peuvent commencer la veille au soir pour un départ juste après minuit. */
const AVANCE = 4 * HEURE;
/** Alerte « départ proche » si tout n’est pas fait. */
const BIENTOT = HEURE / 2;
/** Sans heure au planning, les contrôles sont attendus avant la fin du créneau. */
const FIN_CRENEAU: Record<string, string> = { Matin: "12:00", "Après-midi": "18:00" };

export const NIVEAUX = ["bien", "moyen", "mal"] as const;
export type Niveau = (typeof NIVEAUX)[number];

export type Etat = "a_faire" | "bientot" | "retard" | "defaut" | "refuse" | "autorise" | "pret";
export const ETATS: Record<Etat, string> = {
  a_faire: "À faire",
  bientot: "Départ proche",
  retard: "En retard",
  defaut: "Décision attendue",
  refuse: "Ne pas partir",
  autorise: "Départ autorisé",
  pret: "Prêt",
};
/** États qui demandent l’attention d’un responsable. */
const A_VOIR: Etat[] = ["defaut", "retard", "bientot"];

/** Instant d’une heure locale (La Réunion) un jour donné. */
function instant(jour: Date, heure = "00:00") {
  const [h, m] = heure.split(":").map(Number);
  return new Date(jour.getTime() + h * HEURE + m * 60_000 - DECALAGE);
}

export type Controle = {
  grilleId: string;
  titre: string;
  frequence: string;
  /** Contrôle trouvé pour la période : quand, et par qui s’il s’agit d’un collègue. */
  fait: { id: string; le: Date; par: string | null } | null;
};
/** `recuLe` : contrôle rempli sans réseau et arrivé plus tard. */
export type Defaut = { releveId: string; le: Date; recuLe: Date | null; point: string; commentaire: string };

export type PriseDePoste = {
  cle: string;
  userId: string;
  nom: string;
  date: Date;
  vehicule: string;
  remorque: string;
  tracteurId: string | null;
  citerneId: string | null;
  /** Le véhicule écrit au planning n’existe pas dans la flotte : seuls les contrôles quotidiens sont demandés. */
  horsFlotte: boolean;
  heure: string | null;
  creneau: string | null;
  limite: Date;
  ouvertureLe: Date;
  missions: string[];
  humeurFaite: boolean;
  controles: Controle[];
  defauts: Defaut[];
  trajetLe: Date | null;
  trajetResume: string | null;
  decision: { choix: "autorise" | "refuse"; motif: string; par: string; le: Date } | null;
  /** Fin de la dernière étape, quand tout est fait. */
  finiLe: Date | null;
  etat: Etat;
};

function etatDe(p: Omit<PriseDePoste, "etat">, maintenant: Date): Etat {
  const dernier = Math.max(0, ...p.defauts.map((d) => (d.recuLe ?? d.le).getTime()));
  // Un défaut signalé, ou reçu, après la décision en demande une nouvelle.
  const decision = p.decision && p.decision.le.getTime() >= dernier ? p.decision.choix : null;
  if (decision === "refuse") return "refuse";
  if (p.defauts.length && !decision) return "defaut";
  if (decision) return "autorise";
  if (p.finiLe) return "pret";
  const reste = p.limite.getTime() - maintenant.getTime();
  return reste < 0 ? "retard" : p.heure && reste <= BIENTOT ? "bientot" : "a_faire";
}

/** Véhicules pris par chaque chauffeur ayant un compte, sur les jours demandés. */
export async function prisesDePoste(orgId: string, jours: Date[], userId?: string): Promise<PriseDePoste[]> {
  const org = { organizationId: orgId };
  const quand = { ...org, date: { in: jours } };
  const [lignes, membres] = await Promise.all([
    prisma.planningLigne.findMany({
      where: { ...quand, vehicule: { not: null }, userId: userId ?? { not: null } },
      orderBy: [{ date: "asc" }, { ordre: "asc" }],
    }),
    prisma.member.findMany({ where: { ...org, ...(userId ? { userId } : {}) }, select: { userId: true, user: { select: { name: true } } } }),
  ]);
  const compte = new Map(membres.map((m) => [m.userId, m.user.name]));

  const groupes = new Map<string, typeof lignes>();
  for (const l of lignes) {
    if (!compte.has(l.userId!)) continue;
    const k = JSON.stringify([l.userId, isoDate(l.date), l.vehicule, l.remorque ?? ""]);
    groupes.set(k, [...(groupes.get(k) ?? []), l]);
  }
  if (groupes.size === 0) return [];

  const chauffeurs = [...new Set([...groupes.values()].map((g) => g[0].userId!))];
  const premier = jours.reduce((a, b) => (b < a ? b : a));
  /** Un contrôle périodique compte à partir de la veille au soir du jour prévu. */
  const duDepuis = (f: Periodique, d: Date) => new Date(instant(dernierPrevu(f, d)).getTime() - AVANCE);
  const depuis = new Date(Math.min(duDepuis("Hebdomadaire", premier).getTime(), duDepuis("Mensuelle", premier).getTime()));

  const [grilles, flotte, fiches, humeurs] = await Promise.all([
    prisma.grille.findMany({
      where: { ...org, actif: true, categorie: "Contrôle véhicule", frequence: { in: ["Quotidienne", "Hebdomadaire", "Mensuelle"] }, cible: { in: ["tracteur_citerne", "vehicule"] } },
      select: { id: true, titre: true, frequence: true, cible: true, createdAt: true },
    }),
    prisma.vehicule.findMany({ where: org, select: { id: true, immatriculation: true, type: true } }),
    prisma.depart.findMany({ where: { ...quand, userId: { in: chauffeurs } } }),
    prisma.humeur.findMany({ where: { ...quand, userId: { in: chauffeurs } }, select: { userId: true, date: true, createdAt: true } }),
  ]);
  const RANG = ["Quotidienne", "Hebdomadaire", "Mensuelle"];
  grilles.sort((a, b) => RANG.indexOf(a.frequence) - RANG.indexOf(b.frequence) || a.titre.localeCompare(b.titre, "fr"));
  const parImmat = new Map(flotte.map((v) => [immatriculation(v.immatriculation), v]));
  const releves = grilles.length
    ? await prisma.releve.findMany({
        where: { ...org, grilleId: { in: grilles.map((g) => g.id) }, createdAt: { gte: depuis } },
        orderBy: { createdAt: "asc" },
        select: { id: true, grilleId: true, createdAt: true, createdById: true, auteurNom: true, tracteurId: true, citerneId: true, nbEcarts: true },
      })
    : [];

  const maintenant = new Date();
  const prises = [...groupes.values()].map((g) => {
    const { date } = g[0];
    const id = g[0].userId!;
    const vehicule = g[0].vehicule!;
    const remorque = g[0].remorque ?? "";
    const v = parImmat.get(immatriculation(vehicule));
    // Un porteur est son propre camion-citerne.
    const r = remorque ? parImmat.get(immatriculation(remorque)) : v?.type === "Porteur" ? v : undefined;

    // La première tournée du jour avec ce véhicule fixe l’heure limite.
    const premiere = g
      .map((l) => {
        const h = /^([01]?\d|2[0-3])[:hH]([0-5]\d)?/.exec(l.horaire ?? "");
        const heure = h ? `${h[1].padStart(2, "0")}:${h[2] ?? "00"}` : null;
        return { heure, creneau: l.creneau, limite: instant(date, heure ?? FIN_CRENEAU[l.creneau ?? ""] ?? "23:59") };
      })
      .sort((a, b) => a.limite.getTime() - b.limite.getTime())[0];
    const ouvertureLe = new Date(Math.min(instant(date).getTime(), premiere.limite.getTime() - AVANCE));
    const fin = instant(plusJours(date, 1));

    const applicables = grilles.filter((x) => {
      if (!v && x.frequence !== "Quotidienne") return false;
      if (x.cible === "vehicule") return true;
      return (!v || ["Tracteur", "Porteur"].includes(v.type)) && (!r || ["Citerne", "Semi-remorque", "Porteur"].includes(r.type));
    });
    const avecCiterne = (x: { cible: string }) => x.cible === "tracteur_citerne" && !!r;
    /** Hebdomadaire et mensuel : une fois par véhicule, par n’importe qui. */
    const surVehicule = (x: (typeof grilles)[number], debut: Date) =>
      releves.filter((y) => y.grilleId === x.id && y.createdAt >= debut && y.createdAt < fin && y.tracteurId === v!.id && (!avecCiterne(x) || y.citerneId === r!.id));
    // Ce qui était encore attendu à l’ouverture : le choix du jour ne change pas une fois le contrôle fait.
    const attendus = (["Hebdomadaire", "Mensuelle"] as const).filter((f) =>
      applicables.some((x) =>
        x.frequence === f &&
        // Les jours prévus avant la création de la grille ne sont pas réclamés.
        instant(plusJours(dernierPrevu(f, date), 1)) > x.createdAt &&
        !surVehicule(x, duDepuis(f, date)).some((y) => y.createdAt < ouvertureLe)));
    const periodique = aDemander(date, attendus);

    const controles: Controle[] = applicables
      .filter((x) => x.frequence === "Quotidienne" || x.frequence === periodique)
      .map((x) => {
        // Quotidien : chaque chauffeur le fait lui-même.
        const trouve = x.frequence === "Quotidienne"
          ? releves.findLast((y) => y.grilleId === x.id && y.createdAt >= ouvertureLe && y.createdAt < fin && y.createdById === id && (!v || y.tracteurId === v.id) && (!avecCiterne(x) || y.citerneId === r!.id))
          : surVehicule(x, duDepuis(x.frequence as Periodique, date)).at(-1);
        return { grilleId: x.id, titre: x.titre, frequence: x.frequence, fait: trouve ? { id: trouve.id, le: trouve.createdAt, par: trouve.createdById === id ? null : trouve.auteurNom } : null };
      });

    const fiche = fiches.find((f) => f.userId === id && +f.date === +date && f.vehicule === vehicule && f.remorque === remorque);
    const humeur = humeurs.find((h) => h.userId === id && +h.date === +date);
    // Un nouveau contrôle conforme ne fait pas disparaître un défaut déjà signalé : un responsable doit le voir.
    const avecDefauts = new Set(
      releves
        .filter((y) => y.nbEcarts > 0 && y.createdById === id && y.createdAt >= ouvertureLe && y.createdAt < fin)
        .filter((y) => (!v || y.tracteurId === v.id) && (!r || !y.citerneId || y.citerneId === r.id) && applicables.some((x) => x.id === y.grilleId))
        .map((y) => y.id),
    );
    const complet = !!humeur && controles.every((c) => c.fait) && !!fiche?.trajetLe;
    return {
      avecDefauts,
      prise: {
        cle: `${vehicule}|${remorque}`,
        userId: id,
        nom: compte.get(id)!,
        date, vehicule, remorque,
        tracteurId: v?.id ?? null,
        citerneId: r?.id ?? null,
        horsFlotte: !v,
        heure: premiere.heure,
        creneau: premiere.creneau,
        limite: premiere.limite,
        ouvertureLe,
        missions: [...new Set(g.map((l) => l.mission).filter((x): x is string => !!x))],
        humeurFaite: !!humeur,
        controles,
        defauts: [] as Defaut[],
        trajetLe: fiche?.trajetLe ?? null,
        trajetResume: fiche?.trajetResume ?? null,
        decision: fiche?.decision && fiche.decideLe ? { choix: fiche.decision as "autorise" | "refuse", motif: fiche.motif ?? "", par: fiche.decidePar ?? "", le: fiche.decideLe } : null,
        finiLe: complet ? new Date(Math.max(fiche!.trajetLe!.getTime(), humeur!.createdAt.getTime(), ...controles.filter((c) => !c.fait!.par).map((c) => c.fait!.le.getTime()))) : null,
      },
    };
  });

  // Détail des défauts : seuls les relevés concernés sont lus en entier.
  const ids = [...new Set(prises.flatMap((p) => [...p.avecDefauts]))];
  const details = new Map<string, Defaut[]>();
  if (ids.length) {
    for (const x of await prisma.releve.findMany({ where: { ...org, id: { in: ids } }, select: { id: true, createdAt: true, recuLe: true, structure: true, reponses: true } })) {
      const reps = (x.reponses ?? {}) as Reponses;
      details.set(
        x.id,
        lireStructure(x.structure).sections.flatMap((s) =>
          s.items.flatMap((it) => {
            const rep = reps[it.id];
            const lignes = (rep?.lignes ?? []).filter((l) => l.etat === "non_conforme");
            // « À reporter » peut attendre : seul « Non conforme » demande une décision avant le départ.
            if (rep?.r !== "non_conforme" && lignes.length === 0) return [];
            return [{ releveId: x.id, le: x.createdAt, recuLe: x.recuLe, point: it.libelle, commentaire: rep?.commentaire || lignes.map((l) => `n° ${l.numero} : ${l.commentaire}`).join(" ; ") }];
          }),
        ),
      );
    }
  }
  return prises
    .map(({ prise, avecDefauts }) => {
      const p = { ...prise, defauts: [...avecDefauts].flatMap((x) => details.get(x) ?? []) };
      return { ...p, etat: etatDe(p, maintenant) };
    })
    .sort((a, b) => a.limite.getTime() - b.limite.getTime() || a.nom.localeCompare(b.nom, "fr"));
}

/** Départs du jour de la personne connectée, et ceux de cette nuit quand leurs contrôles sont ouverts. */
export const mesDeparts = cache(async (ctx: Ctx) => {
  const auj = jourPlanning();
  const tous = await prisesDePoste(ctx.orgId, [auj, jourPlanning(1)], ctx.userId);
  return tous.filter((p) => +p.date === +auj || p.ouvertureLe.getTime() <= Date.now());
});

/** Personnes désignées. Sans désignation, les administrateurs : une alerte n’est jamais perdue. */
export const responsablesDepart = cache(async (orgId: string) => {
  const [membres, designes] = await Promise.all([
    prisma.member.findMany({ where: { organizationId: orgId }, select: { userId: true, role: true, user: { select: { name: true, email: true } } } }),
    prisma.responsableDepart.findMany({ where: { organizationId: orgId }, orderBy: [{ ordre: "asc" }, { createdAt: "asc" }], select: { userId: true } }),
  ]);
  const ids = new Set(designes.map((d) => d.userId));
  // Un salarié ne peut pas être désigné, même s’il l’a été avec un ancien rôle.
  const rang = (id: string) => designes.findIndex((d) => d.userId === id);
  const choisis = membres.filter((m) => ids.has(m.userId) && asRole(m.role) !== "salarie").sort((a, b) => rang(a.userId) - rang(b.userId));
  return { parDefaut: choisis.length === 0, liste: (choisis.length ? choisis : membres.filter((m) => m.role === "admin")).map((m) => ({ userId: m.userId, nom: m.user.name, email: m.user.email })) };
});

export async function estResponsable(ctx: Ctx) {
  return (await responsablesDepart(ctx.orgId)).liste.some((r) => r.userId === ctx.userId);
}

/** Autoriser ou refuser un départ : encadrement et responsables désignés. */
export async function peutDecider(ctx: Ctx) {
  return !accesTerrain(ctx.role) || (await estResponsable(ctx));
}

export const voitDeparts = (ctx: Ctx) => ctx.role !== "salarie";

/** Humeurs orange et rouge en attente. Vide pour toute personne qui n’est pas désignée. */
async function humeursAVoir(ctx: Ctx) {
  if (!(await estResponsable(ctx))) return [];
  return prisma.humeur.findMany({
    where: { organizationId: ctx.orgId, date: { gte: jourPlanning(-1) }, niveau: { in: ["moyen", "mal"] }, vuLe: null },
    orderBy: [{ niveau: "asc" }, { createdAt: "asc" }], // « mal » avant « moyen »
  });
}

/** Départs à surveiller maintenant : ceux du jour, et ceux d’avant ou d’après minuit. */
export async function departsSuivis(orgId: string) {
  const auj = jourPlanning();
  const maintenant = Date.now();
  return (await prisesDePoste(orgId, [jourPlanning(-1), auj, jourPlanning(1)])).filter(
    (p) => +p.date === +auj || (+p.date > +auj ? p.ouvertureLe.getTime() <= maintenant : p.etat === "defaut" && maintenant - p.limite.getTime() < 2 * HEURE),
  );
}

/** Ce qui demande une suite avant les départs du jour. */
export const alertesDepart = cache(async (ctx: Ctx) => {
  if (!voitDeparts(ctx)) return { humeurs: [], departs: [], total: 0 };
  const [humeurs, prises] = await Promise.all([humeursAVoir(ctx), departsSuivis(ctx.orgId)]);
  const departs = prises.filter((p) => A_VOIR.includes(p.etat)).sort((a, b) => A_VOIR.indexOf(a.etat) - A_VOIR.indexOf(b.etat));
  return { humeurs, departs, total: humeurs.length + departs.length };
});

/** « Contrôles 1 sur 3, route à vérifier » : ce qui reste, sans rien dire de l’humeur. */
export function avancement(p: PriseDePoste) {
  const faits = p.controles.filter((c) => c.fait).length;
  return [
    p.controles.length ? `Contrôles ${faits} sur ${p.controles.length}` : "Aucun contrôle demandé",
    p.trajetLe ? "route vérifiée" : "route à vérifier",
  ].join(", ");
}
