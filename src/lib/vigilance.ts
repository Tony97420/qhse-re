import "server-only";
import { inflateRawSync } from "node:zlib";

/**
 * Vigilance officielle de Météo-France pour La Réunion : fichier CDPV95FMEE du flux outre-mer de l’API DPVigilance.
 * Il faut une clé (METEOFRANCE_API_KEY), gratuite, créée sur portail-api.meteofrance.fr.
 * Sans clé, en cas de panne ou de fichier inattendu, on répond « inconnue » : jamais « pas de vigilance ».
 */
const URL_VIGILANCE = process.env.VIGILANCE_URL || "https://public-api.meteofrance.fr/public/DPVigilance/v1/vigilanceom/flux/dernier";
const HEURE = 3_600_000;

/** Zones terrestres et communes (dispositif ORSEC « vigilances » de la préfecture de La Réunion). */
const ZONES: Record<string, { nom: string; communes: string[] }> = {
  "VIGI974-11": { nom: "Nord", communes: ["Saint-Denis", "Sainte-Marie"] },
  "VIGI974-12": { nom: "Est", communes: ["Sainte-Suzanne", "Saint-André", "Salazie", "Bras-Panon", "Saint-Benoît", "La Plaine-des-Palmistes", "Sainte-Rose"] },
  "VIGI974-13": { nom: "Sud-Est", communes: ["Saint-Philippe", "Saint-Joseph"] },
  "VIGI974-14": { nom: "Sud", communes: ["Petite-Île", "Saint-Pierre", "Le Tampon", "Entre-Deux", "Saint-Louis", "Cilaos", "L’Étang-Salé", "Les Avirons"] },
  "VIGI974-15": { nom: "Ouest", communes: ["Saint-Leu", "Les Trois-Bassins", "Saint-Paul", "Le Port", "La Possession"] },
};

const PHENOMENES: Record<string, string> = { "1": "vent violent", "12": "fortes pluies et orages" };
const COULEURS: Record<number, string> = { 2: "jaune", 3: "orange", 4: "rouge" };
const CYCLONE: Record<number, string> = { 6: "Phase de sauvegarde cyclonique", 7: "Pré-alerte cyclonique", 8: "Alerte cyclonique orange", 9: "Alerte cyclonique rouge", 10: "Alerte cyclonique violette" };
/** De la moins grave à la plus grave. */
const GRAVITE_CYCLONE = [-1, 6, 7, 8, 9, 10];

export type Vigilance = { emiseLe: Date; cyclone: { niveau: number; texte: string } | null; niveaux: { niveau: number; couleur: string; phenomene: string; zones: string[] }[] };

type Phenomene = { phenomenon_id?: string | number; phenomenon_max_color_id?: string | number };
type Domaine = { domain_id?: string; phenomenon_items?: Phenomene[] };
type Bloc = { debut: number; fin: number; domaines: Domaine[] };
type Bulletin = { emiseLe: Date; blocs: Bloc[] };

/** Lit un fichier d’une archive ZIP d’après la fin de son nom. */
export function lireZip(zip: Buffer, motif: RegExp): Buffer | null {
  const fin = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (fin < 0) throw new Error("archive illisible");
  let p = zip.readUInt32LE(fin + 16);
  for (let i = zip.readUInt16LE(fin + 10); i > 0 && zip.readUInt32LE(p) === 0x02014b50; i--) {
    const methode = zip.readUInt16LE(p + 10);
    const taille = zip.readUInt32LE(p + 20);
    const [n, extra, com] = [zip.readUInt16LE(p + 28), zip.readUInt16LE(p + 30), zip.readUInt16LE(p + 32)];
    const local = zip.readUInt32LE(p + 42);
    if (motif.test(zip.toString("utf8", p + 46, p + 46 + n))) {
      const debut = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
      const brut = zip.subarray(debut, debut + taille);
      return methode === 8 ? inflateRawSync(brut, { maxOutputLength: 5_000_000 }) : Buffer.from(brut);
    }
    p += 46 + n + extra + com;
  }
  return null;
}

