import "server-only";
import { COMMUNES, communeDans, communeLaPlusProche, simple } from "./communes";
import type { Ctx } from "./context";
import { prisma } from "./db";
import { vigilanceTrajet, type Vigilance } from "./vigilance";

/**
 * Itinéraire et météo d’un trajet, à vérifier par le chauffeur avant le départ.
 * - Itinéraire et adresses : Géoplateforme de l’IGN (service public, sans clé). Profil voiture : il ne connaît
 *   ni le gabarit, ni le tonnage, ni les restrictions aux matières dangereuses.
 * - Météo : MET Norway (données ouvertes, CC BY 4.0, sans clé), modèle mondial qui peut manquer un orage local.
 * - Vigilance officielle : Météo-France (voir vigilance.ts). Sans elle, la page ne doit jamais rassurer.
 * Seules des coordonnées et l’adresse du site sont envoyées, jamais l’identité du chauffeur.
 */
const GEOPF_URL = process.env.GEOPF_URL || "https://data.geopf.fr";
const METEO_URL = process.env.METEO_API_URL || "https://api.met.no/weatherapi/locationforecast/2.0";
/** MET Norway demande que l’application s’identifie, avec un site ou un e-mail de contact. */
const METEO_USER_AGENT = process.env.METEO_USER_AGENT || "application-qhse/1.0";

const HEURE = 3_600_000;
const FUSEAU = "Indian/Reunion";
const DECALAGE = 4 * HEURE; // La Réunion : UTC+4 toute l’année.

export type Lieu = { nom: string; lat: number; lon: number; approximatif: boolean };
export type Demande = { de: string; vers: string; jour: string; heure: string };

export const heureLocale = (d: Date) => d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: FUSEAU });
export const jourLocal = (d: Date) => d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: FUSEAU });

/** Départ choisi (aujourd’hui ou demain, heure de La Réunion). Une heure déjà passée est ramenée à maintenant. */
export function heureDepart(d: Pick<Demande, "jour" | "heure">, maintenant = new Date()) {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(d.heure);
  if (!m) return { depart: maintenant, passee: false };
  const local = new Date(maintenant.getTime() + DECALAGE);
  const depart = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + (d.jour === "demain" ? 1 : 0), Number(m[1]), Number(m[2])) - DECALAGE);
  // Quelques minutes de retard ne méritent pas d’avertissement.
  return depart.getTime() < maintenant.getTime() ? { depart: maintenant, passee: maintenant.getTime() - depart.getTime() > HEURE / 4 } : { depart, passee: false };
}

/** Sites actifs de l’entreprise proposés au départ et à l’arrivée. */
export function sitesTrajet(ctx: Ctx) {
  return prisma.site.findMany({
    where: { organizationId: ctx.orgId, OR: [{ statut: null }, { statut: { not: "Inactif" } }] },
    orderBy: { nom: "asc" },
    select: { id: true, nom: true, type: true },
  });
}

/** Première destination citée dans la mission du planning (« Station Est, puis dépôt »), à confirmer par le chauffeur. */
export function destinationProbable(missions: string[], sites: { id: string; nom: string }[], depart: string) {
  for (const partie of missions.flatMap((m) => m.split(/\n|;|,|\bpuis\b|\+|>|→/i))) {
    const site = sites.filter((s) => simple(partie).includes(simple(s.nom))).sort((a, b) => b.nom.length - a.nom.length)[0];
    const commune = site ? undefined : communeDans(partie);
    const v = site ? `site:${site.id}` : commune ? `commune:${commune.nom}` : "";
    if (v && v !== depart) return v;
  }
  return "";
}

type Geocodage = { features?: { geometry?: { coordinates?: [number, number] }; properties?: { score?: number; city?: string; citycode?: string } }[] };

