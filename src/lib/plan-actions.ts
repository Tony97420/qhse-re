import "server-only";
import { prisma } from "./db";
import type { Ctx } from "./context";
import { daysFrom } from "./format";
import { ETAT_CLOS, familleDe } from "./modules";

export const VUES = {
  ouvertes: "À traiter",
  retard: "En retard",
  efficacite: "Efficacité à vérifier",
  closes: "Clôturées",
  toutes: "Toutes",
} as const;
export type Vue = keyof typeof VUES;

export type Filtres = { vue: Vue; q: string; famille: string; categorie: string; client: string; responsable: string; annee: string; societe: string };

export function lireFiltres(sp: Record<string, string | string[] | undefined>): Filtres {
  const g = (k: string) => String(sp[k] ?? "").trim();
  const vue = g("vue");
  return {
    vue: vue in VUES ? (vue as Vue) : "ouvertes",
    q: g("q").toLowerCase(),
    famille: g("famille"),
    categorie: g("categorie"),
    client: g("client"),
    responsable: g("responsable"),
    annee: g("annee"),
    societe: g("societe"),
  };
}

export function filtresEnQuery(f: Filtres, change: Partial<Filtres> = {}) {
  const all = { ...f, ...change };
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(all)) if (v && !(k === "vue" && v === "ouvertes")) p.set(k, v);
  const s = p.toString();
  return s ? `?${s}` : "";
}

/** Une action est en retard si elle n’est pas clôturée et que son échéance est passée. */
export function enRetard(a: { statut: string | null; echeance: Date | null }) {
  return a.statut !== ETAT_CLOS && (daysFrom(a.echeance) ?? 1) < 0;
}

/** Efficacité à vérifier : action clôturée dont l’efficacité n’est pas encore jugée et dont la date de vérification est arrivée. */
export function efficaciteAVerifier(a: { statut: string | null; verdict: string | null; dateVerification: Date | null }) {
  const d = daysFrom(a.dateVerification);
  return a.statut === ETAT_CLOS && !a.verdict && d !== null && d <= 0;
}

/** Charge actions et constats de l’entreprise, filtrés (hors vue). */
export async function chargerPlan(ctx: Ctx, f: Filtres) {
  const org = { organizationId: ctx.orgId };
  const [actions, constats, clients, societes] = await Promise.all([
    prisma.action.findMany({ where: org, orderBy: [{ echeance: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }] }),
    prisma.constat.findMany({ where: org, orderBy: [{ date: "desc" }, { numero: "desc" }] }),
    prisma.prestataire.findMany({ where: org, select: { id: true, nom: true }, orderBy: { nom: "asc" } }),
    prisma.societe.findMany({ where: org, select: { id: true, nom: true, type: true }, orderBy: { nom: "asc" } }),
  ]);
  const parId = new Map(constats.map((c) => [c.id, c]));
  const nomClient = new Map(clients.map((c) => [c.id, c.nom]));

  const garderConstat = (c: (typeof constats)[number] | undefined) => {
    if (f.famille && familleDe(c?.categorie) !== f.famille) return false;
    if (f.categorie && c?.categorie !== f.categorie) return false;
    if (f.client && c?.clientId !== f.client) return false;
    if (f.societe && c?.societeId !== f.societe) return false;
    return true;
  };
  const annee = (d: Date | null | undefined) => (d ? String(d.getUTCFullYear()) : "");

  const lignes = actions
    .map((a) => ({ a, c: a.constatId ? parId.get(a.constatId) : undefined }))
    .filter(({ a, c }) => {
      if (!garderConstat(c)) return false;
      if (f.responsable && (a.responsable ?? "") !== f.responsable) return false;
      if (f.annee && annee(c?.date ?? a.echeance ?? a.createdAt) !== f.annee) return false;
      if (f.q) {
        const t = [a.titre, a.responsable, a.reference, a.resultat, c?.numero, c?.description, c?.categorie, c?.lieu].join(" ").toLowerCase();
        if (!t.includes(f.q)) return false;
      }
      return true;
    });

  const avecAction = new Set(actions.map((a) => a.constatId).filter(Boolean));
  const constatsSansAction = constats.filter((c) => {
    if (avecAction.has(c.id) || !garderConstat(c)) return false;
    if (f.annee && annee(c.date) !== f.annee) return false;
    if (f.responsable) return false;
    if (f.q && ![c.numero, c.description, c.categorie, c.lieu, c.commentaires].join(" ").toLowerCase().includes(f.q)) return false;
    return true;
  });

  const parVue = {
    ouvertes: lignes.filter(({ a }) => a.statut !== ETAT_CLOS),
    retard: lignes.filter(({ a }) => enRetard(a)),
    efficacite: lignes.filter(({ a }) => efficaciteAVerifier(a)),
    closes: lignes.filter(({ a }) => a.statut === ETAT_CLOS),
    toutes: lignes,
  } satisfies Record<Vue, typeof lignes>;

  const annees = [...new Set([...constats.map((c) => annee(c.date)), ...actions.map((a) => annee(a.echeance ?? a.createdAt))].filter(Boolean))].sort().reverse();
  const responsables = [...new Set(actions.map((a) => a.responsable).filter((x): x is string => !!x))].sort((x, y) => x.localeCompare(y, "fr"));

  return { lignes, parVue, constatsSansAction, nomClient, clients, societes, annees, responsables };
}

/** Indicateurs sur un ensemble d’actions. */
export function indicateurs(lignes: { a: { statut: string | null; echeance: Date | null; dateCloture: Date | null; createdAt: Date }; c?: { categorie: string; clientId: string | null; date: Date } }[], nomClient: Map<string, string>) {
  const closes = lignes.filter(({ a }) => a.statut === ETAT_CLOS);
  // Délai compté depuis la date du constat (ou la création de l’action s’il n’y a pas de constat).
  const debut = ({ a, c }: (typeof lignes)[number]) => c?.date.getTime() ?? Date.UTC(a.createdAt.getUTCFullYear(), a.createdAt.getUTCMonth(), a.createdAt.getUTCDate());
  const delais = closes
    .map((l) => (l.a.dateCloture ? Math.round((l.a.dateCloture.getTime() - debut(l)) / 86_400_000) : null))
    .filter((d): d is number => d !== null && d >= 0);
  const dansLesDelais = closes.filter(({ a }) => a.dateCloture && a.echeance && a.dateCloture <= a.echeance).length;
  const closesAvecEcheance = closes.filter(({ a }) => a.dateCloture && a.echeance).length;

  const grouper = (cle: (l: (typeof lignes)[number]) => string) => {
    const m = new Map<string, { total: number; closes: number }>();
    for (const l of lignes) {
      const k = cle(l);
      const v = m.get(k) ?? { total: 0, closes: 0 };
      v.total++;
      if (l.a.statut === ETAT_CLOS) v.closes++;
      m.set(k, v);
    }
    return [...m.entries()].sort((x, y) => y[1].total - x[1].total);
  };

  return {
    total: lignes.length,
    closes: closes.length,
    tauxCloture: lignes.length ? Math.round((closes.length / lignes.length) * 100) : null,
    delaiMoyen: delais.length ? Math.round(delais.reduce((s, d) => s + d, 0) / delais.length) : null,
    tauxDansLesDelais: closesAvecEcheance ? Math.round((dansLesDelais / closesAvecEcheance) * 100) : null,
    parCategorie: grouper(({ c }) => c?.categorie ?? "Sans constat"),
    parClient: grouper(({ c }) => (c?.clientId ? nomClient.get(c.clientId) ?? "Client supprimé" : "Interne ou non précisé")),
  };
}
