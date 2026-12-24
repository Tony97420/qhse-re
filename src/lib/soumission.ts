import "server-only";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import type { Ctx } from "./context";
import { prisma } from "./db";
import { prevenirDefaut } from "./depart-email";
import { avancerAlertes } from "./alertes";
import { bilan, citerneRequise, erreurItem, sectionsVisibles, REPONSES, SANCTIONS, type Reponses, type Sanction } from "./grilles";
import type { GrilleScellee } from "./hors-connexion/types";
import { can, peutRemplir } from "./permissions";
import { categorieGrille, creerConstat, plusJours } from "./plan";
import { log, parseDate } from "./records";
import { figerIdentite, frJour, lireStructure } from "./releves";
import { sceauValide } from "./sceau";

const ligne = z.object({ numero: z.string().max(80), date: z.string().max(10), etat: z.enum(["conforme", "non_conforme", ""]), commentaire: z.string().max(1000) });
const uuid = z.string().regex(/^[0-9a-f-]{36}$/);
const corpsSchema = z.object({
  cle: uuid,
  ageMs: z.number().min(0).max(370 * 86_400_000),
  grille: z.object({ id: z.string().max(40), version: z.number().int(), titre: z.string(), code: z.string().nullable(), categorie: z.string(), cible: z.string(), structure: z.unknown(), sceau: z.string().max(100) }),
  siteId: z.string().max(40).optional(),
  tracteurId: z.string().max(40).optional(),
  citerneId: z.string().max(40).optional(),
  evalue: z.string().trim().max(120).optional(),
  entete: z.record(z.string().max(40), z.string().max(300)),
  reponses: z.record(
    z.string().max(40),
    z.object({
      r: z.enum(Object.keys(REPONSES) as [keyof typeof REPONSES]).optional(),
      note: z.number().optional(),
      texte: z.string().max(2000).optional(),
      date: z.string().max(10).optional(),
      commentaire: z.string().max(2000).optional(),
      lignes: z.array(ligne).max(50).optional(),
      sanction: z.enum(Object.keys(SANCTIONS) as [Sanction, ...Sanction[]]).optional(),
    }),
  ),
  eliminatoires: z.array(z.string().max(200)).max(20),
  commentaire: z.string().max(4000).optional(),
  signature: z.string().max(400_000).optional(),
  signatures: z.array(z.object({ id: z.string().max(40), image: z.string().max(400_000).optional(), motif: z.string().trim().max(300).optional() })).max(6).optional(),
  photos: z.record(z.string().max(40), uuid),
});
const PNG = "data:image/png;base64,";

export const MAX_PHOTO = 8 * 1024 * 1024;
/** Au-delà, le contrôle est considéré comme rempli sans réseau : la date de réception est gardée à part. */
const DIFFERE = 3 * 60_000;

type Resultat = { id: string } | { error: string; code?: "photos" };

/**
 * Enregistre une grille remplie, puis crée une action pour chaque écart, en une seule transaction.
 * Rejouable : la clé donnée par l’appareil garantit qu’un contrôle renvoyé après une coupure n’existe qu’une fois.
 */