/** « site:<id> » ou « commune:<nom> » vers un point sur la carte. */
export async function resoudreLieu(ctx: Ctx, valeur: string): Promise<Lieu | { erreur: string }> {
  if (valeur.startsWith("commune:")) {
    const c = COMMUNES.find((x) => x.nom === valeur.slice(8));
    return c ? { ...c, approximatif: true } : { erreur: "Commune inconnue." };
  }
  const site = valeur.startsWith("site:")
    ? await prisma.site.findFirst({ where: { id: valeur.slice(5), organizationId: ctx.orgId }, select: { nom: true, adresse: true } })
    : null;
  if (!site) return { erreur: "Ce lieu n’existe plus. Choisissez-en un autre." };

  const commune = communeDans(site.adresse ?? "") ?? communeDans(site.nom);
  if (site.adresse) {
    try {
      const q = commune && !communeDans(site.adresse) ? `${site.adresse}, ${commune.nom}` : site.adresse;
      const params = new URLSearchParams({ q: q.slice(0, 200), limit: "5", lat: "-21.13", lon: "55.53" });
      // Sans ce filtre, les adresses de métropole passent devant celles de La Réunion.
      if (commune) params.set("citycode", commune.insee);
      const r = await fetch(`${GEOPF_URL}/geocodage/search?${params}`, { signal: AbortSignal.timeout(6_000), next: { revalidate: 7 * 86_400 } });
      if (r.ok) {
        const trouve = ((await r.json()) as Geocodage).features?.find(({ properties: p, geometry: g }) => {
          if (!g?.coordinates || !p?.citycode?.startsWith("974")) return false;
          // Adresse vague : on n’accepte que la commune attendue, ou un résultat très sûr.
          return commune ? p.citycode === commune.insee && (p.score ?? 0) >= 0.5 : (p.score ?? 0) >= 0.7;
        });
        if (trouve) return { nom: site.nom, lon: trouve.geometry!.coordinates![0], lat: trouve.geometry!.coordinates![1], approximatif: false };
      }
    } catch (e) {
      console.error("Géocodage indisponible", e);
    }
  }
  if (commune) return { nom: site.nom, lat: commune.lat, lon: commune.lon, approximatif: true };
  return { erreur: `« ${site.nom} » n’a pas pu être situé. Choisissez sa commune dans la liste, ou faites compléter son adresse.` };
}

export type Itineraire = { distanceKm: number; dureeMin: number; routes: string[]; points: [number, number][] };
type ReponseItineraire = {
  distance?: number;
  duration?: number;
  geometry?: { coordinates?: [number, number][] };
  portions?: { steps?: { distance?: number; attributes?: { name?: string } }[] }[];
};

/** Garde les grandes routes (« N1 », « Route des Tamarins »), pas les rues, que l’IGN écrit en capitales abrégées. */
function nomRoute(nom = "") {
  const nationale = /^RTE NATIONALE NUMERO (\d+)$/.exec(nom);
  if (nationale) return `N${nationale[1]}`;
  return /^[ND]\d+$/.test(nom) || /[a-z]/.test(nom) ? nom : "";
}

export async function calculerItineraire(a: Lieu, b: Lieu): Promise<Itineraire | null> {
  const params = new URLSearchParams({
    resource: "bdtopo-osrm", profile: "car", optimization: "fastest",
    start: `${a.lon.toFixed(5)},${a.lat.toFixed(5)}`, end: `${b.lon.toFixed(5)},${b.lat.toFixed(5)}`,
    geometryFormat: "geojson", getSteps: "true", distanceUnit: "kilometer", timeUnit: "minute",
  });
  try {
    const r = await fetch(`${GEOPF_URL}/navigation/itineraire?${params}`, { signal: AbortSignal.timeout(8_000), next: { revalidate: 86_400 } });
    if (!r.ok) throw new Error(`réponse ${r.status}`);
    const j = (await r.json()) as ReponseItineraire;
    const points = j.geometry?.coordinates ?? [];
    if (typeof j.distance !== "number" || typeof j.duration !== "number" || points.length < 2) throw new Error("réponse incomplète");
    // Routes qui portent au moins 10 % du trajet, dans l’ordre de passage.
    const parRoute = new Map<string, number>();
    for (const s of j.portions?.flatMap((p) => p.steps ?? []) ?? []) {
      const n = nomRoute(s.attributes?.name);
      if (n) parRoute.set(n, (parRoute.get(n) ?? 0) + (s.distance ?? 0));
    }
    const routes = [...parRoute].filter(([, km]) => km >= j.distance! * 0.1).map(([n]) => n);
    return { distanceKm: j.distance, dureeMin: j.duration, routes, points };
  } catch (e) {
    console.error("Itinéraire IGN indisponible", e);
    return null;
  }
}

