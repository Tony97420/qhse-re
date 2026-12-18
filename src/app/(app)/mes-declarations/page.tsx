import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/Cell";
import { getCtx } from "@/lib/context";
import { prisma } from "@/lib/db";
import { frDate } from "@/lib/format";

export const metadata: Metadata = { title: "Mes déclarations" };

/** Tout ce que la personne connectée a déclaré ou rempli, du plus récent au plus ancien. */
export default async function MesDeclarations() {
  const ctx = await getCtx();
  const mine = { organizationId: ctx.orgId, createdById: ctx.userId };
  const take = 30;
  const [stops, evs, sigs, ints, rels] = await Promise.all([
    prisma.stopWork.findMany({ where: mine, orderBy: { createdAt: "desc" }, take, select: { id: true, createdAt: true, lieu: true, motif: true, statut: true } }),
    prisma.evenement.findMany({ where: mine, orderBy: { createdAt: "desc" }, take, select: { id: true, createdAt: true, type: true, lieu: true, statut: true } }),
    prisma.signalement.findMany({ where: mine, orderBy: { createdAt: "desc" }, take, select: { id: true, createdAt: true, lieu: true, description: true, statut: true } }),
    prisma.intervention.findMany({ where: mine, orderBy: { createdAt: "desc" }, take, select: { id: true, createdAt: true, description: true, statut: true } }),
    prisma.releve.findMany({ where: mine, orderBy: { createdAt: "desc" }, take, select: { id: true, createdAt: true, titre: true, resultat: true } }),
  ]);
  const items = [
    ...stops.map((x) => ({ id: x.id, at: x.createdAt, k: "Stop work", t: `${x.lieu} · ${x.motif}`, s: x.statut ?? "", href: `/stopwork/${x.id}` })),
    ...evs.map((x) => ({ id: x.id, at: x.createdAt, k: "Fiche d’incident", t: [x.type, x.lieu].filter(Boolean).join(" · "), s: x.statut ?? "", href: `/evenements/${x.id}` })),
    ...sigs.map((x) => ({ id: x.id, at: x.createdAt, k: "Situation dangereuse", t: `${x.lieu} · ${x.description}`, s: x.statut ?? "", href: `/signalements/${x.id}` })),
    ...ints.map((x) => ({ id: x.id, at: x.createdAt, k: "Demande d’intervention", t: x.description, s: x.statut ?? "", href: `/interventions/${x.id}` })),
    ...rels.map((x) => ({ id: x.id, at: x.createdAt, k: "Contrôle", t: x.titre, s: x.resultat ?? "", href: `/controles/${x.id}` })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>Mes déclarations</h1>
          <p>Vos contrôles, incidents, arrêts et signalements, et la suite qui leur est donnée.</p>
        </div>
        <Link className="btn btn-primary" href="/declarer">Déclarer</Link>
      </div>
      {items.length === 0 ? (
        <div className="empty"><b>Rien pour le moment</b>Ce que vous déclarez apparaîtra ici, avec son statut.</div>
      ) : (
        <ul className="feed">
          {items.map((x) => (
            <li key={x.k + x.id} style={{ justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ minWidth: 0 }}>
                <span className="muted" style={{ display: "block", fontSize: "0.8125rem" }}>{x.k} · {frDate(new Date(Date.UTC(x.at.getFullYear(), x.at.getMonth(), x.at.getDate())))}</span>
                <Link href={x.href} className="clip" style={{ display: "block" }}>{x.t}</Link>
              </span>
              <Badge value={x.s} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
