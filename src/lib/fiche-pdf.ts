// Fiche PDF d’un contrôle, à la présentation des fiches Excel d’origine
// (EN-LOG 003, EN-LOG 013, EN-LOG 019) : mêmes colonnes, mêmes textes, mêmes cadres de signature.
import PDFDocument from "pdfkit";
import { SANCTIONS, conditionOk, type Equipement, type Item, type ReponseItem, type Reponses, type Section, type Structure } from "./grilles";

export type DonneesFiche = {
  code: string | null;
  titre: string;
  structure: Structure;
  reponses: Reponses;
  entete: Record<string, string>;
  vehicules: Equipement[];
  /** Date et heure du contrôle, déjà mises en forme. */
  jour: string;
  heure: string;
  jourIso: string;
  auteur: string;
  resultat: string;
  commentaire: string | null;
  signature: string | null;
  signatures: { signataire: string; nom: string; image: string | null; motif: string | null; le: string }[];
  logo: Buffer | null;
  photos: { libelle: string; image: Buffer }[];
};

type Style = { gras?: boolean; italique?: boolean; taille?: number; fond?: string; couleur?: string; centre?: boolean; droite?: boolean; souligne?: boolean; bord?: boolean; haut?: boolean };
type Cellule = string | ({ t: string } & Style);

const A4 = { l: 595.28, h: 841.89 };
const MARGE = 20;
const LARGEUR = A4.l - 2 * MARGE;
const PIED = 24;

// Caractères des polices PDF de base (WinAnsi) hors Latin-1.
const WIN = "€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ";
/** Les polices standard ne connaissent ni emojis ni alphabets non latins : on remplace plutôt que d’imprimer n’importe quoi. */
function net(t: string) {
  return [...t.normalize("NFC").replace(/[\u202f\u2009]/g, "\u00a0").replace(/\u2265/g, ">=").replace(/\u2264/g, "<=").replace(/\r/g, "").replace(/\t/g, " ")]
    .map((c) => (c === "\n" || (c >= " " && c <= "~") || (c >= "\u00a0" && c <= "\u00ff") || WIN.includes(c) ? c : c < " " || /[\u200b-\u200f\ufe0f]/.test(c) ? "" : "?"))
    .join("");
}