type Details = Record<string, number | undefined>;
type Periode = { summary?: { symbol_code?: string }; details?: Details };
type Pas = { time: string; data: { instant: { details: Details }; next_1_hours?: Periode; next_6_hours?: Periode } };
type Prevision = { majLe: Date; pas: Pas[] };

// Cache en mémoire, et non celui de Next : ce dernier peut resservir une prévision périmée, ce qui serait trompeur ici.
const cacheMeteo = new Map<string, { expire: number; p: Prevision }>();

async function prevision(lat: number, lon: number): Promise<Prevision> {
  // Deux décimales (environ 1 km) suffisent au modèle et regroupent les demandes voisines.
  const cle = `lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}`;
  const vu = cacheMeteo.get(cle);
  if (vu && vu.expire > Date.now()) return vu.p;
  const r = await fetch(`${METEO_URL}/compact?${cle}`, { headers: { "User-Agent": METEO_USER_AGENT }, signal: AbortSignal.timeout(8_000), cache: "no-store" });
  if (!r.ok) throw new Error(`réponse ${r.status}`);
  const j = (await r.json()) as { properties?: { meta?: { updated_at?: string }; timeseries?: Pas[] } };
  const pas = j.properties?.timeseries;
  if (!pas?.length) throw new Error("réponse incomplète");
  const p = { majLe: new Date(j.properties?.meta?.updated_at ?? Date.now()), pas };
  const expire = Date.parse(r.headers.get("expires") ?? "");
  if (cacheMeteo.size > 500) cacheMeteo.clear();
  // Entre 10 minutes et 2 heures, selon ce qu’annonce le service.
  cacheMeteo.set(cle, { p, expire: Math.min(Math.max(expire || 0, Date.now() + HEURE / 6), Date.now() + 2 * HEURE) });
  return p;
}

export type Ciel = "orage" | "pluie" | "brume" | "soleil" | "eclaircies" | "nuages";

function lireSymbole(code: string): { ciel: Ciel; texte: string } {
  if (code.includes("thunder")) return { ciel: "orage", texte: "Orage" };
  if (/rain|sleet|snow/.test(code)) {
    const averses = code.includes("showers");
    if (code.startsWith("heavy")) return { ciel: "pluie", texte: averses ? "Fortes averses" : "Forte pluie" };
    if (code.startsWith("light")) return { ciel: "pluie", texte: averses ? "Averses faibles" : "Pluie faible" };
    return { ciel: "pluie", texte: averses ? "Averses" : "Pluie" };
  }
  if (code.startsWith("fog")) return { ciel: "brume", texte: "Brouillard" };
  if (code.startsWith("clearsky")) return { ciel: "soleil", texte: "Ciel dégagé" };
  if (code.startsWith("fair")) return { ciel: "eclaircies", texte: "Peu nuageux" };
  if (code.startsWith("partlycloudy")) return { ciel: "eclaircies", texte: "Éclaircies" };
  return { ciel: "nuages", texte: "Couvert" };
}

/** Le pire de l’heure de passage et des deux suivantes : une averse ne tombe pas à la minute prévue. */
export type Risque = { orage: boolean; debitMax: number; forteAnnoncee: boolean; ventMax: number };

