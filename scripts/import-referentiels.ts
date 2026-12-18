// Reprise de l’annuaire du personnel et du suivi du parc (véhicules et échéances) dans QHSE.RE.
//
// Usage :
//   npx tsx scripts/import-referentiels.ts --entreprise "<nom ou identifiant>" \
//     [--annuaire "ANNUAIRE TELEPHONIQUE SALARIALE.xlsx"] [--parc "SUIVI_PARC_SRTI_2025.xlsm"] \
//     [--groupe "Groupe INCANA"] [--essai]
//
// --essai : lit et normalise, affiche le bilan, n’écrit rien.
// Les sociétés citées (colonne Société de l’annuaire, Agence du parc) sont créées comme filiales du groupe.
// Peut être relancé : une personne, un véhicule (même immatriculation) ou une échéance déjà présents ne sont pas recréés.
// À lancer sur l’hébergement définitif uniquement : ces fichiers contiennent des données réelles.
import "dotenv/config";
import ExcelJS from "exceljs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { NATURES_ECHEANCE } from "../src/lib/modules";

const sansAccent = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

function texte(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((r) => r.text).join("");
    if ("result" in v) return texte(v.result as ExcelJS.CellValue);
    if ("text" in v) return String(v.text);
    if ("hyperlink" in v) return String((v as { hyperlink: string }).hyperlink).replace(/^mailto:/, "");
    return "";
  }
  return String(v).trim();
}

function date(v: ExcelJS.CellValue): Date | null {
  if (v instanceof Date) return new Date(Date.UTC(v.getUTCFullYear(), v.getUTCMonth(), v.getUTCDate()));
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(texte(v));
  return m ? new Date(Date.UTC(+m[3], +m[2] - 1, +m[1])) : null;
}

function heure(v: ExcelJS.CellValue): string | null {
  if (v instanceof Date) return `${String(v.getUTCHours()).padStart(2, "0")}:${String(v.getUTCMinutes()).padStart(2, "0")}`;
  const m = /^(\d{1,2})[h:](\d{2})/.exec(texte(v));
  return m ? `${m[1].padStart(2, "0")}:${m[2]}` : null;
}

const immatNorm = (s: string) => s.replace(/[\s-]/g, "").toUpperCase();

/** Lit une feuille dont la ligne d’en-tête contient `repere`. Renvoie des objets indexés par en-tête normalisé. */
async function lireFeuille(fichier: string, feuille: string | null, repere: string) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(fichier);
  const ws = feuille ? wb.getWorksheet(feuille) : wb.worksheets[0];
  if (!ws) throw new Error(`Feuille introuvable : ${feuille}`);
  let entetes: string[] | null = null;
  const lignes: Record<string, ExcelJS.CellValue>[] = [];
  ws.eachRow({ includeEmpty: false }, (row) => {
    const vals = Array.from(row.values as ExcelJS.CellValue[]);
    if (!entetes) {
      const h = vals.map((v) => sansAccent(texte(v)));
      if (h.some((x) => x.startsWith(repere))) entetes = h;
      return;
    }
    const o: Record<string, ExcelJS.CellValue> = {};
    entetes.forEach((h, i) => {
      if (h && !(h in o)) o[h] = vals[i];
    });
    lignes.push(o);
  });
  if (!entetes) throw new Error(`En-tête « ${repere} » introuvable dans ${fichier}`);
  return lignes;
}

const champ = (o: Record<string, ExcelJS.CellValue>, debut: string) => {
  const k = Object.keys(o).find((x) => x.startsWith(debut));
  return k ? o[k] : null;
};

function typeVehicule(categorie: string): string {
  const c = sansAccent(categorie);
  if (c.includes("tracteur")) return "Tracteur";
  if (c.includes("citerne")) return "Citerne";
  if (c === "vl" || c.includes("leger") || c.includes("fourgon")) return "Véhicule léger";
  if (/(remorque|plateau|benne|porte|rolltainer|cellule|semi)/.test(c)) return "Semi-remorque";
  return "Porteur";
}

