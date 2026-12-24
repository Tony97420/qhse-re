import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ClipboardCheck, CloudSun, Smile } from "lucide-react";
import { AutoRefresh } from "@/components/AutoRefresh";
import { lienDepart, quand, vehicules } from "@/components/depart/CarteDepart";
import { ListeControles, Situation } from "@/components/depart/Etapes";
import { HumeurForm } from "@/components/depart/HumeurForm";
import { VISAGES } from "@/components/depart/Visage";
import { OptionsLieux } from "@/components/trajet/OptionsLieux";
import { ResultatTrajet } from "@/components/trajet/ResultatTrajet";
import { EffacerBrouillon } from "@/components/grilles/EffacerBrouillon";
import { attenteChauffeur } from "@/lib/attente";
import { getCtx } from "@/lib/context";
import { isoDate } from "@/lib/format";
import { cleBrouillon } from "@/lib/grilles";
import { prisma } from "@/lib/db";
import { mesDeparts, responsablesDepart, type Niveau, type PriseDePoste } from "@/lib/depart";
import { can } from "@/lib/permissions";
import { jourLong, jourPlanning } from "@/lib/planning";
import { destinationProbable, heureLocale, sitesTrajet, type Demande } from "@/lib/trajet";
import { confirmerDepart } from "./actions";

export const metadata: Metadata = { title: "Avant le départ" };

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
  const { attente, suiviPar } = await attenteChauffeur(ctx.orgId, p, humeur);

  const prenom = ctx.userName.split(" ")[0];
  const bloque = p.etat === "refuse" || p.etat === "defaut";
  const aAppeler = humeur?.niveau === "mal" && !humeur.vuLe;
  const faits = p.controles.length - restants.length;
  const titre =
    etape === 1 ? `${prenom}, comment ça va aujourd’hui ?`
    : etape === 2 ? "Vos contrôles"
    : etape === 3 ? "Route et météo"
    : bloque ? "Avant le départ"
    : aAppeler ? "Tout est fait"
    : `Bonne route, ${prenom} !`;
  const Visage = VISAGES.find((v) => v.niveau === humeur?.niveau)?.Icone ?? Smile;

  return (
    <div className="depart">
      {attente && <AutoRefresh seconds={20} />}
      {un("ok") === "controle" && un("fait") && <EffacerBrouillon cle={cleBrouillon(un("fait"), Number(un("v")), { cle: un("d"), jour: isoDate(jourPlanning()) })} />}

      {etape !== 1 && (
        <>
          {departs.length > 1 && (
            <nav className="depart-choix" aria-label="Choisir le départ">
              {departs.map((x) => <Link key={`${x.cle}-${+x.date}`} href={lienDepart(x)} aria-current={x === p ? "page" : undefined}>{quand(x)}<span>{x.vehicule}</span></Link>)}
            </nav>
          )}
          <ol className="parcours" aria-label="Étapes avant le départ">
            <Pas fait label="Humeur" href={humeur?.niveau === "bien" ? `${lienDepart(p)}&humeur=1` : undefined}><Visage size={24} aria-hidden /></Pas>
            <Pas fait={etape !== 2} actif={etape === 2} label="Contrôles"><ClipboardCheck size={24} aria-hidden /></Pas>
            <Pas fait={etape === 0} actif={etape === 3} label="Route"><CloudSun size={24} aria-hidden /></Pas>
          </ol>
        </>
      )}

      <Situation p={p} suiviPar={suiviPar} />
      {aAppeler && etape !== 1 && <p className="alert depart-humeur v-mal" role="status">Appelez votre responsable avant de prendre la route.</p>}

      {etape === 0 && !bloque && !aAppeler && <span className="depart-bravo" aria-hidden><Smile size={96} strokeWidth={1.75} /></span>}
      <h1 id="t-depart" className={etape === 1 ? "humeur-titre" : undefined}>{titre}</h1>
      {etape !== 1 && (
        <p className="depart-tete">
          <b>{quand(p)} · {vehicules(p)}</b>
          <span className="muted">{+p.date === +jourPlanning() ? "" : `${jourLong(p.date)}. `}{p.missions.join(" / ")}</span>
        </p>
      )}

      {etape === 1 && <HumeurForm cle={p.cle} lecteurs={lecteurs} titreId="t-depart" choisi={humeur?.niveau as Niveau | undefined} />}

      {etape === 2 && (
        <>
          <p className="depart-compte" role="status">
            {un("ok") === "controle" && !bloque && (faits > 0 ? <b>C’est noté. </b> : <b>Contrôle enregistré, mais pour un autre véhicule que celui de ce départ. </b>)}
            {faits === 0 ? `${restants.length} à faire` : `${faits} sur ${p.controles.length} ${faits > 1 ? "faits" : "fait"}`}
          </p>
          <ListeControles p={p} />
          <p className="muted">Pas ce véhicule ? Prévenez la logistique.</p>
        </>
      )}

      {etape === 3 && <Trajet p={p} de={un("de")} vers={un("vers")} />}
      {etape === 0 && (
        <>
          {p.trajetResume && <p className="muted">{p.trajetResume}</p>}
          {autres}
        </>
      )}
    </div>
  );
}

/** Une étape du parcours : icône et nom, cochée quand elle est faite. */
function Pas({ fait = false, actif = false, label, href, children }: { fait?: boolean; actif?: boolean; label: string; href?: string; children: React.ReactNode }) {
  const contenu = <><span className="pas-rond">{children}</span>{label}{fait && <span className="visually-hidden"> : fait</span>}</>;
  return (
    <li className={fait ? "fait" : actif ? "actif" : undefined} aria-current={actif ? "step" : undefined}>
      {href ? <Link href={href} aria-label="Changer mon humeur">{contenu}</Link> : <div>{contenu}</div>}
    </li>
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
      <details className="depart-trajet" key={`choix-${cle}`} open={!d.vers}>
        <summary>Changer le trajet</summary>
        <Form action="/depart" className="trajet-form" key={`form-${cle}`} scroll={false}>
          <input type="hidden" name="d" value={p.cle} />
          <div className="fields">
            <div className="field"><label htmlFor="de">Départ</label><select id="de" name="de" required defaultValue={d.de}><option value="">Choisir…</option><OptionsLieux sites={sites} /></select></div>
            <div className="field"><label htmlFor="vers">Destination</label><select id="vers" name="vers" required defaultValue={d.vers}><option value="">Choisir…</option><OptionsLieux sites={sites} /></select></div>
          </div>
          <button className="btn btn-ghost" type="submit"><CloudSun size={18} aria-hidden /> Vérifier ce trajet</button>
        </Form>
      </details>
      {d.de && d.vers && (
        <Suspense key={cle} fallback={<p className="trajet-attente" role="status">Recherche de l’itinéraire et de la météo…</p>}>
          <ResultatTrajet ctx={ctx} d={d} ok={false} confirmer={confirmerDepart} bouton="J’ai tout vérifié" champs={{ d: p.cle }} />
        </Suspense>
      )}
    </>
  );
}
