// Reprise unique du registre Excel « EN-QUA 011 Plan d'action » dans QHSE.RE.
//
// Usage :
//   npx tsx scripts/import-plan-actions.ts <fichier.xlsx> --entreprise "<nom ou identifiant>" [--essai]
//
// --essai : lit et normalise le fichier, affiche le bilan, n'écrit rien.
// Chaque ligne devient un constat ; « Action corrective » et « Action préventive » deviennent ses actions.
// Les valeurs libres (catégorie, état, gravité, client…) sont ramenées aux listes de QHSE.RE ;
// ce qui ne rentre pas dans une liste est gardé dans « Commentaires ».
// À lancer sur l'hébergement définitif uniquement : le fichier contient des données réelles.
import "dotenv/config";
import ExcelJS from "exceljs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { CATEGORIES, IMPACTS } from "../src/lib/modules";

const SOURCE = "import-en-qua-011";

// ---------- Normalisation ----------

const sansAccent = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

const CATEGORIE: [RegExp, string][] = [
  [/^fiche incident|^accident du travail/, "Fiche incident"],
  [/^tournee|^securite \/ conditions|^circulation|^voirie|^balisage|^signalisation|^affichage|^vestiaires|^hygiene|^amenagement|^acces aux secours|^premiers secours|^stockage|^levage|^manutention|^epi|^electricite|^gaz de soudage|^produits|^hydrocarbures|^dechets|^environnement|^arrimage|^surete|^qualite \/ rangement|^incendie et/, "Tournée sécurité"],
  [/^audit/, "Audit opérationnel"],
  [/^controle equipement/, "Contrôle équipement"],
  [/^controle alcool/, "Contrôle alcoolémie"],
  [/^controle vehicule/, "Contrôle véhicule"],
  [/^safe to load/, "Safe To Load"],
  [/toolbox/, "Toolbox"],
  [/causerie/, "Causerie"],
  [/^qcm/, "QCM"],
  [/^defensive/, "Defensive driving"],
  [/^test de conduite|ecoconduite/, "Test de conduite / écoconduite"],
  [/^driver league/, "Driver league challenge"],
  [/^veille|reglementaire/, "Veille réglementaire"],
  [/^gestion documentaire/, "Gestion documentaire"],
  [/^reunion hse|^qhs$/, "Réunion HSE"],
  [/^revue de direction/, "Revue de direction"],
  [/^analyse des taches/, "Analyse des tâches critiques"],
  [/rex/, "REX"],
  [/^exercice d.urgence|^evacuation/, "Exercice d’urgence"],
  [/^incendie/, "Incendie"],
  [/^evaluation fournisseur/, "Évaluation fournisseur"],
  [/^reclamation/, "Réclamation client"],
  [/^stop work/, "Stop work"],
  [/^qualite$/, "Autre"],
];

function categorie(brut: string) {
  const s = sansAccent(brut);
  const rattrapage = s.startsWith("rattrapage");
  const t = s.replace(/^rattrapage\s*/, "");
  const cat = CATEGORIE.find(([re]) => re.test(t))?.[1] ?? "Autre";
  return { categorie: CATEGORIES.includes(cat) ? cat : "Autre", rattrapage, change: cat !== brut.trim() && !(rattrapage && cat === brut.trim().replace(/^rattrapage\s*/i, "")) };
}

function etat(brut: string): string {
  const s = sansAccent(brut);
  if (!s) return "";
  if (s.startsWith("non") && s.includes("clotur")) return "En cours";
  if (s.includes("en attente") && s.includes("validation")) return "En attente validation";
  if (s.includes("suivi srpp") || s.includes("attente client")) return "En attente client";
  if (s.startsWith("en attente")) return "En attente validation";
  if (s.startsWith("clotur")) return "Clôturée";
  if (s.startsWith("en cours")) return "En cours";
  if (s.includes("a faire")) return "À faire";
  return "En cours";
}

