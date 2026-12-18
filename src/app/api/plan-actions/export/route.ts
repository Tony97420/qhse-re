import ExcelJS from "exceljs";
import { getCtx } from "@/lib/context";
import { prisma } from "@/lib/db";
import { criticite } from "@/lib/modules";
import { can } from "@/lib/permissions";
import { chargerPlan, lireFiltres, VUES } from "@/lib/plan-actions";

export const runtime = "nodejs";

/** Colonnes du registre EN-QUA 011, dans l’ordre du fichier d’origine. */
const COLONNES: [string, number][] = [
  ["Année", 8], ["Date", 11], ["Heure", 8], ["Véhicule", 14], ["Nom déclarant", 18], ["Client Impacté", 18], ["Lieu", 20],
  ["Catégorie", 22], ["Type contrôle", 18], ["Réclamation", 12], ["Gravité réel", 10], ["Gravité potentielle", 10], ["Probabilité", 10],
  ["Niveau de criticité", 10], ["Type d’événement", 20], ["Description des faits", 45], ["Fiche d'enquête", 16], ["Analyse", 35],
  ["Cause(s) immédiate(s)", 30], ["Cause(s) profonde(s)", 30], ["Conséquence(s)", 30], ["Action corrective", 40], ["Résultat", 30],
  ["Action préventive", 40], ["Echéance", 11], ["Responsable", 18], ["Vérification du résultat", 30], ["Action par client", 30],
  ["Efficacité de l'action", 18], ["Suivi Actions (État)", 16], ["DATE DE CLOTURE", 11], ["Par qui", 16], ["Impacts", 24],
  ["Référence documentaire", 18], ["Commentaires", 35],
];

export async function GET(req: Request) {
  const ctx = await getCtx();
  if (!can(ctx.role, "read", "actions")) return new Response("Accès refusé", { status: 403 });
  const f = lireFiltres(Object.fromEntries(new URL(req.url).searchParams));
  const plan = await chargerPlan(ctx, f);

  const org = { organizationId: ctx.orgId };
  const [vehicules, sites] = await Promise.all([
    prisma.vehicule.findMany({ where: org, select: { id: true, immatriculation: true } }),
    prisma.site.findMany({ where: org, select: { id: true, nom: true } }),
  ]);
  const immat = new Map(vehicules.map((v) => [v.id, v.immatriculation]));
  const site = new Map(sites.map((s) => [s.id, s.nom]));

  const wb = new ExcelJS.Workbook();
  wb.creator = "QHSE.RE";
  const ws = wb.addWorksheet("Plan d'action", { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = COLONNES.map(([header, width]) => ({ header, width }));
  const head = ws.getRow(1);
  head.font = { bold: true, color: { argb: "FFFFFFFF" } };
  head.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F2937" } };
  head.alignment = { vertical: "middle", wrapText: true };
  head.height = 32;

  type C = (typeof plan.lignes)[number]["c"];
  type A = (typeof plan.lignes)[number]["a"] | undefined;
  const ligne = (c: C, a: A) => {
    const crit = c ? criticite(c) : 0;
    const cat = c ? (c.rattrapage === "Oui" ? `Rattrapage ${c.categorie}` : c.categorie) : a?.origine ?? "";
    const preventive = a?.type === "Préventive";
    return [
      c?.date.getUTCFullYear() ?? a?.createdAt.getUTCFullYear() ?? null,
      c?.date ?? null,
      c?.heure ?? null,
      c?.vehiculeId ? immat.get(c.vehiculeId) ?? null : null,
      c?.declarant ?? null,
      c?.clientId ? plan.nomClient.get(c.clientId) ?? null : null,
      [c?.lieu, c?.siteId ? site.get(c.siteId) : null].filter(Boolean).join(" · ") || null,
      cat,
      c?.typeControle ?? null,
      c?.reclamation ?? null,
      c?.graviteReelle ?? null,
      c?.gravitePotentielle ?? null,
      c?.probabilite ?? null,
      crit || null,
      c?.typeEvenement ?? null,
      c?.description ?? null,
      c?.ficheEnquete ?? null,
      c?.analyse ?? null,
      c?.causesImmediates ?? null,
      c?.causesProfondes ?? null,
      c?.consequences ?? null,
      a && !preventive ? a.titre : null,
      a?.resultat ?? null,
      a && preventive ? a.titre : null,
      a?.echeance ?? null,
      a?.responsable ?? null,
      [a?.dateVerification ? `Prévue le ${a.dateVerification.toISOString().slice(0, 10).split("-").reverse().join("/")}` : null, a?.efficacite].filter(Boolean).join(" : ") || null,
      a?.actionClient ?? null,
      a?.verdict ?? null,
      a?.statut ?? c?.statut ?? null,
      a?.dateCloture ?? c?.dateCloture ?? null,
      a?.cloturePar ?? c?.cloturePar ?? null,
      c?.impacts ?? null,
      c?.referenceDoc ?? a?.reference ?? null,
      c?.commentaires ?? null,
    ];
  };

  const rows: { date: number; values: unknown[] }[] = plan.parVue[f.vue].map(({ a, c }) => ({ date: (c?.date ?? a.createdAt).getTime(), values: ligne(c, a) }));
  if (f.vue === "toutes") for (const c of plan.constatsSansAction) rows.push({ date: c.date.getTime(), values: ligne(c, undefined) });
  rows.sort((x, y) => x.date - y.date);
  for (const r of rows) ws.addRow(r.values);

  for (const i of [2, 25, 31]) ws.getColumn(i).numFmt = "dd/mm/yyyy";
  ws.eachRow((row, n) => {
    if (n > 1) row.alignment = { vertical: "top", wrapText: true };
  });
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: COLONNES.length } };

  const buf = await wb.xlsx.writeBuffer();
  const jour = new Date().toISOString().slice(0, 10);
  const nom = `EN-QUA 011 Plan d'action - ${VUES[f.vue]} - ${jour}.xlsx`;
  return new Response(new Uint8Array(buf as ArrayBuffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="plan-actions-${jour}.xlsx"; filename*=UTF-8''${encodeURIComponent(nom)}`,
      "Cache-Control": "private, no-store",
    },
  });
}