/** Repère les blocs « domain_ids » et leur période de validité, où qu’ils soient dans le fichier. */
export function lireBulletin(json: unknown): Bulletin {
  let emise = NaN;
  const blocs: Bloc[] = [];
  const visiter = (o: unknown, debut: number, fin: number) => {
    if (Array.isArray(o)) return o.forEach((x) => visiter(x, debut, fin));
    if (!o || typeof o !== "object") return;
    const r = o as Record<string, unknown>;
    const date = (k: string, defaut: number) => (typeof r[k] === "string" && !Number.isNaN(Date.parse(r[k])) ? Date.parse(r[k]) : defaut);
    if (Number.isNaN(emise)) emise = date("update_time", NaN);
    const d = date("begin_validity_time", debut);
    const f = date("end_validity_time", fin);
    if (Array.isArray(r.domain_ids)) blocs.push({ debut: d, fin: f, domaines: r.domain_ids as Domaine[] });
    else Object.values(r).forEach((x) => visiter(x, d, f));
  };
  visiter(json, NaN, NaN);
  if (Number.isNaN(emise) || !blocs.length) throw new Error("fichier de vigilance inattendu");
  // Sans période écrite, un bulletin vaut 24 h après son émission.
  return { emiseLe: new Date(emise), blocs: blocs.map((b) => ({ ...b, debut: Number.isNaN(b.debut) ? emise : b.debut, fin: Number.isNaN(b.fin) ? emise + 24 * HEURE : b.fin })) };
}

const niveauDe = (d: Domaine | undefined, id: string) => {
  const p = d?.phenomenon_items?.find((x) => String(x.phenomenon_id) === id);
  return p ? Number(p.phenomenon_max_color_id) : NaN;
};

/** Vigilance des communes traversées entre deux heures. Lève une erreur si le bulletin ne permet pas de conclure. */
export function vigilanceSur(b: Bulletin, communes: string[], de: Date, a: Date): Vigilance {
  const blocs = b.blocs.filter((x) => x.debut <= a.getTime() && x.fin > de.getTime());
  if (!blocs.length || Math.max(...blocs.map((x) => x.fin)) < a.getTime()) throw new Error("bulletin sans information pour cette heure");
  const zones = Object.entries(ZONES).filter(([, z]) => z.communes.some((c) => communes.includes(c)));
  const parNiveau = new Map<string, Vigilance["niveaux"][number]>();
  let cyclone = -1;
  for (const { domaines } of blocs) {
    const alerte = niveauDe(domaines.find((d) => d.domain_id === "VIGI974"), "10");
    if (Number.isNaN(alerte)) throw new Error("alerte cyclonique absente du bulletin");
    if (CYCLONE[alerte] && GRAVITE_CYCLONE.indexOf(alerte) > GRAVITE_CYCLONE.indexOf(cyclone)) cyclone = alerte;
    for (const [id, z] of zones) {
      for (const [ph, nom] of Object.entries(PHENOMENES)) {
        const n = niveauDe(domaines.find((d) => d.domain_id === id), ph);
        // Pendant une alerte cyclonique, Météo-France ne cote plus la pluie ni le vent (-1).
        if (!(n >= 1 && n <= 4) && !(n === -1 && alerte > 7)) throw new Error(`niveau illisible pour ${id}, phénomène ${ph}`);
        if (!COULEURS[n]) continue;
        const cle = `${n}-${ph}`;
        const v = parNiveau.get(cle) ?? { niveau: n, couleur: COULEURS[n], phenomene: nom, zones: [] };
        if (!v.zones.includes(z.nom)) v.zones.push(z.nom);
        parNiveau.set(cle, v);
      }
    }
  }
  return { emiseLe: b.emiseLe, cyclone: CYCLONE[cyclone] ? { niveau: cyclone, texte: CYCLONE[cyclone] } : null, niveaux: [...parNiveau.values()].sort((x, y) => y.niveau - x.niveau) };
}

let cache: { expire: number; b: Bulletin | null } | null = null;

async function dernierBulletin(): Promise<Bulletin | null> {
  const cle = process.env.METEOFRANCE_API_KEY;
  if (!cle) return null;
  if (cache && cache.expire > Date.now()) return cache.b;
  let b: Bulletin | null = null;
  try {
    const r = await fetch(URL_VIGILANCE, { headers: { apikey: cle, accept: "*/*" }, signal: AbortSignal.timeout(8_000), cache: "no-store" });
    if (!r.ok) throw new Error(`réponse ${r.status}`);
    const f = lireZip(Buffer.from(await r.arrayBuffer()), /CDPV95.?FMEE/i);
    if (!f) throw new Error("fichier de La Réunion absent de l’archive");
    b = lireBulletin(JSON.parse(f.toString("utf8")));
  } catch (e) {
    console.error("Vigilance Météo-France indisponible", e);
  }
  cache = { b, expire: Date.now() + (b ? 5 : 1) * 60_000 };
  return b;
}

/** Vigilance officielle sur le trajet, ou null si elle n’a pas pu être vérifiée. */
export async function vigilanceTrajet(communes: string[], de: Date, a: Date): Promise<Vigilance | null> {
  const b = await dernierBulletin();
  if (!b) return null;
  try {
    return vigilanceSur(b, communes, de, a);
  } catch (e) {
    console.error("Vigilance Météo-France non exploitable", e);
    return null;
  }
}