class Feuille {
  doc: PDFKit.PDFDocument;
  y = MARGE;
  /** Redessiné en haut de chaque nouvelle page (titres de colonnes). */
  reprise: (() => void) | null = null;
  /** Marge verticale totale dans une ligne de tableau. */
  aere = 5;
  constructor(public echelle: number, titre: string, auteur: string) {
    this.doc = new PDFDocument({ size: "A4", margin: 0, bufferPages: true, info: { Title: titre, Author: auteur, Creator: "QHSE.RE" } });
    this.doc.lineWidth(0.5);
  }
  private police(s: Style) {
    this.doc.font(s.gras ? "Helvetica-Bold" : s.italique ? "Helvetica-Oblique" : "Helvetica").fontSize((s.taille ?? 7.5) * this.echelle);
  }
  hauteur(t: string, l: number, s: Style = {}) {
    this.police(s);
    return t ? this.doc.heightOfString(net(t), { width: l - 5 }) : 0;
  }
  boite(x: number, y: number, l: number, h: number, t: string, s: Style = {}) {
    const d = this.doc;
    if (s.fond) d.rect(x, y, l, h).fill(s.fond);
    if (s.bord !== false) d.rect(x, y, l, h).stroke("#000000");
    if (!t) return;
    const ht = this.hauteur(t, l, s);
    d.fillColor(s.couleur ?? "#000000").text(net(t), x + 2.5, s.haut ? y + 2.5 : y + Math.max(1, (h - ht) / 2) + 0.4, { width: l - 5, align: s.centre ? "center" : s.droite ? "right" : "left", underline: s.souligne });
    d.fillColor("#000000");
  }
  place(h: number) {
    if (this.y + h <= A4.h - PIED) return;
    this.doc.addPage();
    this.doc.lineWidth(0.5);
    this.y = MARGE;
    this.reprise?.();
  }
  ligne(largeurs: number[], cellules: Cellule[], commun: Style = {}, min = 0) {
    const cs = cellules.map((c) => (typeof c === "string" ? { t: c, ...commun } : { ...commun, ...c }));
    const h = Math.max(min * this.echelle, ...cs.map((c, i) => this.hauteur(c.t, largeurs[i], c) + this.aere * this.echelle));
    this.place(h);
    let x = MARGE;
    cs.forEach((c, i) => {
      this.boite(x, this.y, largeurs[i], h, c.t, c);
      x += largeurs[i];
    });
    this.y += h;
  }
  image(src: Buffer | string, x: number, y: number, l: number, h: number) {
    try {
      this.doc.image(src as string, x, y, { fit: [l, h], align: "center", valign: "center" });
      return true;
    } catch {
      return false; // Format non lu (SVG, WebP) ou image abîmée : la fiche reste utilisable sans elle.
    }
  }
  /** Cadre de signature : libellé, image, nom et date. */
  cadre(x: number, y: number, l: number, h: number, libelle: string, qui: { nom: string; image: string | null; motif?: string | null; le: string } | undefined, fond?: string) {
    this.boite(x, y, l, h, "", { fond });
    this.boite(x, y, l, 12, libelle, { bord: false, gras: true, haut: true });
    if (!qui) return;
    // Cadre bas : la signature prend la moitié droite, sur toute la hauteur, pour rester lisible.
    if (qui.image) {
      if (h < 45) this.image(qui.image, x + l / 2, y + 2, l / 2 - 4, h - 4);
      else this.image(qui.image, x + 6, y + 13, l - 12, h - 25);
    }
    else this.boite(x, y + 13, l, h - 25, `Non signé : ${qui.motif ?? ""}`, { bord: false, taille: 6.5 });
    this.boite(x, y + h - 11, h < 45 && qui.image ? l / 2 : l, 10, `${qui.nom}, ${qui.le}`, { bord: false, taille: 6 });
  }
  fin(): Promise<Buffer> {
    const { start, count } = this.doc.bufferedPageRange();
    for (let i = start; i < start + count; i++) {
      this.doc.switchToPage(i);
      this.doc.font("Helvetica").fontSize(6.5).fillColor("#000000").text(`page ${i + 1}/${count}`, MARGE, A4.h - 15, { width: LARGEUR, align: "center" });
    }
    return new Promise((ok, ko) => {
      const morceaux: Buffer[] = [];
      this.doc.on("data", (b: Buffer) => morceaux.push(b));
      this.doc.on("end", () => ok(Buffer.concat(morceaux)));
      this.doc.on("error", ko);
      this.doc.end();
    });
  }
}

const part = (...p: number[]) => {
  const t = p.reduce((a, b) => a + b, 0);
  return p.map((x) => (x / t) * LARGEUR);
};
const fr = (iso: string | undefined) => (iso ? iso.split("-").reverse().join("/") : "");

/** Observation saisie, avec la suite donnée quand le contrôleur l’a choisie. */
function observation(rep: ReponseItem | undefined) {
  return [rep?.r === "non_conforme" && rep.sanction ? SANCTIONS[rep.sanction] : "", rep?.commentaire?.trim(), rep?.date ? `Validité : ${fr(rep.date)}` : ""].filter(Boolean).join("\n");
}

/** Toutes les sections de la fiche, points figés compris, avec l’indication des sections non demandées. */
function sections(d: DonneesFiche): { sec: Section; demandee: boolean; items: Item[] }[] {
  return d.structure.sections
    .filter((sec) => conditionOk(sec.condition, d.vehicules))
    .map((sec) => ({ sec, demandee: !sec.siEntete || d.entete[sec.siEntete.champ] === sec.siEntete.valeur, items: sec.items.filter((it) => conditionOk(it.condition, d.vehicules)) }));
}

const signataire = (d: DonneesFiche, id: string) => d.signatures.find((s) => s.signataire === id);
const auteur = (d: DonneesFiche) => ({ nom: d.auteur, image: d.signature, motif: null, le: `${d.jour} ${d.heure}` });

