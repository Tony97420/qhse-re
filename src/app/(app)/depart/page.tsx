import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { Suspense } from "react";
import { Check, ChevronRight, CloudSun, OctagonX } from "lucide-react";
import { AutoRefresh } from "@/components/AutoRefresh";
import { lienDepart, quand, vehicules } from "@/components/depart/CarteDepart";
import { HumeurForm } from "@/components/depart/HumeurForm";
import { OptionsLieux } from "@/components/trajet/OptionsLieux";
import { ResultatTrajet } from "@/components/trajet/ResultatTrajet";
import { EffacerBrouillon } from "@/components/grilles/EffacerBrouillon";
import { avancerAlertes, cleAlerte } from "@/lib/alertes";
import { getCtx } from "@/lib/context";
import { isoDate } from "@/lib/format";
import { cleBrouillon } from "@/lib/grilles";
import { prisma } from "@/lib/db";
import { mesDeparts, responsablesDepart, type PriseDePoste } from "@/lib/depart";
import { can } from "@/lib/permissions";
import { jourLong, jourPlanning } from "@/lib/planning";
import { destinationProbable, heureLocale, sitesTrajet, type Demande } from "@/lib/trajet";
import { confirmerDepart } from "./actions";

export const metadata: Metadata = { title: "Avant le départ" };

const PERIODES: Record<string, string> = { Quotidienne: "À faire chaque jour", Hebdomadaire: "À faire une fois par semaine", Mensuelle: "À faire une fois par mois" };

