import { Cloud, CloudFog, CloudLightning, CloudRain, CloudSun, Navigation, Sun, TriangleAlert } from "lucide-react";
import type { Ctx } from "@/lib/context";
import { heureLocale, jourLocal, preparerTrajet, type Ciel, type Demande } from "@/lib/trajet";

export const VIGILANCE = "https://vigilance.meteofrance.fr/fr/la-reunion";
const ICONES: Record<Ciel, typeof Sun> = { orage: CloudLightning, pluie: CloudRain, brume: CloudFog, soleil: Sun, eclaircies: CloudSun, nuages: Cloud };

const nombre = (n: number, dec = 0) => n.toLocaleString("fr-FR", { maximumFractionDigits: dec });
function duree(min: number) {
  const m = Math.max(1, Math.round(min));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
}

type Props = {
  ctx: Ctx;
  d: Demande;
  ok: boolean;
  /** Enregistre la vérification ; les champs cachés reprennent la demande affichée. */
  confirmer: (fd: FormData) => Promise<void>;
  bouton: string;
  champs?: Record<string, string>;
};

/** Météo, vigilance et itinéraire d’un trajet, avec le bouton de confirmation. */
export async function ResultatTrajet({ ctx, d, ok, confirmer, bouton, champs = {} }: Props) {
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
        <form action={confirmer} className="trajet-confirmer">
          {Object.entries({ ...d, ...champs }).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
          <button className="btn btn-primary btn-lg" type="submit">{bouton}</button>
          <span className="muted">Enregistré à votre nom dans le journal d’activité.</span>
        </form>
      )}
    </div>
  );
}
