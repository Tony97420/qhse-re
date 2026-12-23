import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { ETATS, type alertesDepart } from "@/lib/depart";
import { quand, vehicules } from "./CarteDepart";

/** Tableau de bord des responsables : ce qui attend une réponse avant les départs. */
export function AlertesDepart({ alertes }: { alertes: Awaited<ReturnType<typeof alertesDepart>> }) {
  if (alertes.total === 0) return null;
  const lignes = [
    ...alertes.humeurs.map((h) => ({ id: h.id, titre: h.nom, detail: h.niveau === "mal" ? "ne va pas bien, message à lire" : "moyen, message à lire", info: "Humeur" })),
    ...alertes.departs.map((p) => ({ id: `${p.userId}-${p.cle}`, titre: p.nom, detail: vehicules(p), info: `${ETATS[p.etat]}, ${quand(p)}` })),
  ];
  return (
    <section className="stopalert" role="alert" aria-labelledby="t-departs">
      <h2 id="t-departs"><TriangleAlert size={20} aria-hidden /> {alertes.total > 1 ? `${alertes.total} alertes avant départ` : "Une alerte avant départ"}</h2>
      <ul>
        {lignes.slice(0, 5).map((l) => <li key={l.id}><Link href="/departs"><b>{l.titre}</b> · {l.detail}</Link><span>{l.info}</span></li>)}
      </ul>
      {lignes.length > 5 && <p><Link href="/departs">Voir les {lignes.length} alertes</Link></p>}
    </section>
  );
}
