import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { ConfirmSubmit } from "@/components/grilles/ConfirmSubmit";
import { LigneForm } from "@/components/planning/LigneForm";
import { getCtx } from "@/lib/context";
import { prisma } from "@/lib/db";
import { isoDate } from "@/lib/format";
import { can } from "@/lib/permissions";
import { AJOUT_MANUEL, CRENEAUX, contexteNoms, jourPlanning } from "@/lib/planning";
import { parseDate } from "@/lib/records";
import { supprimerLigne } from "../actions";

export const metadata: Metadata = { title: "Ligne du planning" };

/** Fiche d’une ligne, ou nouvelle ligne avec l’identifiant « nouveau ». */
export default async function LignePage({ params, searchParams }: PageProps<"/planning/[id]">) {
  const { id } = await params;
  const { jour } = await searchParams;
  const ctx = await getCtx();
  const nouveau = id === "nouveau";
  if (!can(ctx.role, nouveau ? "create" : "update", "planning")) notFound();
  const org = { organizationId: ctx.orgId };
  const ligne = nouveau ? null : await prisma.planningLigne.findFirst({ where: { id, ...org } });
  if (!nouveau && !ligne) notFound();
  const [{ comptes }, vehicules, activites] = await Promise.all([
    contexteNoms(ctx),
    prisma.vehicule.findMany({ where: org, select: { immatriculation: true }, orderBy: { immatriculation: "asc" } }),
    prisma.planningLigne.findMany({ where: org, distinct: ["activite"], select: { activite: true }, orderBy: { activite: "asc" } }),
  ]);
  const voulu = typeof jour === "string" && parseDate(jour) ? jour : isoDate(jourPlanning());
  const date = ligne ? isoDate(ligne.date) : voulu;
  return (
    <div className="form">
      <Link href={`/planning?jour=${date}`} className="crumb"><ChevronLeft size={16} /> Planning</Link>
      <div className="pagehead">
        <div>
          <h1>{ligne ? ligne.nom ?? "Sans chauffeur" : "Ajouter une ligne"}</h1>
          {ligne && ligne.section !== AJOUT_MANUEL && <p>Ligne importée de l’onglet {ligne.section}. Un nouvel import de cet onglet la remplacera.</p>}
        </div>
      </div>
      <LigneForm
        id={ligne?.id ?? null}
        valeurs={{
          date, activite: ligne?.activite ?? "", nom: ligne?.nom ?? "", userId: ligne?.userId ?? "", creneau: ligne?.creneau ?? "", horaire: ligne?.horaire ?? "", vehicule: ligne?.vehicule ?? "",
          remorque: ligne?.remorque ?? "", mission: ligne?.mission ?? "", client: ligne?.client ?? "", voyages: ligne?.voyages ?? "", consigne: ligne?.consigne ?? "",
        }}
        comptes={comptes}
        creneaux={CRENEAUX}
        vehicules={vehicules.map((v) => v.immatriculation)}
        activites={activites.map((a) => a.activite)}
      />
      {ligne && can(ctx.role, "delete", "planning") && <form action={supprimerLigne.bind(null, ligne.id)} className="formbar"><ConfirmSubmit label="Supprimer la ligne" confirm="Confirmer la suppression" /></form>}
    </div>
  );
}
