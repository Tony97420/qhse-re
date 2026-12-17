import type { Metadata } from "next";
import { getCtx } from "@/lib/context";
import { dashboardData } from "@/lib/dashboard";
import { SignalementFeed } from "@/components/SignalementFeed";
import { AutoRefresh } from "@/components/AutoRefresh";

export const metadata: Metadata = { title: "Écran d’affichage" };

export default async function Screen() {
  const ctx = await getCtx();
  const d = await dashboardData(ctx);
  return (
    <>
      <div className="pagehead">
        <div>
          <h1>Écran d’affichage</h1>
          <p>À diffuser sur un écran d’atelier ou de salle de pause. La page se met à jour toutes les 5 minutes.</p>
        </div>
      </div>
      <AutoRefresh seconds={300} />
      <div className="screen">
        <div className="big">
          <div className="lead"><b>{d.daysWithoutAccident ?? "–"}</b>jours sans accident</div>
          <div><b>{d.signalementsThisMonth}</b>situations dangereuses signalées ce mois-ci</div>
          <div><b>{d.doneActions}</b>actions de prévention réalisées</div>
        </div>
        <section>
          <h2>Derniers signalements</h2>
          <SignalementFeed items={d.recentSignalements} />
        </section>
        <p className="muted">Vous voyez un danger ? Signalez-le depuis votre téléphone, dans QHSE.RE.</p>
      </div>
    </>
  );
}
