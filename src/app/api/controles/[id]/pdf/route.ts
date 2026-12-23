import { getCtx } from "@/lib/context";
import { prisma } from "@/lib/db";
import { fichePdf } from "@/lib/fiche-pdf";
import { isoDate } from "@/lib/format";
import type { Reponses } from "@/lib/grilles";
import { can, ownOnly } from "@/lib/permissions";
import { frJour, lireStructure, logoReleve } from "@/lib/releves";

export const runtime = "nodejs";

const ZONE = "Indian/Reunion";

/** Fiche d’un contrôle au format de l’Excel d’origine. Mêmes droits que la page du contrôle. */
export async function GET(_req: Request, { params }: RouteContext<"/api/controles/[id]/pdf">) {
  const ctx = await getCtx();
  if (!can(ctx.role, "read", "releves")) return new Response("Introuvable", { status: 404 });
  const { id } = await params;
  const org = { organizationId: ctx.orgId };
  const r = await prisma.releve.findFirst({ where: { id, ...org } });
  if (!r || (ownOnly(ctx.role, "releves") && r.createdById !== ctx.userId)) return new Response("Introuvable", { status: 404 });
  const structure = lireStructure(r.structure);
  if (!structure.fiche) return new Response("Introuvable", { status: 404 });

  const reponses = (r.reponses ?? {}) as Reponses;
  const entete = (r.entete ?? {}) as Record<string, string>;
  const points = structure.sections.flatMap((s) => s.items);
  const avecPhoto = points.filter((it) => reponses[it.id]?.photoId);
  const [vehicules, signatures, fichiers] = await Promise.all([
    prisma.vehicule.findMany({ where: { ...org, id: { in: [r.tracteurId, r.citerneId].filter((x): x is string => !!x) } } }),
    prisma.releveSignature.findMany({ where: { ...org, releveId: r.id } }),
    prisma.fichier.findMany({ where: { ...org, id: { in: avecPhoto.map((it) => reponses[it.id].photoId!) } } }),
  ]);
  const societe = await logoReleve(ctx.orgId, r.tracteurId, vehicules);
  const logo = societe?.logoId ? await prisma.fichier.findFirst({ where: { ...org, id: societe.logoId } }) : null;

  const pdf = await fichePdf({
    code: r.code,
    titre: r.titre,
    structure,
    reponses,
    entete,
    vehicules,
    jour: frJour(r.date),
    jourIso: isoDate(r.date),
    heure: r.createdAt.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: ZONE }),
    auteur: r.auteurNom,
    resultat: r.resultat ?? "",
    commentaire: r.commentaire,
    signature: r.signature,
    signatures: signatures.map((s) => ({ signataire: s.signataire, nom: s.nom, image: s.image, motif: s.motif, le: s.createdAt.toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: ZONE }) })),
    logo: logo ? Buffer.from(logo.contenu) : null,
    photos: avecPhoto.flatMap((it) => {
      const f = fichiers.find((x) => x.id === reponses[it.id].photoId);
      return f ? [{ libelle: [it.repere, it.libelle].filter(Boolean).join(" · "), image: Buffer.from(f.contenu) }] : [];
    }),
  });
  const nom = [r.code ?? r.titre, entete._tracteur, entete._remorque, isoDate(r.date)].filter(Boolean).join(" ").replace(/[^\p{L}\p{N}]+/gu, "-");
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="controle.pdf"; filename*=UTF-8''${encodeURIComponent(nom)}.pdf`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