function risqueDe(pas: Pas[]): Risque {
  const periodes = pas.map((x) => (x.data.next_1_hours ? { h: 1, ...x.data.next_1_hours } : { h: 6, ...x.data.next_6_hours }));
  const codes = periodes.map((p) => p.summary?.symbol_code ?? "");
  return {
    orage: codes.some((c) => c.includes("thunder")),
    debitMax: Math.max(...periodes.map((p) => (p.details?.precipitation_amount ?? 0) / p.h)),
    forteAnnoncee: codes.some((c) => c.startsWith("heavy")),
    ventMax: Math.max(...pas.map((x) => (x.data.instant.details.wind_speed ?? 0) * 3.6)),
  };
}

export type Etape = {
  lieu: string;
  a: Date;
  meteo: { ciel: Ciel; texte: string; temperature: number | null; pluieMm: number; surHeures: 1 | 6; ventKmh: number; risque: Risque } | null;
};

async function meteoEtape(lieu: string, lat: number, lon: number, a: Date): Promise<{ etape: Etape; majLe?: Date }> {
  try {
    const p = await prevision(lat, lon);
    const i = Math.max(0, p.pas.findLastIndex((x) => Date.parse(x.time) <= a.getTime()));
    const x = p.pas[i];
    const periode = x.data.next_1_hours ?? x.data.next_6_hours;
    // Prévision trop ancienne ou trop courte pour couvrir l’heure de passage.
    if (!periode || Math.abs(Date.parse(x.time) - a.getTime()) > 6 * HEURE) return { etape: { lieu, a, meteo: null } };
    const d = x.data.instant.details;
    return {
      majLe: p.majLe,
      etape: {
        lieu, a,
        meteo: {
          ...lireSymbole(periode.summary?.symbol_code ?? ""),
          temperature: d.air_temperature ?? null,
          pluieMm: periode.details?.precipitation_amount ?? 0,
          surHeures: x.data.next_1_hours ? 1 : 6,
          ventKmh: Math.round((d.wind_speed ?? 0) * 3.6),
          risque: risqueDe(p.pas.slice(i, i + 3).filter((y) => Date.parse(y.time) < a.getTime() + 3 * HEURE)),
        },
      },
    };
  } catch (e) {
    console.error("Météo indisponible", e);
    return { etape: { lieu, a, meteo: null } };
  }
}

export type Alerte = { ton: "critical" | "high"; titre: string; conseil: string };

/** Vigilance officielle, en tête des alertes. */
function alertesVigilance(v: Vigilance): Alerte[] {
  const out: Alerte[] = [];
  if (v.cyclone) out.push({ ton: v.cyclone.niveau >= 8 ? "critical" : "high", titre: `${v.cyclone.texte} (Météo-France)`, conseil: "Appliquez les consignes de la préfecture et de votre exploitation avant tout départ." });
  for (const n of v.niveaux)
    out.push({
      ton: n.niveau >= 3 ? "critical" : "high",
      titre: `Vigilance ${n.couleur} Météo-France : ${n.zones.join(", ")}`,
      conseil: `${n.phenomene[0].toUpperCase()}${n.phenomene.slice(1)}. ${n.niveau >= 3 ? "Voyez avec votre exploitation avant de partir." : "Soyez attentif, même si le ciel est calme au départ."}`,
    });
  return out;
}