function nature(brut: string): { nature: string; autre: string | null } {
  const s = sansAccent(brut);
  const table: [RegExp, string][] = [
    [/visite technique/, "Visite technique"],
    [/limiteur/, "Contrôle du limiteur de vitesse"],
    [/chrono/, "Chronotachygraphe"],
    [/extincteur/, "Contrôle périodique des extincteurs"],
    [/^vgp|verification generale/, "VGP (vérification générale périodique)"],
    [/preventif/, "Contrôle préventif"],
    [/freinage/, "Essais de freinage"],
    [/safe.to.operate/, "Safe to Operate"],
    [/chaine/, "Chaînes de levage"],
    [/sonde/, "Sondes anti-débordement"],
    [/citerne|epreuve|adr/, "Épreuve ou inspection de citerne (ADR)"],
  ];
  const n = table.find(([re]) => re.test(s))?.[1];
  return n && (NATURES_ECHEANCE as readonly string[]).includes(n) ? { nature: n, autre: null } : { nature: "Autre", autre: brut };
}

async function main() {
  const args = process.argv.slice(2);
  const opt = (k: string) => (args.includes(k) ? args[args.indexOf(k) + 1] : undefined);
  const entreprise = opt("--entreprise");
  const annuaire = opt("--annuaire");
  const parc = opt("--parc");
  const nomGroupe = opt("--groupe");
  const essai = args.includes("--essai");
  if (!entreprise || (!annuaire && !parc)) {
    console.error('Usage : npx tsx scripts/import-referentiels.ts --entreprise "<nom>" [--annuaire fichier.xlsx] [--parc fichier.xlsm] [--groupe "Groupe X"] [--essai]');
    process.exit(1);
  }
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
  const bilan: Record<string, number> = {};
  const plus = (k: string, n = 1) => (bilan[k] = (bilan[k] ?? 0) + n);
  try {
    const org = await prisma.organization.findFirst({ where: { OR: [{ id: entreprise }, { slug: entreprise }, { name: entreprise }] } });
    if (!org) throw new Error(`Entreprise introuvable : ${entreprise}`);
    const o = { organizationId: org.id };

    // Sociétés : retrouvées par nom ou code, créées au besoin.
    const societes = await prisma.societe.findMany({ where: o });
    const index = new Map<string, string>();
    for (const s of societes) {
      index.set(sansAccent(s.nom), s.id);
      if (s.code) index.set(sansAccent(s.code), s.id);
    }
    const societe = async (nom: string, type = "Filiale") => {
      const k = sansAccent(nom);
      if (!k || k === "societe") return null;
      if (index.has(k)) return index.get(k)!;
      plus(`sociétés créées`);
      const id = essai ? `essai-${k}` : (await prisma.societe.create({ data: { ...o, nom: nom.trim(), code: nom.trim().length <= 8 ? nom.trim() : null, type, statut: "Active" } })).id;
      index.set(k, id);
      return id;
    };
    if (nomGroupe) await societe(nomGroupe, "Groupe");
    const vraie = (id: string | null) => (id && !id.startsWith("essai-") ? id : null);

    if (annuaire) {
      const lignes = await lireFeuille(annuaire, null, "nom et prenom");
      const existants = new Set((await prisma.personne.findMany({ where: o, select: { nom: true } })).map((p) => sansAccent(p.nom)));
      for (const l of lignes) {
        const nom = texte(champ(l, "nom et prenom"));
        if (!nom) continue;
        if (existants.has(sansAccent(nom))) {
          plus("personnes déjà présentes");
          continue;
        }
        existants.add(sansAccent(nom));
        const soc = await societe(texte(champ(l, "societe")));
        const tel = texte(champ(l, "telephportable") ?? champ(l, "tel"));
        plus("personnes ajoutées");
        if (!essai)
          await prisma.personne.create({
            data: {
              ...o,
              nom,
              societeId: vraie(soc),
              service: texte(champ(l, "libelle service")) || null,
              telephone: tel ? (/^\d{9}$/.test(tel) ? `0${tel}` : tel) : null,
              email: texte(champ(l, "adressemel") ?? champ(l, "adresse mail")) || null,
              statut: "Actif",
            },
          });
      }
    }

    if (parc) {
      const flotte = await lireFeuille(parc, "Flotte", "code parc");
      const vehicules = await prisma.vehicule.findMany({ where: o, select: { id: true, immatriculation: true } });
      const parImmat = new Map(vehicules.map((v) => [immatNorm(v.immatriculation), v.id]));
      for (const l of flotte) {
        const immat = texte(champ(l, "immatriculation"));
        if (!immat) continue;
        const categorie = texte(champ(l, "categorie"));
        const etat = sansAccent(texte(champ(l, "etat")));
        const compteur = Number.parseInt(texte(champ(l, "compteur")), 10);
        const data = {
          codeParc: texte(champ(l, "code parc")) || null,
          type: typeVehicule(categorie),
          categorie: categorie || null,
          marque: [texte(champ(l, "marque")), texte(champ(l, "type"))].filter(Boolean).join(" ") || null,
          secteur: texte(champ(l, "secteur")) || null,
          etat: etat.startsWith("immobilis") ? "Immobilisé" : "En service",
          dateMEC: date(champ(l, "date mec")),
          dateCT: date(champ(l, "date ct")),
          compteur: Number.isNaN(compteur) ? null : compteur,
          societeId: vraie(await societe(texte(champ(l, "agence")))),
        };
        const id = parImmat.get(immatNorm(immat));
        if (id) {
          plus("véhicules mis à jour");
          if (!essai) await prisma.vehicule.update({ where: { id }, data });
        } else {
          plus("véhicules ajoutés");
          const nouveau = essai ? { id: `essai-${immat}` } : await prisma.vehicule.create({ data: { ...o, ...data, immatriculation: immat } });
          parImmat.set(immatNorm(immat), nouveau.id);
        }
      }

      const echeances = await lireFeuille(parc, "A", "nature intervention");
      const deja = new Set(
        (await prisma.echeance.findMany({ where: o, select: { vehiculeId: true, nature: true, dateLimite: true } })).map((e) => `${e.vehiculeId}|${e.nature}|${e.dateLimite?.toISOString().slice(0, 10)}`),
      );
      for (const l of echeances) {
        const immat = texte(champ(l, "immatriculation"));
        const n = texte(champ(l, "nature intervention"));
        if (!immat || !n) continue;
        const vehiculeId = parImmat.get(immatNorm(immat));
        if (!vehiculeId) {
          plus("échéances ignorées (véhicule absent du parc)");
          continue;
        }
        const nat = nature(n);
        const dateLimite = date(champ(l, "date prev"));
        const cle = `${vehiculeId}|${nat.nature}|${dateLimite?.toISOString().slice(0, 10)}`;
        if (deja.has(cle)) {
          plus("échéances déjà présentes");
          continue;
        }
        deja.add(cle);
        const rdv = date(champ(l, "rdv - date"));
        const obs = [nat.autre ? `Nature d’origine : ${nat.autre}` : "", texte(champ(l, "observations")), texte(champ(l, "seuil cptr")) ? `Seuil compteur : ${texte(champ(l, "seuil cptr"))}` : ""].filter(Boolean).join("\n");
        plus("échéances ajoutées");
        if (!essai && !vehiculeId.startsWith("essai-"))
          await prisma.echeance.create({
            data: {
              ...o,
              vehiculeId,
              nature: nat.nature,
              dateLimite,
              datePrecedente: date(champ(l, "date prec")),
              rdvDate: rdv,
              rdvHeure: heure(champ(l, "rdv - heure")),
              operateur: texte(champ(l, "operateur")) || null,
              statut: rdv ? "RDV pris" : "À planifier",
              observations: obs || null,
            },
          });
      }
    }

    console.log(`Entreprise : ${org.name}`);
    for (const [k, v] of Object.entries(bilan)) console.log(`${k} : ${v}`);
    if (essai) console.log("Mode essai : rien n’a été écrit.");
    else await prisma.journal.create({ data: { ...o, module: "vehicules", recordId: "import", operation: "import", resume: Object.entries(bilan).map(([k, v]) => `${k} ${v}`).join(", ") } });
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
