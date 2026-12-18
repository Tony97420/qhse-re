import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ClipboardCheck, Hammer, OctagonX, Siren } from "lucide-react";
import { DueDate } from "@/components/Cell";
import { getCtx } from "@/lib/context";
import { dashboardData } from "@/lib/dashboard";
import { can } from "@/lib/permissions";
import { SignalementFeed } from "@/components/SignalementFeed";

export const metadata: Metadata = { title: "Tableau de bord" };

export default async function Dashboard() {
  const ctx = await getCtx();
  const d = await dashboardData(ctx);
  const full = ctx.role !== "salarie";
  const max = Math.max(1, ...d.byOrigin.map(([, n]) => n));
  const maxEv = Math.max(1, ...d.eventsByType.map(([, n]) => n));
  const heading = !full
    ? `Bonjour ${ctx.userName.split(" ")[0]}`
    : d.lateActions
      ? `${d.lateActions} action${d.lateActions > 1 ? "s" : ""} en retard à traiter`
      : "Aucune action en retard";

  const terrain = [
    { href: "/stopwork/nouveau", label: "Stop work", sub: "Arrêter un travail dangereux", Icon: OctagonX, tone: "stop", ok: can(ctx.role, "create", "stopwork") },
    { href: "/controles", label: "Faire un contrôle", sub: "Véhicule, site, évaluation", Icon: ClipboardCheck, tone: "", ok: can(ctx.role, "create", "releves") },
    { href: "/evenements/nouveau", label: "Fiche d’incident", sub: "Accident, presqu’accident, déversement", Icon: Siren, tone: "", ok: can(ctx.role, "create", "evenements") },
    { href: "/signalements/nouveau", label: "Situation dangereuse", sub: "Une photo, un lieu", Icon: AlertTriangle, tone: "", ok: can(ctx.role, "create", "signalements") },
    { href: "/interventions/nouveau", label: "Demande d’intervention", sub: "Problème technique", Icon: Hammer, tone: "", ok: can(ctx.role, "create", "interventions") },
  ].filter((t) => t.ok);
  const tiles = (
    <nav className="terrain" aria-label="Actions terrain">
      {terrain.map(({ href, label, sub, Icon, tone }) => (
        <Link key={href} href={href} className={`terrain-tile ${tone}`}>
          <Icon size={26} strokeWidth={2} />
          <b>{label}</b>
          <span>{sub}</span>
        </Link>
      ))}
    </nav>
  );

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