// ---------- EN-LOG 003, Safe to Load ----------
function safeToLoad(f: Feuille, d: DonneesFiche) {
  const e = d.entete;
  const fiche = d.structure.fiche!;
  const tiers = part(1, 2, 1);
  f.ligne(tiers, [{ t: e._groupe ?? "", taille: 7 }, { t: "ENREGISTREMENT LOGISTIQUE", taille: 10, centre: true }, { t: `${d.code ?? ""}\n${fiche.revision ?? ""}`, taille: 7, droite: true }], { bord: false });
  f.y += 2;
  f.boite(MARGE, f.y, LARGEUR, 42, fiche.titre ?? d.titre, { gras: true, taille: 11, centre: true });
  if (d.logo) f.image(d.logo, MARGE + 8, f.y + 4, 110, 34);
  f.y += 46;
  f.ligne([LARGEUR * 0.64], [{ t: fiche.sousTitre ?? "", gras: true, centre: true, taille: 8.5 }], {}, 18);
  f.y += 8;
  const id = part(46, 15.5, 36.5);
  f.ligne(id, [`Lieu de contrôle :\n${e._site ?? ""}`, `Transporteur :\n${e._transporteur ?? ""}`, `N° Immatriculation :\nTracteur : ${e._tracteur ?? ""}`], { gras: true, haut: true }, 28);
  f.ligne(id, [`Date et heure de contrôle :\n${d.jour} à ${d.heure}`, `Chauffeur :\n${e.chauffeur ?? ""}`, `Remorque : ${e._remorque ?? ""}`], { gras: true, haut: true }, 28);
  f.y += 8;

  const cols = part(4.1, 47, 7.8, 8.6, 12.1, 30, 62);
  const titres = () => {
    const [n, des, oui, non] = cols;
    const s: Style = { gras: true, centre: true, taille: 6.5 };
    const x = MARGE + n + des;
    f.ligne(cols, ["N°", "DESIGNATION", "", "", "SANCTION", "OBSERVATIONS", "NOTES EXPLICATIVES"].map((t, i) => ({ t, bord: i !== 2 && i !== 3 })), s, 22);
    const h = 22 * f.echelle;
    f.boite(x, f.y - h, oui + non, h / 2, "ACCEPTABLE", s);
    f.boite(x, f.y - h / 2, oui, h / 2, "OUI", s);
    f.boite(x + oui, f.y - h / 2, non, h / 2, "NON", s);
  };
  titres();
  f.reprise = titres;
  sections(d).forEach(({ sec, items }, i) => {
    if (i > 0) f.y += 5;
    f.ligne(cols, [{ t: i > 0 ? `${String.fromCharCode(65 + i)}.` : "", gras: true }, { t: sec.titre, gras: true, centre: true, fond: "#00FF00", couleur: "#000000" }, "", "", "", "", ""]);
    for (const it of items) {
      const rep = d.reponses[it.id];
      f.ligne(
        cols,
        [
          it.repere ?? "", it.libelle,
          { t: rep?.r === "conforme" ? "X" : "", gras: true, centre: true, taille: 9 },
          { t: rep?.r === "non_conforme" ? "X" : "", gras: true, centre: true, taille: 9, couleur: "#C00000" },
          { t: it.sanction ? "Dern.Ch/R" : "Refusé" }, observation(rep), it.aide ?? "",
        ],
        { fond: it.surligne ? "#CCFFFF" : undefined, taille: 7 },
        15,
      );
    }
  });
  f.reprise = null;

  const H = 136;
  f.y += 8;
  f.place(H);
  const y = f.y;
  const [a, b, c] = [LARGEUR * 0.3, LARGEUR * 0.33, LARGEUR * 0.37];
  const refuse = d.resultat === d.structure.verdicts?.refus;
  const cases: [string, string, boolean][] = [["Véhicule    ACCEPTE", "#00FF00", !refuse], ["Véhicule   REFUSE", "#FF0000", refuse]];
  cases.forEach(([t, fond, coche], i) => {
    f.boite(MARGE, y + i * 34, a - 30, 20, t, { gras: true, centre: true, fond, couleur: i ? "#FFFFFF" : "#000000" });
    f.boite(MARGE + a - 30, y + i * 34, 22, 20, coche ? "X" : "", { gras: true, centre: true, taille: 11 });
  });
  if (d.resultat === d.structure.verdicts?.reserve) f.boite(MARGE, y + 68, a - 8, 16, d.resultat, { gras: true, centre: true, bord: false });
  const obs = `OBSERVATION :\n${d.commentaire ?? ""}`;
  // Un long commentaire continue sur une page à part plutôt que d’être coupé.
  const long = f.hauteur(obs, b) > 66;
  f.boite(MARGE + a, y, b, 68, long ? "OBSERVATION : voir page suivante" : obs, { haut: true });
  f.cadre(MARGE + a + b, y, c, 34, "Signature du contrôleur", auteur(d), "#FFFF99");
  f.cadre(MARGE + a + b, y + 34, c, 34, "Signature du chauffeur", signataire(d, "chauffeur"), "#FFFF99");
  f.cadre(MARGE + a, y + 74, b, 58, "Signature du Responsable QHSE", signataire(d, "qhse"), "#DCE6F1");
  f.cadre(MARGE + a + b + 4, y + 74, c - 4, 58, "Signature de la Direction", signataire(d, "direction"), "#DCE6F1");
  f.y += H;
  return long;
}