export default async function AvantDepartPage({ searchParams }: PageProps<"/depart">) {
  const ctx = await getCtx();
  if (!can(ctx.role, "create", "releves")) notFound();
  const sp = await searchParams;
  const un = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const departs = await mesDeparts(ctx);
  const p = departs.find((x) => x.cle === un("d")) ?? departs.find((x) => !x.finiLe) ?? departs.at(-1);

  const autres = (
    <section className="trajet-liens" aria-labelledby="t-autres">
      <h2 id="t-autres">Hors planning</h2>
      <ul>
        <li><Link href="/controles">Faire un autre contrôle</Link></li>
        <li><Link href="/trajet">Vérifier un autre trajet</Link></li>
      </ul>
    </section>
  );
  if (!p)
    return (
      <>
        <div className="pagehead"><div><h1>Avant le départ</h1><p>Vos contrôles suivent l’heure et le véhicule du planning.</p></div></div>
        <div className="empty" style={{ marginBottom: 32 }}><b>Aucun départ prévu aujourd’hui</b>Si vous devez rouler, prévenez la logistique : votre départ s’affichera ici.</div>
        {autres}
      </>
    );

  const [humeur, { liste }] = await Promise.all([
    prisma.humeur.findUnique({ where: { organizationId_userId_date: { organizationId: ctx.orgId, userId: ctx.userId, date: p.date } } }),
    responsablesDepart(ctx.orgId),
  ]);
  const lecteurs = liste.map((r) => r.nom).join(", ") || "les administrateurs";
  const restants = p.controles.filter((c) => !c.fait);
  const etape = !humeur || un("humeur") === "1" ? 1 : restants.length ? 2 : p.trajetLe ? 0 : 3;
  const attente = p.etat === "defaut" || (humeur && humeur.niveau !== "bien" && !humeur.vuLe);

  // Tant que le chauffeur attend, son écran fait avancer les relances, même sans tâche planifiée.
  if (attente) after(() => avancerAlertes(ctx.orgId));
  const suivi = p.etat === "defaut" ? await prisma.alerteDepart.findUnique({ where: { organizationId_cle: { organizationId: ctx.orgId, cle: cleAlerte(p) } }, select: { prisPar: true } }) : null;

  return (
    <div className="depart">
      {attente && <AutoRefresh seconds={20} />}
      {un("ok") === "controle" && un("fait") && <EffacerBrouillon cle={cleBrouillon(un("fait"), Number(un("v")), { cle: un("d"), jour: isoDate(jourPlanning()) })} />}
      <h1>Avant le départ</h1>
      {departs.length > 1 && (
        <nav className="depart-choix" aria-label="Choisir le départ">
          {departs.map((x) => <Link key={`${x.cle}-${+x.date}`} href={lienDepart(x)} aria-current={x === p ? "page" : undefined}>{quand(x)}<span>{x.vehicule}</span></Link>)}
        </nav>
      )}
      <header className="depart-tete">
        <b>{quand(p)}</b>
        <div>
          <span>{vehicules(p)}</span>
          <span className="muted">{+p.date === +jourPlanning() ? "" : `${jourLong(p.date)}. `}{p.missions.join(" / ")}</span>
        </div>
      </header>

      <Situation p={p} suiviPar={suivi?.prisPar ?? null} />
      {un("ok") === "controle" && etape === 2 && <p className="alert success" role="status">Contrôle enregistré.{p.etat !== "defaut" && " Passez au suivant."}</p>}

      <ol className="etapes">
        <Etape n={1} titre="Votre humeur" fait={!!humeur} active={etape === 1}>
          {etape === 1 ? (
            <HumeurForm cle={p.cle} lecteurs={lecteurs} />
          ) : humeur?.niveau === "bien" ? (
            <p className="muted">Tout va bien. <Link href={`${lienDepart(p)}&humeur=1`}>Changer ma réponse</Link></p>
          ) : humeur?.vuLe ? (
            <p className="muted" role="status">{humeur.vuPar} a lu votre message à {heureLocale(humeur.vuLe)}.</p>
          ) : (
            humeur && (
              <p className={`alert depart-humeur v-${humeur.niveau}`} role="status">
                Votre message attend d’être lu par {lecteurs}.
                {humeur.niveau === "mal" && " Appelez votre responsable avant de prendre la route."}
              </p>
            )
          )}
        </Etape>

        <Etape n={2} titre="Contrôles du véhicule" fait={!!humeur && restants.length === 0} active={etape === 2}>
          {p.horsFlotte && <p className="alert info">{p.vehicule} n’est pas dans la flotte : les contrôles hebdomadaire et mensuel ne peuvent pas être suivis. Signalez-le à la logistique.</p>}
          {p.controles.length === 0 && <p className="muted">Aucun contrôle n’est demandé pour ce véhicule.</p>}
          <ul className="depart-controles">
            {p.controles.map((c) => {
              const params = new URLSearchParams({ grille: c.grilleId, depart: p.cle });
              if (p.tracteurId) params.set("tracteur", p.tracteurId);
              if (p.citerneId) params.set("citerne", p.citerneId);
              return (
                <li key={c.grilleId}>
                  <span><b>{c.titre}</b><span className="muted">{c.fait ? faitLe(c.fait, p) : PERIODES[c.frequence]}</span></span>
                  {c.fait ? <Check size={22} aria-label="Fait" className="ok" /> : etape === 2 && <Link className={`btn ${c === restants[0] ? "btn-primary" : "btn-ghost"}`} href={`/controles/nouveau?${params}`}>Commencer <ChevronRight size={18} aria-hidden /></Link>}
                </li>
              );
            })}
          </ul>
          {etape === 2 && <p className="muted">Un autre véhicule que celui du planning ? Prévenez la logistique avant de faire les contrôles.</p>}
        </Etape>

        <Etape n={3} titre="Route et météo" fait={etape === 0} active={etape === 3}>
          {etape === 3 && <Trajet p={p} de={un("de")} vers={un("vers")} />}
          {p.trajetLe && <p className="muted">Vérifiées à {heureLocale(p.trajetLe)}. {p.trajetResume}</p>}
        </Etape>
      </ol>
      {autres}
    </div>
  );
}

function faitLe(f: { le: Date; par: string | null }, p: PriseDePoste) {
  const jour = f.le.toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "Indian/Reunion" });
  return `Fait ${f.le >= p.ouvertureLe ? "" : `le ${jour} `}à ${heureLocale(f.le)}${f.par ? ` par ${f.par}` : ""}`;
}

