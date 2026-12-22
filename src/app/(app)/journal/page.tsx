import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCtx } from "@/lib/context";
import { prisma } from "@/lib/db";
import { MODULES, isModuleKey } from "@/lib/modules";
import { canSeeJournal } from "@/lib/permissions";

export const metadata: Metadata = { title: "Journal d’activité" };

export default async function JournalPage() {
  const ctx = await getCtx();
  if (!canSeeJournal(ctx.role)) notFound();
  const rows = await prisma.journal.findMany({ where: { organizationId: ctx.orgId }, orderBy: { createdAt: "desc" }, take: 300 });
  return (
    <>
      <div className="pagehead">
        <div>
          <h1>Journal d’activité</h1>
          <p>Qui a créé, modifié ou supprimé quoi, et quand. Les 300 dernières opérations.</p>
        </div>
      </div>
      {rows.length === 0 ? <div className="empty">Aucune activité pour le moment.</div> : (
        <div className="tablewrap">
          <table className="stack">
            <thead><tr><th>Date</th><th>Personne</th><th>Module</th><th>Opération</th><th>Fiche</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td data-label="Date">{r.createdAt.toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: process.env.TZ_AFFICHAGE ?? "Indian/Reunion" })}</td>
                  <td data-label="Personne">{r.userName}</td>
                  <td data-label="Module">{isModuleKey(r.module) ? MODULES[r.module].title : r.module === "releves" ? "Contrôles" : r.module === "grilles" ? "Grilles" : r.module === "trajet" ? "Itinéraire et météo" : r.module === "diffusions" ? "Diffusion" : r.module}</td>
                  <td data-label="Opération">{r.operation}</td>
                  <td data-label="Fiche">
                    {(isModuleKey(r.module) || r.module === "releves" || r.module === "diffusions" || (r.module === "grilles" && r.recordId.startsWith("c"))) && r.operation !== "suppression" ? (
                      <Link href={`/${r.module === "releves" ? "controles" : r.module}/${r.recordId}`}>{r.resume || "Ouvrir"}</Link>
                    ) : r.resume}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