function gravite(brut: string): number | null {
  const s = sansAccent(brut);
  const n = Number.parseInt(s, 10);
  if (/^\d/.test(s) && n >= 1 && n <= 5) return n;
  if (n === 0) return 1;
  if (/^(nulle|aucun)/.test(s)) return 1;
  if (s.startsWith("faible")) return 1;
  if (s.startsWith("moyen")) return 2;
  if (s.startsWith("elev")) return 3;
  if (s.startsWith("critique") || s.startsWith("grave")) return 4;
  return null;
}

function probabilite(brut: string): number | null {
  const s = sansAccent(brut);
  const n = Number.parseInt(s, 10);
  if (/^\d/.test(s) && n >= 1 && n <= 4) return n;
  if (/^(rare|faible)/.test(s)) return 1;
  if (/^(possible|occasionnel|moyenne)/.test(s)) return 2;
  if (s.startsWith("probable")) return 3;
  if (/^(frequent|elev)/.test(s)) return 4;
  return null;
}

function verdict(brut: string): string | null {
  const s = sansAccent(brut);
  if (s.startsWith("non efficace") || s.startsWith("inefficace")) return "Non efficace";
  if (s.startsWith("partiel")) return "Partiellement efficace";
  if (s.startsWith("efficace")) return "Efficace";
  return null;
}

function impacts(brut: string): string | null {
  const s = sansAccent(brut);
  const out = new Set<string>();
  if (s.includes("secur")) out.add("Sécurité");
  if (s.includes("sante") || s.includes("conditions de travail")) out.add("Santé");
  if (s.includes("environ")) out.add("Environnement");
  if (s.includes("qualit")) out.add("Qualité");
  if (s.includes("surete")) out.add("Sûreté");
  if (s.includes("image")) out.add("Image");
  if (s.includes("financ") || s.includes("cout")) out.add("Financier");
  if (s.includes("reglement") || s.includes("conformit")) out.add("Réglementaire");
  const l = IMPACTS.filter((x) => out.has(x));
  return l.length ? l.join(", ") : null;
}

const CLIENTS: [RegExp, string | null][] = [
  [/^(interne|aucun|n\/?a$|-$|—$|none$|non precise)/, null],
  [/^(ve|vivo|vivo energy.*|vivo ernergy)$/, "Vivo Energy"],
  [/^(total|total ?energies)$/, "TotalEnergies"],
  [/^ola( energy)?$/, "OLA Energy"],
  [/^avifuel$/, "Avifuel"],
  [/^vito$/, "VITO"],
  [/^srpp$/, "SRPP"],
  [/^(clients station )?srti/, null],
  [/^tereos$/, "Tereos"],
  [/^edf( pei)?$/, "EDF"],
];

/** Client reconnu, ou null (interne). `autre` : texte à garder en commentaire. */
function client(brut: string): { nom: string | null; autre: string | null } {
  const t = brut.trim();
  const s = sansAccent(t);
  if (!s) return { nom: null, autre: null };
  const hit = CLIENTS.find(([re]) => re.test(s));
  if (hit) return { nom: hit[1], autre: null };
  if (t.length <= 20 && !/[\/–(]/.test(t)) return { nom: t.toUpperCase() === t ? t : t, autre: null };
  return { nom: null, autre: t };
}

const VIDE = /^(|-|—|none|n\/?a|na|aucune?|ras|non applicable|sans objet)$/i;
const plein = (v: string) => !VIDE.test(v.trim());

// ---------- Lecture Excel ----------

function texte(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((r) => r.text).join("");
    if ("result" in v) return texte(v.result as ExcelJS.CellValue);
    if ("text" in v) return String(v.text);
    return "";
  }
  return String(v);
}

function date(v: ExcelJS.CellValue): Date | null {
  if (v instanceof Date) return new Date(Date.UTC(v.getUTCFullYear(), v.getUTCMonth(), v.getUTCDate()));
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(texte(v).trim());
  return m ? new Date(Date.UTC(+m[3], +m[2] - 1, +m[1])) : null;
}

function heure(v: ExcelJS.CellValue): string | null {
  if (v instanceof Date) return `${String(v.getUTCHours()).padStart(2, "0")}:${String(v.getUTCMinutes()).padStart(2, "0")}`;
  const m = /^(\d{1,2})[h:](\d{2})/.exec(texte(v).trim());
  return m ? `${m[1].padStart(2, "0")}:${m[2]}` : null;
}