function suiteCommentaire(f: Feuille, texte: string) {
  f.place(A4.h);
  f.ligne([LARGEUR], [{ t: "Observations", gras: true, taille: 9 }], { bord: false });
  for (const p of texte.split("\n")) f.ligne([LARGEUR], [p], { bord: false });
}

// ---------- EN-LOG 013, audit opérationnel ----------
function audit(f: Feuille, d: DonneesFiche) {
  f.aere = 3.6;
  const e = d.entete;
  const fiche = d.structure.fiche!;
  const y0 = f.y;
  const [g, m, r] = [LARGEUR * 0.22, LARGEUR * 0.56, LARGEUR * 0.22];
  f.boite(MARGE, y0, g, 36, d.logo ? "" : e._emetteur ?? "", { centre: true, taille: 10 });
  if (d.logo && !f.image(d.logo, MARGE + 4, y0 + 3, g - 8, 30)) f.boite(MARGE, y0, g, 36, e._emetteur ?? "", { centre: true, taille: 10 });
  f.boite(MARGE + g, y0, m, 22, "ENREGISTREMENT LOGISTIQUE", { centre: true, taille: 10 });
  f.boite(MARGE + g, y0 + 22, m, 14, fiche.titre ?? d.titre, { centre: true, taille: 8.5 });
  [d.code ?? "", "", fiche.revision ?? ""].forEach((t, i) => f.boite(MARGE + g + m, y0 + i * 12, r, 12, t, { centre: true, taille: 7 }));
  f.y = y0 + 39;
  const prevu = (t: string) => `${e.audit === t ? "[X]" : "[  ]"} ${t}`;
  const moitie = [LARGEUR * 0.58, LARGEUR * 0.42];
  const immat = [e._tracteur, e._remorque].filter(Boolean).join(" + ");
  for (const l of [
    [`Transporteur : ${e._transporteur ?? ""}`, `Date de l'audit : ${d.jour} à ${d.heure}`],
    [`Chauffeur : ${e.chauffeur ?? ""}`, `Site de contrôle : ${e._site ?? ""}`],
    [`Type de véhicule : ${e._type ?? ""}`, `NOM de l'auditeur : ${d.auteur}`],
    [`Immatriculation : ${immat}`, `Audit :  ${prevu("inopiné")}     ${prevu("prévenu")}`],
  ]) f.ligne(moitie, l, { bord: false, gras: true, taille: 7 });
  f.ligne([LARGEUR], [{ t: "C= Conforme                 NC = Non Conforme            RO = Règle d'or", centre: true, taille: 6.5 }], { bord: false });

  const cols = part(64, 5, 5, 5, 33, 7.5, 31);
  const titres = () =>
    f.ligne(cols, [{ t: "", bord: false }, { t: "C", fond: "#EBF1DE" }, { t: "NC", fond: "#E4DFEC" }, { t: "NA", fond: "#DDD9C4" }, { t: "Observations", fond: "#C5D9F1" }, { t: "RO", fond: "#C5D9F1" }, { t: "Commentaire - Auditeur (trice)", fond: "#9BBB59" }], { gras: true, centre: true, taille: 6.5 });
  titres();
  f.reprise = titres;
  for (const { sec, items } of sections(d)) {
    f.ligne([LARGEUR], [{ t: sec.titre, gras: true, souligne: true, fond: "#F2DCDB", taille: 7 }]);
    for (const it of items) {
      const rep = d.reponses[it.id];
      const x = (oui: boolean, couleur?: string): Cellule => ({ t: oui ? "X" : "", gras: true, centre: true, taille: 8, couleur });
      f.ligne(
        cols,
        [it.libelle, x(rep?.r === "conforme"), x(rep?.r === "non_conforme", "#C00000"), x(rep?.r === "sans_objet" || !!it.fige), { t: it.precision ?? "", gras: true, taille: 5.8 }, { t: it.repere ?? "", gras: true, centre: true, taille: 6 }, observation(rep)],
        { taille: 6.8 },
      );
    }
  }
  f.reprise = null;
  const obs = `Observations particulières :\n${d.commentaire ?? ""}`;
  const long = f.hauteur(obs, LARGEUR, { taille: 7 }) > 120;
  f.ligne([LARGEUR], [{ t: long ? "Observations particulières : voir page suivante" : obs, taille: 7, haut: true }], {}, 34);
  const H = 52;
  f.y += 3;
  f.place(H);
  const l = LARGEUR / 3;
  f.cadre(MARGE, f.y, l, H, "Signature du Chauffeur", signataire(d, "chauffeur"));
  f.cadre(MARGE + l, f.y, l, H, "Signature de l'auditeur", auteur(d));
  f.cadre(MARGE + 2 * l, f.y, l, H, "Signature du Responsable HSE", signataire(d, "hse"));
  f.y += H;
  return long;
}