function Etape({ n, titre, fait, active, children }: { n: number; titre: string; fait: boolean; active: boolean; children: React.ReactNode }) {
  return (
    <li className={active ? "active" : fait ? "fait" : ""} aria-current={active ? "step" : undefined}>
      <span className="etape-n" aria-hidden>{fait && !active ? <Check size={18} strokeWidth={3} /> : n}</span>
      <div><h2>{titre}{fait && !active && <span className="visually-hidden"> : fait</span>}</h2>{children}</div>
    </li>
  );
}

/** Ce que le chauffeur doit savoir tout de suite : décision, défaut en attente, retard ou feu vert. */
function Situation({ p, suiviPar }: { p: PriseDePoste; suiviPar: string | null }) {
  if (p.etat === "refuse")
    return (
      <div className="stopalert" role="alert">
        <h2><OctagonX size={20} aria-hidden /> Ne partez pas</h2>
        <p>{p.decision!.par} : {p.decision!.motif}</p>
      </div>
    );
  if (p.etat === "defaut")
    return (
      <div className="stopalert" role="alert">
        <h2><OctagonX size={20} aria-hidden /> Attendez une décision avant de partir</h2>
        <p>Point non conforme signalé : {p.defauts.map((d) => d.point).join(" ; ")}. {suiviPar ? `${suiviPar} s’en occupe.` : "Vos responsables sont alertés dans l’application. Appelez-les s’ils tardent à répondre."}</p>
      </div>
    );
  return (
    <>
      {p.etat === "autorise" && <p className="alert info" role="status"><b>Départ autorisé par {p.decision!.par}.</b> {p.decision!.motif}</p>}
      {p.finiLe ? (
        <p className="alert success" role="status">Toutes les étapes sont faites{p.finiLe > p.limite && p.heure ? `, après l’heure prévue (${p.heure})` : ""}. Bonne route.</p>
      ) : p.etat === "retard" ? (
        <p className="alert error" role="status">L’heure prévue est passée. Terminez les étapes avant de partir, vos responsables voient ce retard.</p>
      ) : null}
    </>
  );
}

async function Trajet({ p, de, vers }: { p: PriseDePoste; de: string; vers: string }) {
  const ctx = await getCtx();
  const sites = await sitesTrajet(ctx);
  const depot = sites.find((s) => s.type === "Dépôt") ?? sites[0];
  const depart = de || (depot ? `site:${depot.id}` : "");
  const d: Demande = {
    de: depart,
    vers: vers || destinationProbable(p.missions, sites, depart),
    jour: +p.date > +jourPlanning() ? "demain" : "aujourdhui",
    heure: p.heure ?? heureLocale(new Date()),
  };
  const cle = `${d.de}-${d.vers}`;
  return (
    <>
      <Form action="/depart" className="trajet-form" key={`form-${cle}`} scroll={false}>
        <input type="hidden" name="d" value={p.cle} />
        <div className="fields">
          <div className="field"><label htmlFor="de">Départ</label><select id="de" name="de" required defaultValue={d.de}><option value="">Choisir…</option><OptionsLieux sites={sites} /></select></div>
          <div className="field"><label htmlFor="vers">Destination</label><select id="vers" name="vers" required defaultValue={d.vers}><option value="">Choisir…</option><OptionsLieux sites={sites} /></select></div>
        </div>
        <button className="btn btn-ghost" type="submit"><CloudSun size={18} aria-hidden /> {d.vers ? "Changer le trajet" : "Vérifier le trajet"}</button>
      </Form>
      {d.de && d.vers && (
        <Suspense key={cle} fallback={<p className="trajet-attente" role="status">Recherche de l’itinéraire et de la météo…</p>}>
          <ResultatTrajet ctx={ctx} d={d} ok={false} confirmer={confirmerDepart} bouton="J’ai tout vérifié" champs={{ d: p.cle }} />
        </Suspense>
      )}
    </>
  );
}