const court = (s: string, n = 4000) => (s.trim() ? s.trim().slice(0, n) : null);

// ---------- Programme ----------

async function main() {
  const args = process.argv.slice(2);
  const fichier = args.find((a) => !a.startsWith("--") && args[args.indexOf(a) - 1] !== "--entreprise");
  const entreprise = args[args.indexOf("--entreprise") + 1];
  const essai = args.includes("--essai");
  if (!fichier || !args.includes("--entreprise") || !entreprise) {
    console.error('Usage : npx tsx scripts/import-plan-actions.ts <fichier.xlsx> --entreprise "<nom ou identifiant>" [--essai]');
    process.exit(1);
  }

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
  try {
    const org = await prisma.organization.findFirst({ where: { OR: [{ id: entreprise }, { slug: entreprise }, { name: entreprise }] } });
    if (!org) throw new Error(`Entreprise introuvable : ${entreprise}`);
    if (!essai && (await prisma.constat.count({ where: { organizationId: org.id, sourceModule: SOURCE } })) > 0) {
      throw new Error("Ce registre a déjà été importé pour cette entreprise. Supprimez d’abord les constats importés pour recommencer.");
    }

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(fichier);
    const ws = wb.getWorksheet("Plan d'action") ?? wb.worksheets[0];
    const entetes = Array.from(ws.getRow(1).values as ExcelJS.CellValue[], (v) => sansAccent(texte(v)));
    const col = (debut: string) => {
      const i = entetes.findIndex((h) => h.startsWith(debut));
      if (i < 0) throw new Error(`Colonne introuvable : ${debut}`);
      return i;
    };
    const C = {
      date: col("date"), heure: col("heure"), vehicule: col("vehicule"), declarant: col("nom declarant"), client: col("client"), lieu: col("lieu"),
      categorie: col("categorie"), typeControle: col("type controle"), reclamation: col("reclamation"), gr: col("gravite reel"), gp: col("gravite potentielle"),
      proba: col("probabilite"), typeEv: col("type d"), description: col("description"), enquete: col("fiche d"), analyse: col("analyse"),
      ci: col("cause(s) immediate"), cp: col("cause(s) profonde"), consequences: col("consequence"), corrective: col("action corrective"),
      resultat: col("resultat"), preventive: col("action preventive"), echeance: col("echeance"), responsable: col("responsable"),
      verification: col("verification du resultat"), parClient: col("action par client"), efficacite: col("efficacite"), etat: col("suivi actions"),
      cloture: col("date de cloture"), parQui: col("par qui"), impacts: col("impacts"), ref: col("reference documentaire"), commentaires: col("commentaires"),
    };

    const [vehicules, prestataires, numeros] = await Promise.all([
      prisma.vehicule.findMany({ where: { organizationId: org.id }, select: { id: true, immatriculation: true } }),
      prisma.prestataire.findMany({ where: { organizationId: org.id }, select: { id: true, nom: true } }),
      prisma.constat.findMany({ where: { organizationId: org.id }, select: { numero: true } }),
    ]);
    const parImmat = new Map(vehicules.map((v) => [v.immatriculation.replace(/[\s-]/g, "").toUpperCase(), v.id]));
    const parNom = new Map(prestataires.map((p) => [sansAccent(p.nom), p.id]));
    const compteur = new Map<string, number>();
    for (const { numero } of numeros) {
      const [an, n] = numero.split("-");
      compteur.set(an, Math.max(compteur.get(an) ?? 0, Number.parseInt(n, 10) || 0));
    }

    const bilan = { lignes: 0, constats: 0, actions: 0, ignorees: 0, clientsCrees: new Set<string>(), categories: new Map<string, number>(), etats: new Map<string, number>() };
    const constats: Parameters<typeof prisma.constat.create>[0]["data"][] = [];
    const actions: { idx: number; data: Omit<Parameters<typeof prisma.action.create>[0]["data"], "organizationId"> }[] = [];

    const lignes: { n: number; v: ExcelJS.CellValue[] }[] = [];
    ws.eachRow({ includeEmpty: false }, (row, n) => {
      if (n > 1) lignes.push({ n, v: row.values as ExcelJS.CellValue[] });
    });
    // Numérotation dans l’ordre chronologique.
    lignes.sort((a, b) => (date(a.v[C.date])?.getTime() ?? 0) - (date(b.v[C.date])?.getTime() ?? 0));

    for (const { n, v } of lignes) {
      const t = (k: keyof typeof C) => texte(v[C[k]]).trim();
      if (!t("categorie") && !t("description") && !t("corrective")) {
        bilan.ignorees++;
        continue;
      }
      bilan.lignes++;
      const notes: string[] = [];
      const d = date(v[C.date]) ?? date(v[C.cloture]) ?? new Date(Date.UTC(new Date().getFullYear(), 0, 1));
      if (!date(v[C.date])) notes.push(`Date d’origine : ${t("date") || "absente"}`);
      const cat = categorie(t("categorie") || "Autre");
      if (cat.change && t("categorie")) notes.push(`Catégorie d’origine : ${t("categorie")}`);
      bilan.categories.set(cat.categorie, (bilan.categories.get(cat.categorie) ?? 0) + 1);

      let clientId: string | null = null;
      const cl = client(t("client"));
      if (cl.autre) notes.push(`Client : ${cl.autre}`);
      if (cl.nom) {
        clientId = parNom.get(sansAccent(cl.nom)) ?? null;
        if (!clientId) {
          bilan.clientsCrees.add(cl.nom);
          if (!essai) {
            const p = await prisma.prestataire.create({ data: { organizationId: org.id, nom: cl.nom, type: "Client", statut: "Actif" } });
            clientId = p.id;
          } else clientId = `essai-${cl.nom}`;
          parNom.set(sansAccent(cl.nom), clientId);
        }
      }
      const immat = t("vehicule").replace(/[\s-]/g, "").toUpperCase();
      const vehiculeId = parImmat.get(immat) ?? null;
      if (!vehiculeId && plein(t("vehicule"))) notes.push(`Véhicule : ${t("vehicule")}`);

      const gr = gravite(t("gr")), gp = gravite(t("gp")), pr = probabilite(t("proba"));
      if (plein(t("gr")) && gr === null) notes.push(`Gravité réelle : ${t("gr")}`);
      if (plein(t("gp")) && gp === null) notes.push(`Gravité potentielle : ${t("gp")}`);
      if (plein(t("proba")) && pr === null) notes.push(`Probabilité : ${t("proba")}`);

      const e = etat(t("etat"));
      if (t("etat") && e && sansAccent(t("etat")) !== sansAccent(e) && t("etat").length > 12) notes.push(`Suivi : ${t("etat")}`);
      bilan.etats.set(e || "(vide)", (bilan.etats.get(e || "(vide)") ?? 0) + 1);
      const echeance = date(v[C.echeance]);
      if (!echeance && plein(t("echeance"))) notes.push(`Échéance : ${t("echeance")}`);
      const cloture = date(v[C.cloture]);
      const vd = verdict(t("efficacite"));
      const verif = [t("verification"), !vd && plein(t("efficacite")) ? `Efficacité : ${t("efficacite")}` : ""].filter(Boolean).join("\n");
      if (plein(t("commentaires"))) notes.unshift(t("commentaires"));

      const an = String(d.getUTCFullYear());
      const num = (compteur.get(an) ?? 0) + 1;
      compteur.set(an, num);
      const textesActions = [
        { type: "Corrective", titre: t("corrective") },
        { type: "Préventive", titre: t("preventive") },
      ].filter((a) => plein(a.titre));
      const clos = e === "Clôturée" || (!e && textesActions.length === 0);

      constats.push({
        organizationId: org.id,
        numero: `${an}-${String(num).padStart(4, "0")}`,
        date: d,
        heure: heure(v[C.heure]),
        categorie: cat.categorie,
        rattrapage: cat.rattrapage ? "Oui" : null,
        typeControle: court(t("typeControle"), 200),
        clientId: clientId?.startsWith("essai-") ? null : clientId,
        vehiculeId,
        lieu: court(t("lieu"), 300),
        declarant: court(t("declarant"), 200),
        reclamation: /^oui/i.test(t("reclamation")) ? "Oui" : plein(t("reclamation")) ? "Non" : null,
        graviteReelle: gr,
        gravitePotentielle: gp,
        probabilite: pr,
        typeEvenement: null,
        description: court([t("description"), plein(t("typeEv")) ? `Type d’événement : ${t("typeEv")}` : ""].filter(Boolean).join("\n")),
        ficheEnquete: plein(t("enquete")) ? court(t("enquete"), 300) : null,
        analyse: plein(t("analyse")) ? court(t("analyse")) : null,
        causesImmediates: plein(t("ci")) ? court(t("ci")) : null,
        causesProfondes: plein(t("cp")) ? court(t("cp")) : null,
        consequences: plein(t("consequences")) ? court(t("consequences")) : null,
        impacts: impacts(t("impacts")),
        referenceDoc: plein(t("ref")) ? court(t("ref"), 300) : null,
        commentaires: court(notes.join("\n")),
        statut: textesActions.length ? (clos ? "Clôturé" : "En traitement") : clos ? "Clôturé" : "Ouvert",
        dateCloture: clos ? cloture : null,
        cloturePar: clos && plein(t("parQui")) ? court(t("parQui"), 200) : null,
        sourceModule: SOURCE,
        sourceId: `ligne ${n}`,
      });
      for (const a of textesActions) {
        actions.push({
          idx: constats.length - 1,
          data: {
            titre: a.titre.slice(0, 1000),
            type: a.type,
            origine: cat.categorie === "Fiche incident" ? "Accident" : cat.categorie.startsWith("Audit") ? "Audit" : cat.categorie === "Veille réglementaire" ? "Veille réglementaire" : "Contrôle",
            responsable: court(t("responsable"), 200),
            echeance,
            priorite: "Normale",
            statut: e || "À faire",
            resultat: a.type === "Corrective" && plein(t("resultat")) ? court(t("resultat")) : null,
            actionClient: plein(t("parClient")) ? court(t("parClient")) : null,
            efficacite: court(verif),
            verdict: vd,
            dateCloture: e === "Clôturée" ? cloture : null,
            cloturePar: e === "Clôturée" && plein(t("parQui")) ? court(t("parQui"), 200) : null,
            reference: `EN-QUA 011 ligne ${n}`,
          },
        });
      }
    }
    bilan.constats = constats.length;
    bilan.actions = actions.length;

    console.log(`Entreprise : ${org.name}`);
    console.log(`Lignes lues : ${bilan.lignes} (ignorées car vides : ${bilan.ignorees})`);
    console.log(`Constats : ${bilan.constats} · actions : ${bilan.actions}`);
    console.log(`Clients ajoutés : ${[...bilan.clientsCrees].join(", ") || "aucun"}`);
    console.log("Catégories :", Object.fromEntries([...bilan.categories].sort((a, b) => b[1] - a[1])));
    console.log("États :", Object.fromEntries(bilan.etats));
    if (essai) {
      console.log("Mode essai : rien n’a été écrit.");
      return;
    }

    // Écriture par paquets, dans une transaction par paquet.
    const ids: string[] = [];
    for (let i = 0; i < constats.length; i += 200) {
      const paquet = constats.slice(i, i + 200);
      const crees = await prisma.$transaction(paquet.map((data) => prisma.constat.create({ data, select: { id: true } })));
      ids.push(...crees.map((c) => c.id));
    }
    for (let i = 0; i < actions.length; i += 500) {
      await prisma.action.createMany({ data: actions.slice(i, i + 500).map((a) => ({ ...a.data, organizationId: org.id, constatId: ids[a.idx] })) });
    }
    await prisma.journal.create({ data: { organizationId: org.id, module: "constats", recordId: "import", operation: "import", resume: `EN-QUA 011 : ${bilan.constats} constats, ${bilan.actions} actions` } });
    console.log("Import terminé.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
