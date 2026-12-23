import type { Metadata } from "next";
import Form from "next/form";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Cloud, CloudFog, CloudLightning, CloudRain, CloudSun, ExternalLink, Navigation, Sun, TriangleAlert } from "lucide-react";
import { COMMUNES } from "@/lib/communes";
import { getCtx, type Ctx } from "@/lib/context";
import { can } from "@/lib/permissions";
import { heureLocale, jourLocal, preparerTrajet, sitesTrajet, type Ciel, type Demande } from "@/lib/trajet";
import { confirmerTrajet } from "./actions";

export const metadata: Metadata = { title: "Itinéraire et météo" };

const VIGILANCE = "https://vigilance.meteofrance.fr/fr/la-reunion";
const ICONES: Record<Ciel, typeof Sun> = { orage: CloudLightning, pluie: CloudRain, brume: CloudFog, soleil: Sun, eclaircies: CloudSun, nuages: Cloud };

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

  const lieux = (
    <>
      {sites.length > 0 && <optgroup label="Sites">{sites.map((s) => <option key={s.id} value={`site:${s.id}`}>{s.nom}</option>)}</optgroup>}
      <optgroup label="Communes">{COMMUNES.map((c) => <option key={c.nom} value={`commune:${c.nom}`}>{c.nom}</option>)}</optgroup>
    </>
  );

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
          <Resultat ctx={ctx} d={d} ok={un("ok") === "1"} />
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

const nombre = (n: number, dec = 0) => n.toLocaleString("fr-FR", { maximumFractionDigits: dec });
function duree(min: number) {
  const m = Math.max(1, Math.round(min));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
}

async function Resultat({ ctx, d, ok }: { ctx: Ctx; d: Demande; ok: boolean }) {
  const t = await preparerTrajet(ctx, d);
  if ("erreur" in t) return <p className="alert error" role="alert">{t.erreur}</p>;
  const it = t.itineraire;
  const dest = `${t.vers.lat.toFixed(5)},${t.vers.lon.toFixed(5)}`;
  const approx = [t.de, t.vers].filter((l) => l.approximatif).map((l) => l.nom);
  const aucune = t.etapes.every((e) => !e.meteo);

  return (
    <div className="trajet">
      {ok && <p className="alert success" role="status">Vérification enregistrée. Bonne route.</p>}
      {t.passee && <p className="alert info">Cette heure est déjà passée : la météo est donnée pour un départ maintenant.</p>}

      <section aria-labelledby="t-meteo">
        <h2 id="t-meteo">Météo sur le trajet, {jourLocal(t.depart)}</h2>
        {!t.vigilance && (
          <p className="alert trajet-inconnue" role="alert">
            La vigilance officielle n’a pas pu être vérifiée. Regardez <a href={VIGILANCE} target="_blank" rel="noreferrer">la carte Météo-France</a> avant de partir : la prévision ci-dessous peut manquer un orage ou une forte pluie locale.
          </p>
        )}
        {t.alertes.length > 0 && (
          <ul className="trajet-alertes">
            {t.alertes.map((a) => (
              <li key={a.titre} className={`t-${a.ton}`}><TriangleAlert size={20} aria-hidden /><span><b>{a.titre}</b>{a.conseil}</span></li>
            ))}
          </ul>
        )}
        {aucune ? (
          <p className="alert error" role="alert">La météo n’a pas pu être chargée. Consultez Météo-France avant de partir.</p>
        ) : (
          <>
            {!t.meteoComplete && <p className="alert error" role="alert">La météo manque sur une partie du trajet. Consultez Météo-France avant de partir.</p>}
            {t.vigilance && t.meteoComplete && t.alertes.length === 0 && <p>Pas de vigilance Météo-France pluie, orage ou vent sur ce trajet, et la prévision ne montre ni orage, ni pluie marquée, ni vent soutenu.</p>}
            <ol className="trajet-etapes">
              {t.etapes.map((e, i) => {
                const Icone = e.meteo ? ICONES[e.meteo.ciel] : null;
                return (
                  <li key={i}>
                    <time dateTime={e.a.toISOString()}>{heureLocale(e.a)}</time>
                    {Icone ? <Icone size={26} strokeWidth={1.75} aria-hidden /> : <span />}
                    <span className="lieu"><b>{e.lieu}</b>{e.meteo ? e.meteo.texte : "Météo indisponible"}</span>
                    {e.meteo && (
                      <span className="mesures">
                        {e.meteo.temperature !== null && <b>{nombre(e.meteo.temperature)} °C</b>}
                        <span>Pluie {nombre(e.meteo.pluieMm, 1)} mm{e.meteo.surHeures === 6 ? " sur 6 h" : ""}</span>
                        <span>Vent {e.meteo.ventKmh} km/h</span>
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
            <p className="trajet-source">
              {t.vigilance && `Vigilance Météo-France émise ${jourLocal(t.vigilance.emiseLe)} à ${heureLocale(t.vigilance.emiseLe)}. `}
              {t.majLe && `Prévision mise à jour ${jourLocal(t.majLe)} à ${heureLocale(t.majLe)}. `}
              Données <a href="https://www.met.no/en" target="_blank" rel="noreferrer">MET Norway</a> (<a href="https://creativecommons.org/licenses/by/4.0/deed.fr" target="_blank" rel="noreferrer">CC BY 4.0</a>).
            </p>
          </>
        )}
      </section>

      <section aria-labelledby="t-route">
        <h2 id="t-route">Itinéraire</h2>
        {it ? (
          <>
            <p className="trajet-route">
              <b>{nombre(it.distanceKm, it.distanceKm < 10 ? 1 : 0)} km, {duree(it.dureeMin)} en voiture</b>
              {it.routes.length > 0 && <span>Par {it.routes.join(", ")}</span>}
            </p>
            <p className="alert info">Durée calculée pour une voiture, sans le trafic. Hauteur, tonnage et interdictions aux matières dangereuses ne sont pas pris en compte : suivez l’itinéraire de votre exploitation.</p>
          </>
        ) : (
          <p className="alert error" role="alert">L’itinéraire n’a pas pu être calculé. La météo est donnée à l’heure du départ. Ouvrez votre GPS pour voir la route.</p>
        )}
        {approx.length > 0 && <p className="muted">Position approximative (centre de la commune) : {approx.join(", ")}.</p>}
        <div className="trajet-gps">
          <a className="btn btn-ghost" href={`https://www.google.com/maps/dir/?api=1&destination=${dest}&travelmode=driving`} target="_blank" rel="noreferrer"><Navigation size={18} aria-hidden /> Google Maps</a>
          <a className="btn btn-ghost" href={`https://waze.com/ul?ll=${dest}&navigate=yes`} target="_blank" rel="noreferrer"><Navigation size={18} aria-hidden /> Waze</a>
        </div>
      </section>

      {!ok && (
        <form action={confirmerTrajet} className="trajet-confirmer">
          {Object.entries(d).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
          <button className="btn btn-primary btn-lg" type="submit">J’ai vérifié mon trajet</button>
          <span className="muted">Enregistré à votre nom dans le journal d’activité.</span>
        </form>
      )}
    </div>
  );
}
