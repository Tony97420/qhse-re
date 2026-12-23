import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { AutoRefresh } from "@/components/AutoRefresh";
import { Badge } from "@/components/Cell";
import { quand, vehicules } from "@/components/depart/CarteDepart";
import { DecisionForm } from "@/components/depart/DecisionForm";
import { VISAGES } from "@/components/depart/Visage";
import { getCtx } from "@/lib/context";
import { prisma } from "@/lib/db";
import { alertesDepart, avancement, ETATS, estResponsable, peutDecider, prisesDePoste, responsablesDepart, voitDeparts } from "@/lib/depart";
import { isoDate } from "@/lib/format";
import { can } from "@/lib/permissions";
import { plusJours } from "@/lib/plan";
import { jourLong, jourPlanning } from "@/lib/planning";
import { parseDate } from "@/lib/records";
import { heureLocale } from "@/lib/trajet";
import { avancerAlertes, cleAlerte } from "@/lib/alertes";
import { NotificationsDepart } from "@/components/depart/NotificationsDepart";
import { clesPush } from "@/lib/push";
import { humeurVue, prendreEnCharge } from "./actions";

export const metadata: Metadata = { title: "Départs" };

export default async function DepartsPage({ searchParams }: PageProps<"/departs">) {
  const ctx = await getCtx();
  if (!voitDeparts(ctx)) notFound();
  const sp = await searchParams;
  const auj = jourPlanning();
  const demande = typeof sp.jour === "string" ? parseDate(sp.jour) : null;
  const jour = demande && !Number.isNaN(demande.getTime()) ? demande : auj;
  const cEstAuj = +jour === +auj;
  const [prises, sansCompte, alertes, decide, responsable, resp] = await Promise.all([
    prisesDePoste(ctx.orgId, [jour]),
    prisma.planningLigne.findMany({ where: { organizationId: ctx.orgId, date: jour, vehicule: { not: null }, nom: { not: null }, userId: null }, distinct: ["nom"], select: { nom: true } }),
    alertesDepart(ctx),
    peutDecider(ctx),
    estResponsable(ctx),
    responsablesDepart(ctx.orgId),
  ]);
  // Un refus reste modifiable : le départ peut être autorisé une fois le défaut réparé.
  const aDecider = cEstAuj ? [...alertes.departs, ...prises.filter((p) => p.etat === "refuse")] : [];
  const suivies = new Map((await prisma.alerteDepart.findMany({ where: { organizationId: ctx.orgId, cle: { in: aDecider.map(cleAlerte) }, prisLe: { not: null } }, select: { cle: true, prisPar: true, prisLe: true } })).map((a) => [a.cle, a]));
  // Sans tâche planifiée (préversion), les relances avancent quand quelqu’un regarde les départs.
  after(() => avancerAlertes(ctx.orgId));
  const prets = prises.filter((p) => p.finiLe).length;

  return (
    <>
      {cEstAuj && <AutoRefresh seconds={30} />}
      <div className="pagehead">
        <div>
          <h1>Départs</h1>
          <p>Humeur, contrôles du véhicule, route et météo, à terminer avant l’heure du planning.</p>
        </div>
      </div>
      {responsable && <NotificationsDepart cle={(await clesPush()).publique} />}
      <nav className="jours" aria-label="Choisir le jour">
        <Link className="iconbtn" href={`/departs?jour=${isoDate(plusJours(jour, -1))}`} aria-label="Jour précédent"><ChevronLeft size={22} /></Link>
        <h2>{jourLong(jour)}</h2>
        <Link className="iconbtn" href={`/departs?jour=${isoDate(plusJours(jour, 1))}`} aria-label="Jour suivant"><ChevronRight size={22} /></Link>
      </nav>

      {cEstAuj && alertes.humeurs.length > 0 && (
        <section className="depart-alertes" aria-labelledby="t-humeurs">
          <h2 id="t-humeurs">Messages des chauffeurs</h2>
          <p className="muted">Visibles seulement par {resp.liste.map((r) => r.nom).join(", ")}.</p>
          <ul>
            {alertes.humeurs.map((h) => {
              const { Icone, label } = VISAGES.find((v) => v.niveau === h.niveau)!;
              return (
                <li key={h.id} className={`v-${h.niveau}`}>
                  <Icone size={36} strokeWidth={1.75} aria-label={label} />
                  <div><b>{h.nom}</b><span className="muted"> à {heureLocale(h.createdAt)}</span><p>{h.commentaire}</p></div>
                  <form action={humeurVue.bind(null, h.id)}><button className="btn" type="submit">J’ai lu, je m’en occupe</button></form>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {aDecider.length > 0 && (
        <section className="depart-alertes" aria-labelledby="t-decider">
          <h2 id="t-decider">À suivre avant le départ</h2>
          <ul>
            {aDecider.map((p) => (
              <li key={`${p.userId}-${p.cle}`} className="a-decider">
                <div>
                  <p className="depart-ligne"><b>{quand(p)}</b> <b>{p.nom}</b> <span>{vehicules(p)}</span> <Badge value={ETATS[p.etat]} /></p>
                  {p.defauts.map((d, i) => (
                    <p key={i}>{can(ctx.role, "read", "releves") && decide ? <Link href={`/controles/${d.releveId}`}>{d.point}</Link> : d.point}{d.commentaire ? ` : ${d.commentaire}` : ""}{d.recuLe && <span className="muted"> (relevé à {heureLocale(d.le)} sans réseau, reçu à {heureLocale(d.recuLe)})</span>}</p>
                  ))}
                  {p.etat === "refuse" && <p>Refusé par {p.decision!.par} : {p.decision!.motif}</p>}
                  <p className="muted">{avancement(p)}</p>
                  {suivies.has(cleAlerte(p)) ? (
                    <p><b>{suivies.get(cleAlerte(p))!.prisPar}</b> s’en occupe depuis {heureLocale(suivies.get(cleAlerte(p))!.prisLe!)}.</p>
                  ) : (
                    decide && p.etat !== "refuse" && <form action={prendreEnCharge.bind(null, cleAlerte(p))}><button className="btn btn-ghost btn-sm" type="submit">Je m’en occupe</button></form>
                  )}
                </div>
                {decide && p.etat !== "bientot" && <DecisionForm userId={p.userId} jour={isoDate(p.date)} cle={p.cle} defauts={p.defauts.length} nom={p.nom} />}
              </li>
            ))}
          </ul>
        </section>
      )}

      {prises.length === 0 ? (
        <div className="empty"><b>Aucun départ à suivre ce jour</b>Les départs viennent du planning, pour les chauffeurs reliés à un compte.</div>
      ) : (
        <section aria-labelledby="t-tous">
          <h2 id="t-tous">{prets} départ{prets > 1 ? "s" : ""} prêt{prets > 1 ? "s" : ""} sur {prises.length}</h2>
          <div className="tablewrap">
            <table className="stack planning">
              <thead><tr><th scope="col">Heure</th><th scope="col">Chauffeur</th><th scope="col">Véhicule</th><th scope="col">Avancement</th><th scope="col">État</th></tr></thead>
              <tbody>
                {prises.map((p) => (
                  <tr key={`${p.userId}-${p.cle}`}>
                    <td data-label="Heure"><b>{quand(p)}</b></td>
                    <td data-label="Chauffeur">{p.nom}</td>
                    <td data-label="Véhicule"><span>{vehicules(p)}{p.horsFlotte && <span className="muted sous">Absent de la flotte</span>}</span></td>
                    <td data-label="Avancement">
                      <span>
                        {p.finiLe ? `Terminé à ${heureLocale(p.finiLe)}${p.finiLe > p.limite ? ", après l’heure" : ""}` : avancement(p)}
                        {p.decision && <span className="muted sous">{p.decision.choix === "autorise" ? "Autorisé" : "Refusé"} par {p.decision.par} à {heureLocale(p.decision.le)} : {p.decision.motif}</span>}
                      </span>
                    </td>
                    <td data-label="État"><Badge value={p.etat === "retard" && !cEstAuj ? "Non fait" : ETATS[p.etat]} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {sansCompte.length > 0 && <p className="muted" style={{ marginTop: 14 }}>Sans compte, donc sans suivi : {sansCompte.map((l) => l.nom).join(", ")}.</p>}
      {responsable && resp.parDefaut && <p className="alert info" style={{ marginTop: 18 }}>Aucun responsable n’est désigné : les administrateurs reçoivent les messages des chauffeurs. {ctx.role === "admin" && <Link href="/utilisateurs">Désigner des responsables</Link>}</p>}
    </>
  );
}