// ---------- EN-LOG 019, Safe to Operate ----------
/** Âge en années et mois à la date de l’inspection. */
export function ageVehicule(mec: string | undefined, jour: string) {
  if (!mec) return "";
  const [a1, m1, j1] = mec.split("-").map(Number);
  const [a2, m2, j2] = jour.split("-").map(Number);
  const mois = (a2 - a1) * 12 + (m2 - m1) - (j2 < j1 ? 1 : 0);
  if (mois < 0) return "";
  const [a, m] = [Math.floor(mois / 12), mois % 12];
  return [a ? `${a} an${a > 1 ? "s" : ""}` : "", m || !a ? `${m} mois` : ""].filter(Boolean).join(" et ");
}

function safeToOperate(f: Feuille, d: DonneesFiche) {
  const e = d.entete;
  const fiche = d.structure.fiche!;
  const aSectionF = d.structure.sections.some((s) => s.siEntete);
  const deux = part(60, 40);
  f.ligne(deux, [{ t: "Vivo Energy", gras: true, taille: 13 }, { t: fiche.sousTitre ?? "", droite: true, taille: 8 }], { bord: false });
  f.ligne([LARGEUR], [{ t: fiche.titre ?? d.titre, gras: true, taille: 10, couleur: "#FF0000" }], { bord: false });
  const complet = aSectionF ? "A,B,C,D,E" : "A,B,C,D";
  f.ligne([LARGEUR], [{ t: `New to Vivo Energy Service: Complete sections ${complet}${aSectionF ? ",F" : ""}\nStOP Renewal: Complete sections ${complet}`, italique: true, couleur: "#666666", taille: 7 }], { bord: false });
  const id = part(30, 70);
  const yId = f.y;
  const lignes: [string, string][] = [
    ["Inspecté par:", d.auteur],
    ["Date d'inspection:", `${d.jour}${e.inspection ? ` (${e.inspection})` : ""}`],
    ["Age du véhiule le jour du STO:", ageVehicule(e._mec, d.jourIso)],
    ["Immatriculation:", e._tracteur ?? ""],
    ["Transporteur:", e._transporteur ?? ""],
    ["Réussi / échoué:", d.resultat],
    ["OU / Dépôt:", e.depot?.trim() || "REUNION"],
    ["Marque et modèle du véhicule:", e._marque ?? ""],
    ["Année de fabrication / date première immatriculation:", fr(e._mec)],
    ...(d.structure.entete.some((c) => c.id === "compteur") ? ([["Relevé du compteur kilométrique:", e.compteur ?? ""]] as [string, string][]) : []),
  ];
  for (const [a, b] of lignes) f.ligne(id, [{ t: a, gras: true, fond: "#92D050" }, { t: b, gras: a.startsWith("Réussi"), couleur: b === d.structure.verdicts?.refus ? "#C00000" : undefined }], { taille: 7 });
  if (d.signature) f.image(d.signature, MARGE + LARGEUR - 116, yId + 2, 112, 44);

  const cols = part(30, 74, 15, 38);
  const mots = { conforme: "Satisfactory", non_conforme: "Unsatisfactory", sans_objet: "Not applicable", a_reporter: "Unsatisfactory" } as const;
  const titres = () => f.ligne(cols, ["Item", "Description", "Checked", "Comments"], { gras: true, centre: true, fond: "#00B0F0", couleur: "#FFFFFF", taille: 7 });
  for (const { sec, demandee, items } of sections(d)) {
    f.y += 8;
    f.reprise = null;
    f.place(60);
    f.ligne([LARGEUR], [{ t: sec.titre, gras: true, centre: true, fond: "#92D050", taille: 9 }]);
    if (!demandee) {
      f.ligne([LARGEUR], [{ t: `Section non demandée : ${e[sec.siEntete!.champ] ?? ""}`, italique: true }]);
      continue;
    }
    titres();
    f.reprise = titres;
    for (const it of items) {
      const rep = d.reponses[it.id];
      const r = it.fige ? "sans_objet" : rep?.r;
      f.ligne(cols, [{ t: it.repere ?? it.libelle, gras: true }, it.aide ?? "", { t: r ? mots[r] : "", centre: true, gras: r === "non_conforme", couleur: r === "non_conforme" ? "#C00000" : undefined }, [it.precision, observation(rep)].filter(Boolean).join("\n")], { taille: 6.5 });
    }
  }
  f.reprise = null;
  if (d.commentaire) {
    f.y += 8;
    f.ligne([LARGEUR], [{ t: "Commentaire général", gras: true }], { bord: false });
    for (const p of d.commentaire.split("\n")) f.ligne([LARGEUR], [p], { bord: false });
  }
  return false;
}

