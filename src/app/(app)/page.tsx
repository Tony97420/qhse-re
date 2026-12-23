import type { Metadata } from "next";
import Link from "next/link";
import { after } from "next/server";
import { avancerAlertes } from "@/lib/alertes";
import { prisma } from "@/lib/db";
import { clesPush } from "@/lib/push";
import { NotificationsDepart } from "@/components/depart/NotificationsDepart";
import { OctagonX } from "lucide-react";
import { DueDate } from "@/components/Cell";
import { DeclarerTiles } from "@/components/DeclarerTiles";
import { getCtx } from "@/lib/context";
import { accesTerrain } from "@/lib/permissions";
import { dashboardData } from "@/lib/dashboard";
import { ALire } from "@/components/diffusions/ALire";
import { listeALire } from "@/lib/diffusions";
import { AutoRefresh } from "@/components/AutoRefresh";
import { AlertesDepart } from "@/components/depart/AlertesDepart";
import { CarteDepart } from "@/components/depart/CarteDepart";
import { HumeurForm } from "@/components/depart/HumeurForm";
import { alertesDepart, responsablesDepart, estResponsable, mesDeparts, voitDeparts } from "@/lib/depart";
import { MesTournees } from "@/components/planning/MesTournees";
import { jourPlanning, mesTournees } from "@/lib/planning";
import { SignalementFeed } from "@/components/SignalementFeed";

export const metadata: Metadata = { title: "Tableau de bord" };

