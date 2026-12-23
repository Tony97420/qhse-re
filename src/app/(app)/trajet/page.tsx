import type { Metadata } from "next";
import Form from "next/form";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ExternalLink } from "lucide-react";
import { OptionsLieux } from "@/components/trajet/OptionsLieux";
import { ResultatTrajet, VIGILANCE } from "@/components/trajet/ResultatTrajet";
import { getCtx } from "@/lib/context";
import { can } from "@/lib/permissions";
import { heureLocale, sitesTrajet, type Demande } from "@/lib/trajet";
import { confirmerTrajet } from "./actions";

export const metadata: Metadata = { title: "Itinéraire et météo" };

export default async function TrajetPage({ searchParams }: PageProps<"/trajet">) {
  const ctx = await getCtx();
  if (!can(ctx.role, "create", "releves")) notFound();
  const sp = await searchParams;
  const un = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const sites = await sitesTrajet(ctx);
  const depot = sites.find((s) => s.type === "Dépôt") ?? sites[0];
  const d: Demande = {
    de: un("de") || (depot ? `site:${depot.id}` : ""),
    vers: un("vers"),
    jour: un("jour") === "demain" ? "demain" : "aujourdhui",
    heure: un("heure") || heureLocale(new Date()),
  };

  const cle = new URLSearchParams(d).toString();

  const lieux = <OptionsLieux sites={sites} />;

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>Itinéraire et météo</h1>
          <p>Vérifiez la route et le temps prévu avant de partir.</p>
        </div>
      </div>
      <Form action="/trajet" className="form trajet-form" key={`form-${cle}`}>
        <div className="fields">
          <div className="field">
            <label htmlFor="de">Départ</label>
            <select id="de" name="de" required defaultValue={d.de}><option value="">Choisir…</option>{lieux}</select>
          </div>
          <div className="field">
            <label htmlFor="vers">Destination</label>
            <select id="vers" name="vers" required defaultValue={d.vers}><option value="">Choisir…</option>{lieux}</select>
          </div>
          <div className="trajet-quand">
            <div className="field">
              <label htmlFor="jour">Jour</label>
              <select id="jour" name="jour" defaultValue={d.jour}><option value="aujourdhui">Aujourd’hui</option><option value="demain">Demain</option></select>
            </div>
            <div className="field">
              <label htmlFor="heure">Heure de départ</label>
              <input id="heure" name="heure" type="time" required defaultValue={d.heure} />
            </div>
          </div>
        </div>
        <button className="btn btn-primary btn-lg" type="submit">Vérifier le trajet</button>
      </Form>

      {d.de && d.vers && (
        <Suspense key={`resultat-${cle}`} fallback={<p className="trajet-attente" role="status">Recherche de l’itinéraire et de la météo…</p>}>
          <ResultatTrajet ctx={ctx} d={d} ok={un("ok") === "1"} confirmer={confirmerTrajet} bouton="J’ai vérifié mon trajet" />
        </Suspense>
      )}

      <section className="trajet-liens" aria-labelledby="t-officiel">
        <h2 id="t-officiel">À consulter aussi</h2>
        <ul>
          <li><a href={VIGILANCE} target="_blank" rel="noreferrer">Vigilance Météo-France <ExternalLink size={16} aria-hidden /></a><span>Alertes officielles : cyclone, fortes pluies, vent, houle</span></li>
          <li><a href="https://www.infotrafic.re" target="_blank" rel="noreferrer">Infotrafic Réunion <ExternalLink size={16} aria-hidden /></a><span>Route du littoral, routes fermées, travaux, webcams</span></li>
        </ul>
      </section>
    </>
  );
}
