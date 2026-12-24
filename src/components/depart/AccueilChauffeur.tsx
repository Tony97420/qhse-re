import Link from "next/link";
import { BookOpenCheck, ChevronRight } from "lucide-react";
import { AutoRefresh } from "@/components/AutoRefresh";
import { attenteChauffeur } from "@/lib/attente";
import type { Ctx } from "@/lib/context";
import { prisma } from "@/lib/db";
import { responsablesDepart, type Niveau, type PriseDePoste } from "@/lib/depart";
import { lienDepart, quand, vehicules } from "./CarteDepart";
import { ListeControles, Situation } from "./Etapes";
import { HumeurForm } from "./HumeurForm";

/** Accueil d’un chauffeur qui part aujourd’hui : son humeur, puis ce qu’il lui reste à faire. Rien d’autre. */
export async function AccueilChauffeur({ ctx, departs, aLire }: { ctx: Ctx; departs: PriseDePoste[]; aLire: number }) {
  const p = departs.find((x) => !x.finiLe) ?? departs.at(-1)!;
  const [humeur, { liste }] = await Promise.all([
    prisma.humeur.findUnique({ where: { organizationId_userId_date: { organizationId: ctx.orgId, userId: ctx.userId, date: p.date } } }),
    responsablesDepart(ctx.orgId),
  ]);
  const { attente, suiviPar } = await attenteChauffeur(ctx.orgId, p, humeur);
  const prenom = ctx.userName.split(" ")[0];
  const aAppeler = humeur?.niveau === "mal" && !humeur.vuLe;
  const bloque = p.etat === "refuse" || p.etat === "defaut";
  const reste = p.controles.some((c) => !c.fait);
  const autres = departs.filter((x) => x !== p && !x.finiLe);

  return (
    <div className="depart">
      {attente && <AutoRefresh seconds={20} />}
      <h1 id="t-humeur" className="humeur-titre">{prenom}, comment ça va aujourd’hui ?</h1>
      <HumeurForm key={humeur?.niveau ?? ""} cle={p.cle} lecteurs={liste.map((r) => r.nom).join(", ") || "les administrateurs"} titreId="t-humeur" choisi={humeur?.niveau as Niveau | undefined} />

      {humeur && (
        <section className="accueil-suite" aria-labelledby="t-suite">
          <Situation p={p} suiviPar={suiviPar} />
          {aAppeler && <p className="alert depart-humeur v-mal" role="status">Appelez votre responsable avant de prendre la route.</p>}
          <h2 id="t-suite">{reste ? "Vos contrôles" : !p.trajetLe ? "Dernière étape" : bloque || aAppeler ? "Tout est fait" : `Bonne route, ${prenom} !`}</h2>
          <p className="muted">{quand(p)} · {vehicules(p)}</p>
          {reste ? <ListeControles p={p} /> : !p.trajetLe && (
            <ul className="depart-controles"><li><Link className="suivant" href={lienDepart(p)}><span>Route et météo</span><ChevronRight size={24} aria-hidden /></Link></li></ul>
          )}
        </section>
      )}

      {humeur && (autres.length > 0 || aLire > 0) && (
        <ul className="accueil-liens">
          {autres.map((x) => <li key={`${x.cle}-${+x.date}`}><Link href={lienDepart(x)}>Départ suivant : {quand(x)} · {x.vehicule}</Link></li>)}
          {aLire > 0 && <li><Link href="/diffusions"><BookOpenCheck size={18} aria-hidden /> {aLire > 1 ? `${aLire} documents à lire` : "Un document à lire"}</Link></li>}
        </ul>
      )}
    </div>
  );
}