export async function enregistrerReleve(ctx: Ctx, brut: unknown): Promise<Resultat> {
  if (!can(ctx.role, "create", "releves")) return { error: "Vous n’avez pas les droits pour remplir une grille." };
  const lu = corpsSchema.safeParse(brut);
  if (!lu.success) return { error: "Les réponses envoyées sont illisibles." };
  const p = lu.data;
  const dejaRecu = () => prisma.releve.findUnique({ where: { organizationId_cleClient: { organizationId: ctx.orgId, cleClient: p.cle } }, select: { id: true, createdById: true } });
  const deja = await dejaRecu();
  if (deja) return deja.createdById === ctx.userId ? { id: deja.id } : { error: "Cette fiche appartient à un autre compte." };

  // Le modèle signé par le serveur fait foi : il a pu être modifié ou archivé pendant que la fiche attendait.
  const scelle = (brut as { grille: GrilleScellee }).grille;
  if (!sceauValide(ctx.orgId, scelle)) return { error: "Le modèle de cette fiche n’est pas reconnu. Recommencez-la depuis la liste des contrôles." };
  const g = { ...scelle, structure: lireStructure(scelle.structure) };
  const s = g.structure;
  if (!peutRemplir(ctx.role, s)) return { error: "Cette grille est réservée à l’encadrement." };

  const maintenant = new Date();
  const faitLe = new Date(maintenant.getTime() - p.ageMs);
  const jour = faitLe.toLocaleDateString("sv-SE", { timeZone: process.env.TZ_AFFICHAGE ?? "Indian/Reunion" });
  const recuLe = p.ageMs > DIFFERE ? maintenant : null;

  // Tout ce qui est référencé doit appartenir à l’entreprise.
  const ids = [...new Set([p.tracteurId, p.citerneId].filter((x): x is string => !!x))]; // un porteur est les deux à la fois
  const vehicules = ids.length ? await prisma.vehicule.findMany({ where: { id: { in: ids }, organizationId: ctx.orgId } }) : [];
  if (vehicules.length !== ids.length) return { error: "Le véhicule choisi n’existe plus. Rouvrez la fiche et choisissez-en un autre." };
  if (p.siteId && !(await prisma.site.findFirst({ where: { id: p.siteId, organizationId: ctx.orgId } }))) return { error: "Le site choisi n’existe plus. Rouvrez la fiche et choisissez-en un autre." };

  const errs: string[] = [];
  const porteur = vehicules.find((v) => v.id === p.tracteurId);
  if (g.cible === "tracteur_citerne" && (!p.tracteurId || (citerneRequise(g.cible, porteur?.type) && !p.citerneId))) errs.push("Choisissez le tracteur et la citerne.");
  if (g.cible === "vehicule" && !p.tracteurId) errs.push("Choisissez le véhicule.");
  if (g.cible === "vehicule" && porteur && s.typesVehicule?.length && !s.typesVehicule.includes(porteur.type)) errs.push(`Cette grille concerne : ${s.typesVehicule.join(", ")}.`);
  if (g.cible === "site" && !p.siteId) errs.push("Choisissez le site.");
  if (g.cible === "personne" && !p.evalue) errs.push("Indiquez la personne évaluée.");
  for (const c of s.entete) if (c.obligatoire && !p.entete[c.id]?.trim()) errs.push(`« ${c.libelle} » est obligatoire.`);
  if (s.signature && !p.signature?.startsWith(PNG)) errs.push("La signature est obligatoire.");
  const surPlace = (s.signataires ?? []).filter((x) => x.moment === "sur_place").map((x) => ({ ...x, recu: p.signatures?.find((y) => y.id === x.id) }));
  for (const x of surPlace) if (!x.recu?.image?.startsWith(PNG) && !x.recu?.motif) errs.push(`${x.libelle} : signature ou motif d’absence obligatoire.`);

  const sections = sectionsVisibles(s, vehicules, p.entete);
  const reps = p.reponses as Reponses;
  for (const sec of sections)
    for (const it of sec.items) {
      const e = erreurItem(it, reps[it.id], jour);
      if (e) errs.push(`${it.libelle} : ${e}`);
    }
  const elims = p.eliminatoires.filter((e) => s.eliminatoires.includes(e));
  if (errs.length) return { error: errs.slice(0, 4).join(" ") + (errs.length > 4 ? ` (et ${errs.length - 4} autres)` : "") };

  // Photos jointes aux points (facultatives), déjà reçues une par une.
  const points = new Set(sections.flatMap((sec) => sec.items.map((it) => it.id)));
  const photos = Object.entries(p.photos).filter(([item]) => points.has(item));
  if (photos.length) {
    const recues = await prisma.fichier.findMany({ where: { organizationId: ctx.orgId, createdById: ctx.userId, cleClient: { in: photos.map(([, cle]) => cle) } }, select: { id: true, cleClient: true } });
    for (const [item, cle] of photos) {
      const f = recues.find((x) => x.cleClient === cle);
      if (!f) return { error: "Une photo manque.", code: "photos" };
      reps[item] = { ...reps[item], photoId: f.id };
    }
  }

  const b = bilan(s, sections, reps, elims);
  const date = parseDate(jour)!;
  const objet = [...new Set([vehicules.find((v) => v.id === p.tracteurId)?.immatriculation, vehicules.find((v) => v.id === p.citerneId)?.immatriculation, p.evalue])].filter(Boolean).join(" + ");

  const chauffeur = p.entete.chauffeur?.trim() || null;
  const entete = s.fiche ? await figerIdentite(ctx, p.entete, vehicules, p) : p.entete;
  const ecrire = async (tx: Prisma.TransactionClient) => {
    const releve = await tx.releve.create({
      data: {
        organizationId: ctx.orgId,
        grilleId: g.id,
        titre: g.titre,
        code: g.code,
        categorie: g.categorie,
        version: g.version,
        structure: s,
        date,
        siteId: p.siteId || null,
        tracteurId: p.tracteurId || null,
        citerneId: p.citerneId || null,
        evalue: p.evalue || chauffeur,
        entete,
        reponses: reps,
        eliminatoires: elims,
        nbEcarts: b.ecarts.length,
        score: b.score,
        scoreMax: b.scoreMax,
        resultat: b.resultat,
        elimine: b.elimine,
        commentaire: p.commentaire?.trim() || null,
        signature: p.signature || null,
        auteurNom: ctx.userName,
        cleClient: p.cle,
        recuLe,
        createdAt: faitLe,
        createdById: ctx.userId,
      },
      select: { id: true },
    });
    if (surPlace.length)
      await tx.releveSignature.createMany({
        data: surPlace.map((x) => ({
          organizationId: ctx.orgId, releveId: releve.id, signataire: x.id, libelle: x.libelle, createdById: ctx.userId, createdAt: faitLe,
          nom: (x.id === "chauffeur" && chauffeur) || x.libelle,
          image: x.recu?.image?.startsWith(PNG) ? x.recu.image : null,
          motif: x.recu?.image?.startsWith(PNG) ? null : x.recu?.motif ?? null,
        })),
      });
    await log(ctx, "releves", releve.id, "création", `${g.titre}${objet ? ` · ${objet}` : ""} · ${b.resultat}${recuLe ? ` · rempli sans réseau le ${frJour(date)}` : ""}`, tx);

    // Un relevé avec écarts devient un constat ; chaque écart, une action corrective.
    const echeance = plusJours(date, 7);
    const constat = b.ecarts.length
      ? await creerConstat(ctx.orgId, {
          date,
          categorie: categorieGrille(g.categorie),
          societeId: vehicules.find((v) => v.id === p.tracteurId)?.societeId ?? vehicules[0]?.societeId ?? null,
          typeControle: [g.code, g.titre].filter(Boolean).join(" "),
          siteId: p.siteId || null,
          vehiculeId: p.tracteurId || null,
          declarant: ctx.userName,
          description: `${b.ecarts.length} écart${b.ecarts.length > 1 ? "s" : ""} au contrôle${objet ? ` de ${objet}` : ""} : ${b.ecarts.map((e) => e.item.libelle).join(" ; ")}`.slice(0, 2000),
          statut: "En traitement",
          sourceModule: "releves",
          sourceId: releve.id,
          createdById: ctx.userId,
        }, tx)
      : null;
    if (constat) await log(ctx, "constats", constat.id, "création", `${constat.numero} depuis le contrôle`, tx);
    for (const e of b.ecarts) {
      const detail = e.item.type === "liste" ? (e.rep.lignes ?? []).filter((l) => l.etat === "non_conforme").map((l) => `n° ${l.numero} : ${l.commentaire}`).join(" ; ") : e.rep.commentaire ?? "";
      await tx.action.create({
        data: {
          organizationId: ctx.orgId,
          createdById: ctx.userId,
          titre: `${e.item.libelle}${objet ? ` (${objet})` : ""}${detail ? ` : ${detail}` : ""}`.slice(0, 300),
          origine: "Contrôle",
          type: "Corrective",
          constatId: constat?.id ?? null,
          reference: `${g.code ? `${g.code} ` : ""}${g.titre} du ${frJour(date)}`,
          sourceModule: "releves",
          sourceId: releve.id,
          statut: "À faire",
          priorite: e.rep.r === "a_reporter" ? "Normale" : "Haute",
          echeance,
        },
      });
    }
    return releve.id;
  };

  let id: string | undefined;
  for (let essai = 0; !id; essai++) {
    try {
      id = await prisma.$transaction(ecrire, { timeout: 20_000, maxWait: 10_000 });
    } catch (e) {
      if (essai >= 4 || !(e instanceof Error) || !e.message.includes("Unique constraint")) throw e;
      // Même fiche envoyée deux fois au même moment : la première gagne. Sinon, numéro de constat déjà pris : on reprend.
      const autre = await dejaRecu();
      if (autre) return { id: autre.id };
    }
  }
  const releveId = id;
  if (b.ecarts.length) after(() => Promise.all([prevenirDefaut(ctx, releveId), avancerAlertes(ctx.orgId)]));
  revalidatePath("/", "layout");
  return { id };
}
