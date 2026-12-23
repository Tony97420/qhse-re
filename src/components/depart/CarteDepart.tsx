import Link from "next/link";
import { ChevronRight, Route } from "lucide-react";
import { Badge } from "@/components/Cell";
import { ETATS, type PriseDePoste } from "@/lib/depart";

export const vehicules = (p: { vehicule: string; remorque: string }) => [p.vehicule, p.remorque].filter(Boolean).join(" + ");
export const quand = (p: Pick<PriseDePoste, "heure" | "creneau">) => p.heure ?? p.creneau ?? "Journée";
export const lienDepart = (p: Pick<PriseDePoste, "cle">) => `/depart?${new URLSearchParams({ d: p.cle })}`;

/** Accueil du chauffeur : ses départs du jour, et ce qui reste à faire avant chacun. */
export function CarteDepart({ departs }: { departs: PriseDePoste[] }) {
  if (departs.length === 0) return null;
  return (
    <section className="alire carte-depart" aria-labelledby="t-avant">
      <h2 id="t-avant"><Route size={20} aria-hidden /> Avant le départ</h2>
      <ul>
        {departs.map((p) => {
          const reste = Number(!p.humeurFaite) + p.controles.filter((c) => !c.fait).length + Number(!p.trajetLe);
          return (
            <li key={`${p.cle}-${+p.date}`}>
              <Link href={lienDepart(p)}>
                <span>
                  <b>{quand(p)} · {vehicules(p)}</b>
                  <span className="muted">{reste === 0 ? "Toutes les étapes sont faites" : `${reste} étape${reste > 1 ? "s" : ""} à faire`}</span>
                  {["defaut", "refuse", "autorise"].includes(p.etat) && <Badge value={ETATS[p.etat]} />}
                </span>
                <ChevronRight size={20} aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
