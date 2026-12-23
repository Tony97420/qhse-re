// Lecture d’un planning Excel dans le navigateur : le fichier n’est jamais envoyé au serveur.
// Les plannings contiennent aussi les congés et arrêts de travail ; seules les lignes de mission en sortent.
import type { Worksheet } from "exceljs";

export type LigneLue = {
  section: string;
  activite: string;
  nom: string;
  creneau: string;
  horaire: string;
  vehicule: string;
  remorque: string;
  mission: string;
  client: string;
  voyages: string;
  consigne: string;
};

/** Onglet mis à plat : texte de chaque cellule (vide si elle est couverte par une fusion) et groupe de la colonne A. */
export type Feuille = { nom: string; lignes: string[][]; groupes: string[]; blocs: number[] };
export type PlanningLu = { date: string; lignes: LigneLue[]; sections: string[]; ignores: string[] };

const PLAQUE = /^(?:[A-Z]{2}[\s-]*\d{3}[\s-]*[A-Z]{2}|\d{2,4}[\s-]*[A-Z]{2,3})$/;
const HEURE = /\b(\d{1,2})\s*[Hh:]\s*(\d{2})?\b/;
const ONGLET_IGNORE = /recap|dispo|cong[eé]|absen/i;
const BLOC_IGNORE = /^(information|chauffeurs?\b|v[eé]hicules?\b|man[oœ]uvres?\b|absen|arr[eê]t|en cours|pr[eé]vision)/i;
/** Congé ou arrêt noté à côté d’un véhicule, comme « NOM = CP » : jamais repris. */
const ABSENCE = /=\s*(CP|AM|AT|RTT|CONG[EÉ]S?|MALADIE|ARR[EÊ]T)\s*$/i;
const VOYAGES = /^(\d+(?:\s*\+\s*\d+)*\s*V?|\d+\s+ROTATIONS?)$/i;
const SANS_OBJET = /^(X|OK|Ø|-|\.)?$/i;

const net = (s: string) => s.replace(/[ \t\u00a0]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{2,}/g, "\n").trim();
const morceaux = (s: string) => s.split("\n").map((x) => x.trim());
const estPlaque = (s: string) => PLAQUE.test(s.trim().toUpperCase());
const aPlaque = (s: string) => morceaux(s).some(estPlaque);