/** Points d’attention tirés de la prévision. Seuils indicatifs, propres à l’application. */
export function alertesDe(etapes: Etape[]): Alerte[] {
  const out: Alerte[] = [];
  const ou = (f: (m: NonNullable<Etape["meteo"]>) => boolean) => [...new Set(etapes.filter((e) => e.meteo && f(e.meteo)).map((e) => e.lieu))].join(", ");
  const orage = ou((m) => m.risque.orage);
  if (orage) out.push({ ton: "critical", titre: `Orage prévu : ${orage}`, conseil: "Pas de dépotage pendant l’orage. Appliquez la consigne du site." });
  const forte = ou((m) => m.risque.debitMax >= 7.5);
  if (forte) out.push({ ton: "critical", titre: `Forte pluie : ${forte}`, conseil: "Réduisez l’allure et ne franchissez jamais un radier submergé." });
  // Le modèle, à grandes mailles, sous-estime souvent les cumuls sur le relief : on retient aussi le risque qu’il annonce.
  const possible = ou((m) => m.risque.debitMax < 7.5 && m.risque.forteAnnoncee);
  if (possible) out.push({ ton: "high", titre: `Forte pluie possible : ${possible}`, conseil: "Augmentez les distances et ne franchissez jamais un radier submergé." });
  const pluie = ou((m) => !m.risque.forteAnnoncee && m.risque.debitMax >= 1 && m.risque.debitMax < 7.5);
  if (pluie) out.push({ ton: "high", titre: `Pluie : ${pluie}`, conseil: "Chaussée glissante : augmentez les distances de sécurité." });
  const vent = ou((m) => m.risque.ventMax >= 40);
  if (vent) out.push({ ton: "high", titre: `Vent soutenu : ${vent}`, conseil: "Les rafales seront plus fortes. Attention avec une citerne vide." });
  const brume = ou((m) => m.ciel === "brume");
  if (brume) out.push({ ton: "high", titre: `Brouillard : ${brume}`, conseil: "Allumez les feux et adaptez l’allure à la visibilité." });
  return out;
}

export type Trajet = {
  de: Lieu; vers: Lieu; depart: Date; passee: boolean;
  itineraire: Itineraire | null; etapes: Etape[]; alertes: Alerte[]; vigilance: Vigilance | null; meteoComplete: boolean; majLe: Date | null;
};

export async function preparerTrajet(ctx: Ctx, d: Demande): Promise<Trajet | { erreur: string }> {
  if (d.de === d.vers) return { erreur: "Le départ et l’arrivée sont identiques. Choisissez une autre destination." };
  const [de, vers] = await Promise.all([resoudreLieu(ctx, d.de), resoudreLieu(ctx, d.vers)]);
  if ("erreur" in de) return de;
  if ("erreur" in vers) return vers;
  const { depart, passee } = heureDepart(d);
  const itineraire = await calculerItineraire(de, vers);

  // Départ, deux points de passage et arrivée. Sans itinéraire : les deux extrémités, à l’heure du départ.
  const jalons: { lieu: string; lat: number; lon: number; a: Date }[] = [{ lieu: de.nom, lat: de.lat, lon: de.lon, a: depart }];
  if (itineraire) {
    const n = itineraire.points.length - 1;
    for (const part of [1 / 3, 2 / 3]) {
      const [lon, lat] = itineraire.points[Math.round(n * part)];
      const nom = communeLaPlusProche(lat, lon).nom;
      if (nom !== communeLaPlusProche(vers.lat, vers.lon).nom && !jalons.some((j) => j.lieu === nom)) jalons.push({ lieu: nom, lat, lon, a: new Date(depart.getTime() + itineraire.dureeMin * 60_000 * part) });
    }
  }
  jalons.push({ lieu: vers.nom, lat: vers.lat, lon: vers.lon, a: new Date(depart.getTime() + (itineraire?.dureeMin ?? 0) * 60_000) });

  // Communes traversées, pour les zones de vigilance. Sans itinéraire, toute l’île compte.
  const communes = itineraire
    ? [...new Set([[de.lon, de.lat], ...itineraire.points, [vers.lon, vers.lat]].map(([lon, lat]) => communeLaPlusProche(lat, lon).nom))]
    : COMMUNES.map((c) => c.nom);
  const [vigilance, ...res] = await Promise.all([
    vigilanceTrajet(communes, depart, jalons.at(-1)!.a),
    ...jalons.map((j) => meteoEtape(j.lieu, j.lat, j.lon, j.a)),
  ]);
  const etapes = res.map((r) => r.etape);
  const majs = res.flatMap((r) => (r.majLe ? [r.majLe.getTime()] : []));
  return {
    de, vers, depart, passee, itineraire, etapes,
    alertes: [...(vigilance ? alertesVigilance(vigilance) : []), ...alertesDe(etapes)],
    vigilance,
    meteoComplete: etapes.every((e) => e.meteo),
    majLe: majs.length ? new Date(Math.min(...majs)) : null,
  };
}
