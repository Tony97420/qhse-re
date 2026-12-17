import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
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

  const stats = [
    { href: "/evenements", v: d.daysWithoutAccident ?? "–", l: "jours sans accident déclaré", k: "Sécurité", lead: true },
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
        {can(ctx.role, "create", "signalements") && (
          <Link href="/signalements/nouveau" className="btn btn-primary"><AlertTriangle size={18} /> Signaler une situation dangereuse</Link>
        )}
      </div>

      {full ? (
        <>
          <div className="stats">
            {stats.map((s) => (
              <Link key={s.href} href={s.href} className={`stat${s.lead ? " lead" : ""}${s.alert ? " alert-on" : ""}`}>
                <span className="k">{s.k}</span>
                <span className="v">{s.v}</span>
                <span className="l">{s.l}</span>
              </Link>
            ))}
          </div>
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