/** « gk516hl » ou « GK-516 HL » devient « GK-516-HL », comme dans la flotte. */
export function immatriculation(s: string) {
  const t = net(s).toUpperCase();
  const m = t.match(/^([A-Z]{2})[\s-]*(\d{3})[\s-]*([A-Z]{2})$/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : t;
}

function heure(s: string) {
  const m = s.match(HEURE);
  return m && Number(m[1]) < 24 && Number(m[2] ?? 0) < 60 ? `${m[1].padStart(2, "0")}:${m[2] ?? "00"}` : "";
}

/** Date écrite dans le titre des onglets, sinon dans le nom du fichier. */
export function dateDuPlanning(textes: string[]) {
  for (const t of textes) {
    const m = t.match(/(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/._\s]+(\d{4})/);
    if (!m) continue;
    const iso = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    const d = new Date(`${iso}T00:00:00Z`);
    if (!Number.isNaN(d.getTime()) && d.toISOString().startsWith(iso)) return iso;
  }
  return "";
}

/** Repère les colonnes : le premier rang de plaques est le véhicule, puis remorque, chauffeur, client. */
function colonnes(f: Feuille) {
  const largeur = Math.max(0, ...f.lignes.map((l) => l.length));
  const plaques = Array.from({ length: largeur }, (_, c) => (c === 0 ? 0 : f.lignes.filter((l) => aPlaque(l[c] ?? "")).length));
  const max = Math.max(0, ...plaques);
  if (max === 0) {
    // Équipe sans véhicule (manutention) : les noms sont dans la dernière colonne de texte.
    let nom = -1;
    for (let c = 2; c < largeur; c++) if (f.lignes.slice(2).some((l) => /[A-Za-zÀ-ÿ]{2}/.test(l[c] ?? ""))) nom = c;
    return nom < 0 ? null : { vehicule: nom, remorque: -1, noms: [nom], client: -1 };
  }
  const vehicule = plaques.findIndex((n) => n >= max * 0.4);
  const croix = f.lignes.some((l) => aPlaque(l[vehicule] ?? "") && /^\s*X\s*$/i.test(l[vehicule + 1] ?? ""));
  if (plaques[vehicule + 1] > 0 || croix) return { vehicule, remorque: vehicule + 1, noms: [vehicule + 2], client: vehicule + 3 };
  return { vehicule, remorque: -1, noms: [vehicule + 1, vehicule + 2], client: -1 };
}

function lireFeuille(f: Feuille): LigneLue[] {
  const col = colonnes(f);
  if (!col) return [];
  const sansVehicule = col.vehicule === col.noms[0];
  const sorties: LigneLue[] = [];
  const blocDe = new Map<LigneLue, number>();
  // « 2 | QO - CDS » vaut pour deux camions : la mission se reporte sur les lignes suivantes laissées vides.
  let report = { texte: "", bloc: -1, reste: 0 };

  f.lignes.forEach((l, i) => {
    if (i < 2 || BLOC_IGNORE.test(net(f.groupes[i]))) return;
    const repris = report.reste > 0 && report.bloc === f.blocs[i] && !net(l[1] ?? "") && !net(l[2] ?? "");
    const v = (c: number) => (c < 0 ? "" : c === 2 && repris ? report.texte : (l[c] ?? ""));
    const brutV = sansVehicule ? "" : v(col.vehicule);
    // Ligne de titres, ou permanence du bureau (« MAT = NOM »).
    if (/^\s*tracteur\s*$/i.test(brutV)) return;
    const brutNoms = col.noms.map(v).map((s) => (/[A-Za-zÀ-ÿ]{2}/.test(s) && !s.includes("=") ? s : ""));
    if (!aPlaque(brutV) && col.noms.some((c) => v(c).includes("="))) return;
    const aNom = brutNoms.some(Boolean);

    // Mission : tout le texte entre la colonne A et le véhicule.
    const missions: string[] = [];
    let horaire = "";
    let voyages = "";
    for (let c = 1; c < col.vehicule; c++) {
      const t = net(v(c));
      if (!t || ABSENCE.test(t) || /^semi-citerne$/i.test(t)) continue;
      if (VOYAGES.test(t) && (!/^\d+$/.test(t) || (c === col.vehicule - 1 && c > 1))) { voyages = t; continue; }
      if (/^[\d\s]+$/.test(t)) continue;
      if (t.length < 40 && !horaire) horaire = heure(t);
      const reste = t.length < 40 && horaire ? net(t.replace(HEURE, "").replace(/^d[eé]p(ar)?t\b\.?/i, "")) : t;
      if (reste) missions.push(reste);
    }
    const mission = missions.join("\n");
    const rem = v(col.remorque);
    const aRemorque = aPlaque(rem);
    const aVehicule = !!net(brutV) && !SANS_OBJET.test(net(brutV));

    if (!aNom && !aVehicule && !aRemorque) {
      // Suite d’un bloc : description, contact ou observation, valable pour toutes les lignes du bloc.
      const suite = net(l[2] ?? "").replace(/^observation\s*:\s*/i, "");
      if (suite && !ABSENCE.test(suite)) for (const s of sorties) if (blocDe.get(s) === f.blocs[i]) s.consigne = net(`${s.consigne}\n${suite}`);
      return;
    }

    const clientBrut = net(v(col.client));
    const tour = /^\d{1,2}$/.test(clientBrut) ? clientBrut : "";
    const client = /[A-Za-zÀ-ÿ]{2}/.test(clientBrut) && !SANS_OBJET.test(clientBrut) ? clientBrut : "";
    // Un véhicule sans chauffeur ne compte que s’il a une mission ou un client.
    if (!aNom && ((!mission && !client) || /en panne|garage/i.test(mission))) return;

    if (repris) report.reste--;
    else report = { texte: l[2] ?? "", bloc: f.blocs[i], reste: /^\d+$/.test(net(l[1] ?? "")) ? Number(l[1]) - 1 : 0 };

    const groupe = net(f.groupes[i]).replace(/\n/g, " ");
    const base = {
      section: f.nom,
      activite: /[A-Za-zÀ-ÿ]{2}/.test(groupe) ? groupe : f.nom,
      horaire,
      mission,
      client,
      voyages: tour ? `Tour ${tour}` : voyages,
      consigne: "",
    };
    const ajouter = (nom: string, creneau: string, veh: string, r: string) => {
      const ligne = { ...base, nom: net(nom), creneau, vehicule: SANS_OBJET.test(net(veh)) ? "" : immatriculation(veh), remorque: SANS_OBJET.test(net(r)) ? "" : immatriculation(r) };
      sorties.push(ligne);
      blocDe.set(ligne, f.blocs[i]);
    };

    const noms = brutNoms.flatMap((s) => (net(s).includes("\n") ? [] : [net(s)])).filter(Boolean);
    const multiples = brutNoms.find((s) => net(s).includes("\n"));
    if (multiples) {
      // Plusieurs équipiers dans la même case : chacun prend le véhicule écrit à la même hauteur.
      const rangs = morceaux(multiples), vs = morceaux(brutV), rs = morceaux(rem);
      rangs.forEach((n, k) => n && ajouter(n, "", vs[k] ?? "", rs[k] ?? ""));
      for (const n of noms) ajouter(n, "", brutV, rem);
      return;
    }
    if (noms.length === 0) { ajouter("", "", brutV, rem); return; }
    for (const n of noms) {
      const equipe = n.split("/").map((x) => x.trim()).filter(Boolean);
      const deuxPostes = equipe.length === 2 && (/\b(MAT|APM)\s*=/i.test(mission) || voyages.includes("+"));
      equipe.forEach((x, k) => ajouter(x, deuxPostes ? (k === 0 ? "Matin" : "Après-midi") : "", brutV, rem));
    }
  });
  return sorties;
}

export function lirePlanning(feuilles: Feuille[], nomFichier: string): PlanningLu {
  const lignes: LigneLue[] = [];
  const ignores: string[] = [];
  const sections: string[] = [];
  for (const f of feuilles) {
    const lues = ONGLET_IGNORE.test(f.nom) ? [] : lireFeuille(f);
    if (lues.length) sections.push(f.nom);
    else ignores.push(f.nom);
    lignes.push(...lues);
  }
  const date = dateDuPlanning([...feuilles.filter((f) => !ONGLET_IGNORE.test(f.nom)).flatMap((f) => f.lignes.slice(0, 2).flat()), nomFichier]);
  return { date, lignes, sections, ignores };
}

/** Met un onglet Excel à plat. */
export function aplatir(ws: Worksheet): Feuille {
  const lignes: string[][] = [];
  const groupes: string[] = [];
  const blocs: number[] = [];
  const nbLignes = Math.min(ws.rowCount, 1000);
  const nbCol = Math.min(ws.columnCount, 30);
  for (let r = 1; r <= nbLignes; r++) {
    const ligne: string[] = [];
    for (let c = 1; c <= nbCol; c++) {
      const cell = ws.getCell(r, c);
      const maitre = cell.master ?? cell;
      const texte = valeur(maitre.value);
      if (c === 1) { groupes.push(texte); blocs.push(Number(maitre.row)); }
      ligne.push(maitre.address === cell.address ? texte : "");
    }
    lignes.push(ligne);
  }
  return { nom: ws.name.trim(), lignes, groupes, blocs };
}

function valeur(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10).split("-").reverse().join("/");
  if (typeof v !== "object") return String(v);
  const o = v as { richText?: { text: string }[]; result?: unknown; text?: unknown; error?: string };
  if (o.richText) return o.richText.map((x) => x.text).join("");
  if ("result" in o) return valeur(o.result);
  if ("text" in o) return valeur(o.text);
  return "";
}

export async function lireFichier(f: File): Promise<PlanningLu> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await f.arrayBuffer());
  return lirePlanning(wb.worksheets.filter((w) => w.state === "visible").map(aplatir), f.name);
}
