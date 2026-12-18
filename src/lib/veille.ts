import "server-only";
import { prisma } from "./db";
import { aujourdhui, plusJours } from "./plan";

/**
 * Veille réglementaire automatique par l’API Légifrance (DILA), servie par la plateforme PISTE.
 * Il faut un compte PISTE (gratuit) et une application abonnée à l’API Légifrance :
 * LEGIFRANCE_CLIENT_ID et LEGIFRANCE_CLIENT_SECRET. Sans eux, le registre fonctionne à la main.
 */
const OAUTH_URL = process.env.LEGIFRANCE_OAUTH_URL || "https://oauth.piste.gouv.fr/api/oauth/token";
const API_URL = process.env.LEGIFRANCE_API_URL || "https://api.piste.gouv.fr/dila/legifrance/lf-engine-app";

export { EXIGENCES_DE_BASE, MOTS_CLES_DEFAUT, type MotCle } from "./veille-base";
import { MOTS_CLES_DEFAUT, type MotCle } from "./veille-base";

export function legifranceConfiguree() {
  return !!(process.env.LEGIFRANCE_CLIENT_ID && process.env.LEGIFRANCE_CLIENT_SECRET);
}

export async function configVeille(orgId: string) {
  const c = await prisma.veilleConfig.findUnique({ where: { organizationId: orgId } });
  const mots = Array.isArray(c?.motsCles) ? (c.motsCles as MotCle[]) : MOTS_CLES_DEFAUT;
  return { motsCles: mots, derniereRecherche: c?.derniereRecherche ?? null, dernierResultat: c?.dernierResultat ?? null };
}

async function jeton() {
  const body = new URLSearchParams({
    grant_type: "client_credentials",
    client_id: process.env.LEGIFRANCE_CLIENT_ID!,
    client_secret: process.env.LEGIFRANCE_CLIENT_SECRET!,
    scope: "openid",
  });
  const r = await fetch(OAUTH_URL, { method: "POST", body, signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`Connexion à PISTE refusée (${r.status}). Vérifiez les identifiants de l’application.`);
  const j = (await r.json()) as { access_token?: string };
  if (!j.access_token) throw new Error("PISTE n’a pas renvoyé de jeton.");
  return j.access_token;
}

type Resultat = { titles?: { id?: string; cid?: string; title?: string }[]; nature?: string; nor?: string; datePublication?: string; date?: string; dateSignature?: string };

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Textes du Journal officiel dont le titre contient tous les mots, publiés depuis la date. */
async function rechercher(token: string, mot: string, depuis: Date, jusqua: Date): Promise<Resultat[]> {
  const recherche = (avecFiltres: boolean) => ({
    fond: "JORF",
    recherche: {
      champs: [{ typeChamp: "TITLE", operateur: "ET", criteres: [{ typeRecherche: "TOUS_LES_MOTS_DANS_UN_CHAMP", valeur: mot, operateur: "ET" }] }],
      filtres: avecFiltres
        ? [
            { facette: "DATE_PUBLICATION", dates: { start: iso(depuis), end: iso(jusqua) } },
            { facette: "NATURE", valeurs: ["LOI", "ORDONNANCE", "DECRET", "ARRETE"] },
          ]
        : [],
      pageNumber: 1,
      pageSize: 50,
      operateur: "ET",
      sort: "PUBLICATION_DATE_DESC",
      typePagination: "DEFAUT",
    },
  });
  const appel = async (avecFiltres: boolean) =>
    fetch(`${API_URL}/search`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(recherche(avecFiltres)),
      signal: AbortSignal.timeout(30_000),
    });
  let r = await appel(true);
  // Si les filtres ne sont pas acceptés pour ce fonds, on filtre les dates nous-mêmes.
  if (r.status === 400) r = await appel(false);
  if (!r.ok) throw new Error(`Recherche Légifrance refusée (${r.status}).`);
  const j = (await r.json()) as { results?: Resultat[] };
  return (j.results ?? []).filter((x) => {
    const d = x.datePublication ?? x.date;
    return !d || new Date(d) >= depuis;
  });
}

/**
 * Lance la veille d’une entreprise : nouveaux textes publiés depuis la dernière recherche
 * (30 jours la première fois), ajoutés au registre avec l’applicabilité « À évaluer ».
 */
export async function lancerVeille(orgId: string) {
  if (!legifranceConfiguree()) throw new Error("La veille automatique n’est pas activée : identifiants PISTE manquants.");
  const cfg = await configVeille(orgId);
  const fin = aujourdhui();
  const debut = cfg.derniereRecherche ? plusJours(new Date(Date.UTC(cfg.derniereRecherche.getUTCFullYear(), cfg.derniereRecherche.getUTCMonth(), cfg.derniereRecherche.getUTCDate())), -1) : plusJours(fin, -30);
  const token = await jeton();
  let ajoutes = 0;
  const erreurs: string[] = [];
  for (const { theme, mot } of cfg.motsCles) {
    let res: Resultat[] = [];
    try {
      res = await rechercher(token, mot, debut, fin);
    } catch (e) {
      erreurs.push(`${mot} : ${e instanceof Error ? e.message : "erreur"}`);
      continue;
    }
    for (const x of res) {
      const t = x.titles?.[0];
      const externeId = t?.cid ?? t?.id;
      if (!externeId || !t?.title) continue;
      const pub = x.datePublication ?? x.date;
      const existe = await prisma.exigence.findFirst({ where: { organizationId: orgId, externeId }, select: { id: true } });
      if (existe) continue;
      await prisma.exigence.create({
        data: {
          organizationId: orgId,
          externeId,
          titre: t.title.replace(/<[^>]+>/g, "").slice(0, 500),
          reference: x.nor ?? null,
          theme,
          source: "Légifrance",
          url: `https://www.legifrance.gouv.fr/jorf/id/${encodeURIComponent(externeId)}`,
          datePublication: pub ? new Date(pub.slice(0, 10) + "T00:00:00.000Z") : null,
          resume: `Trouvé par la veille automatique (mot-clé « ${mot} »). À lire et à évaluer.`,
          applicable: "À évaluer",
          conformite: "À évaluer",
        },
      });
      ajoutes++;
    }
  }
  const resultat = `${ajoutes} nouveau${ajoutes > 1 ? "x" : ""} texte${ajoutes > 1 ? "s" : ""}${erreurs.length ? ` ; ${erreurs.length} recherche(s) en erreur : ${erreurs.slice(0, 2).join(" ; ")}` : ""}`;
  await prisma.veilleConfig.upsert({
    where: { organizationId: orgId },
    create: { organizationId: orgId, motsCles: cfg.motsCles, derniereRecherche: new Date(), dernierResultat: resultat },
    update: { derniereRecherche: new Date(), dernierResultat: resultat },
  });
  return { ajoutes, erreurs, resultat };
}