/** Chaque modèle renvoie « vrai » si le commentaire général, trop long pour son cadre, doit suivre sur une page à part. */
const MODELES = { safe_to_load: safeToLoad, audit, safe_to_operate: safeToOperate };

function annexePhotos(f: Feuille, d: DonneesFiche) {
  for (const [i, p] of d.photos.entries()) {
    if (i % 2 === 0) {
      f.place(A4.h);
      f.ligne([LARGEUR], [{ t: `Annexe photos : ${d.code ?? ""} du ${d.jour}`, gras: true, taille: 9 }], { bord: false });
    }
    f.ligne([LARGEUR], [{ t: p.libelle, gras: true }], { bord: false });
    if (!f.image(p.image, MARGE, f.y, LARGEUR, 335)) f.boite(MARGE, f.y, LARGEUR, 20, "Photo consultable dans QHSE.RE (format non imprimable).", { bord: false });
    f.y += 345;
  }
}

/** Dessine la fiche. Celles qui tiennent sur une page à l’origine sont un peu réduites si les commentaires les font déborder. */
export async function fichePdf(d: DonneesFiche): Promise<Buffer> {
  const modele = d.structure.fiche?.modele;
  if (!modele) throw new Error("Cette grille n’a pas de fiche PDF.");
  const dessiner = (echelle: number) => {
    const f = new Feuille(echelle, `${d.code ?? ""} ${d.titre}`.trim(), d.auteur);
    const suite = MODELES[modele](f, d);
    return { f, suite };
  };
  let choix = dessiner(1);
  if (modele !== "safe_to_operate")
    for (const e of [0.96, 0.92, 0.88, 0.84, 0.8]) {
      if (choix.f.doc.bufferedPageRange().count === 1) break;
      const reduite = dessiner(e);
      if (reduite.f.doc.bufferedPageRange().count === 1) choix = reduite;
    }
  const { f, suite } = choix;
  f.reprise = null;
  if (suite) suiteCommentaire(f, d.commentaire ?? "");
  annexePhotos(f, d);
  return f.fin();
}
