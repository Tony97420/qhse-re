import { CalendarDays } from "lucide-react";
import { frVoyages, isoDate } from "@/lib/format";
import { jourLong, jourPlanning, type Tournee } from "@/lib/planning";

/** Tournées de la personne connectée, regroupées par jour. */
export function MesTournees({ tournees, titre }: { tournees: Tournee[]; titre?: string }) {
  if (tournees.length === 0) return null;
  const auj = isoDate(jourPlanning());
  const demain = isoDate(jourPlanning(1));
  const jours = [...new Set(tournees.map((t) => isoDate(t.date)))];
  return (
    <section className="tournees" aria-label={titre ?? "Mes tournées"}>
      {titre && <h2><CalendarDays size={20} /> {titre}</h2>}
      {jours.map((j) => {
        const liste = tournees.filter((t) => isoDate(t.date) === j);
        return (
          <div key={j} className="tournees-jour">
            <h3>{j === auj ? "Aujourd’hui, " : j === demain ? "Demain, " : ""}{jourLong(liste[0].date)}</h3>
            <ul>
              {liste.map((t) => (
                <li key={t.id}>
                  <p className="tournee-tete">
                    {t.horaire && <b>{t.horaire}</b>}
                    {t.creneau && <b>{t.creneau}</b>}
                    <span>{t.activite}</span>
                    {t.voyages && <span className="muted">{frVoyages(t.voyages)}</span>}
                  </p>
                  {t.mission && <p className="tournee-mission">{t.mission}</p>}
                  <dl>
                    {t.vehicule && <div><dt>Véhicule</dt><dd>{t.vehicule}</dd></div>}
                    {t.remorque && <div><dt>Remorque</dt><dd>{t.remorque}</dd></div>}
                    {t.client && <div><dt>Client</dt><dd>{t.client}</dd></div>}
                    {t.equipe.length > 0 && <div><dt>Même véhicule</dt><dd>{t.equipe.join(", ")}</dd></div>}
                  </dl>
                  {t.consigne && <p className="tournee-mission muted">{t.consigne}</p>}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}