export default async function Dashboard() {
  const ctx = await getCtx();
  const [d, aLire, tournees, departs, alertes] = await Promise.all([dashboardData(ctx), listeALire(ctx), mesTournees(ctx, jourPlanning(), jourPlanning(1)), mesDeparts(ctx), alertesDepart(ctx)]);
  if (voitDeparts(ctx)) after(() => avancerAlertes(ctx.orgId));
  // Rappel à l’accueil tant que le responsable n’a aucun téléphone inscrit.
  const aInscrire = (await estResponsable(ctx)) && (await prisma.abonnementPush.count({ where: { organizationId: ctx.orgId, userId: ctx.userId } })) === 0;
  // L’humeur passe avant tout le reste : elle est demandée dès l’accueil, puis les contrôles s’ouvrent.
  const sansHumeur = departs.find((p) => !p.humeurFaite);
  const full = !accesTerrain(ctx.role);
  const max = Math.max(1, ...d.byOrigin.map(([, n]) => n));
  const maxEv = Math.max(1, ...d.eventsByType.map(([, n]) => n));
  const heading = !full
    ? `Bonjour ${ctx.userName.split(" ")[0]}`
    : d.lateActions
      ? `${d.lateActions} action${d.lateActions > 1 ? "s" : ""} en retard à traiter`
      : "Aucune action en retard";

  const tiles = <DeclarerTiles role={ctx.role} />;

  const stats = [
    { href: "/evenements", v: d.daysWithoutAccident ?? "–", l: "jours sans accident déclaré", k: "Sécurité", lead: true },
    { href: "/stopwork", v: d.stops.length, l: d.stops.length > 1 ? "arrêts de travail en cours" : "arrêt de travail en cours", k: "Stop work", alert: d.stops.length > 0 },
    ...(d.controles.suivis
      ? [{ href: "/controles", v: `${d.controles.faits}/${d.controles.total}`, l: "tracteurs contrôlés aujourd’hui", k: "Contrôles du jour", alert: false }]
      : []),
    { href: "/actions", v: d.ecartsControle, l: "écarts de contrôle à traiter", k: "Contrôles", alert: d.ecartsControle > 0 },
    { href: "/actions", v: d.openActions, l: `actions ouvertes, dont ${d.lateActions} en retard`, k: "Plan d’actions", alert: d.lateActions > 0 },
    { href: "/signalements", v: d.signalementsThisMonth, l: "situations dangereuses signalées ce mois-ci", k: "Signalements" },
    { href: "/risques", v: d.criticalRisks, l: "risques critiques (score 12 et plus)", k: "DUER", alert: d.criticalRisks > 0 },
    { href: "/echeances", v: d.echeancesParc.sous30, l: `échéances du parc sous 30 jours, dont ${d.echeancesParc.depassees} dépassée${d.echeancesParc.depassees > 1 ? "s" : ""}`, k: "Parc", alert: d.echeancesParc.depassees > 0 },
    { href: "/equipements", v: d.equipmentDue, l: "équipements à échéance sous 30 jours", k: "Équipements" },
    { href: "/stock", v: d.stockAlerts, l: "articles en alerte de stock", k: "Stock" },
  ];

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>{heading}</h1>
          <p>{ctx.orgName} · {new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
        </div>
      </div>

      {full && d.stops.length > 0 && (
        <section className="stopalert" role="alert" aria-labelledby="t-stop">
          <h2 id="t-stop"><OctagonX size={20} /> {d.stops.length > 1 ? `${d.stops.length} arrêts de travail en cours` : "Un arrêt de travail en cours"}</h2>
          <ul>
            {d.stops.map((x) => (
              <li key={x.id}>
                <Link href={`/stopwork/${x.id}`}><b>{x.lieu}</b> · {x.motif}</Link>
                <span>{x.declarant}{x.heure ? `, à ${x.heure}` : ""}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {voitDeparts(ctx) && <AutoRefresh seconds={60} />}
      {aInscrire && <NotificationsDepart cle={(await clesPush()).publique} />}
      <AlertesDepart alertes={alertes} />
      {sansHumeur ? (
        <section className="humeur-accueil" aria-labelledby="t-humeur">
          <h2 id="t-humeur" className="humeur-titre">Comment ça va aujourd’hui ?</h2>
          <HumeurForm cle={sansHumeur.cle} lecteurs={(await responsablesDepart(ctx.orgId)).liste.map((r) => r.nom).join(", ")} titreId="t-humeur" />
        </section>
      ) : (
        <CarteDepart departs={departs} />
      )}

      <MesTournees tournees={tournees} titre="Mes tournées" />

      <ALire items={aLire} />

      {tiles}

      {full ? (
        <>
          <div className="stats">
            {stats.map((s) => (
              <Link key={s.k} href={s.href} className={`stat${s.lead ? " lead" : ""}${s.alert ? " alert-on" : ""}`}>
                <span className="k">{s.k}</span>
                <span className="v">{s.v}</span>
                <span className="l">{s.l}</span>
              </Link>
            ))}
          </div>
          {d.controles.suivis && d.controles.manquants.length > 0 && (
            <p className="muted" style={{ marginTop: -16, marginBottom: 28 }}>
              Sans contrôle quotidien aujourd’hui : {d.controles.manquants.map((t) => t.immatriculation).join(", ")}.
            </p>
          )}
          <div className="grid2">
            <section>
              <h2>Prochaines échéances</h2>
              {d.due.length === 0 ? (
                <div className="empty">Aucune échéance planifiée.</div>
              ) : (
                <div className="tablewrap">
                  <table className="stack">
                    <thead><tr><th>Échéance</th><th>Objet</th><th>Responsable ou lieu</th></tr></thead>
                    <tbody>
                      {d.due.map((x, i) => (
                        <tr key={i}>
                          <td data-label="Échéance"><DueDate value={x.date} /></td>
                          <td data-label="Objet"><Link className="rowlink" href={x.href}>{x.label}</Link></td>
                          <td data-label="Responsable">{x.who}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
            <section>
              <h2>Actions ouvertes par origine</h2>
              {d.byOrigin.length === 0 ? <p className="muted">Aucune action ouverte.</p> : (
                <div className="bars">
                  {d.byOrigin.map(([o, n]) => (
                    <div className="bar" key={o}><span>{o}</span><i style={{ width: `${(n / max) * 100}%` }} /><b>{n}</b></div>
                  ))}
                </div>
              )}
              <h2 style={{ marginTop: 28 }}>Événements déclarés</h2>
              <div className="bars">
                {d.eventsByType.map(([t, n]) => (
                  <div className="bar" key={t}><span>{t}</span><i className={t.startsWith("Accident") ? "" : "soft"} style={{ width: `${(n / maxEv) * 100}%`, minWidth: n ? 4 : 0 }} /><b>{n}</b></div>
                ))}
              </div>
            </section>
          </div>
        </>
      ) : (
        <section>
          <h2>Derniers signalements de l’entreprise</h2>
          <SignalementFeed items={d.recentSignalements} />
          <p style={{ marginTop: 20 }}><Link href="/documents">Consulter les documents de prévention</Link></p>
        </section>
      )}
    </>
  );
}
