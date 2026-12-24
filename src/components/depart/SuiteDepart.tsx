import Link from "next/link";
import { ChevronRight, CloudSun } from "lucide-react";
import type { Ctx } from "@/lib/context";
import { mesDeparts } from "@/lib/depart";
import { can } from "@/lib/permissions";
import { lienDepart, quand, vehicules } from "./CarteDepart";

/** Après un contrôle fait depuis le menu : la suite du départ prévu, ou la route et la météo s’il n’y en a pas. */
export async function SuiteDepart({ ctx, releve }: { ctx: Ctx; releve: { id: string; tracteurId: string | null; citerneId: string | null } }) {
  if (!can(ctx.role, "create", "releves")) return null;
  const departs = await mesDeparts(ctx);
  const compte = departs.find((p) => p.controles.some((c) => c.fait?.id === releve.id));
  const p = compte ?? departs.find((x) => !x.finiLe);
  if (!p || p.finiLe)
    return <p className="suite-depart noprint"><Link className="btn btn-primary btn-lg" href="/trajet"><CloudSun size={18} aria-hidden /> Voir la route et la météo</Link></p>;
  const autreVehicule = !compte && ((!!p.tracteurId && p.tracteurId !== releve.tracteurId) || (!!p.citerneId && !!releve.citerneId && p.citerneId !== releve.citerneId));
  const reste = p.controles.filter((c) => !c.fait).length;
  return (
    <div className="suite-depart noprint">
      {autreVehicule && <p className="alert info">Ce contrôle ne compte pas pour votre départ de {quand(p)}, prévu avec {vehicules(p)}.</p>}
      <Link className="btn btn-primary btn-lg" href={lienDepart(p)}>
        {!p.humeurFaite ? "Continuer avant le départ" : reste ? `Continuer : ${reste} contrôle${reste > 1 ? "s" : ""} à faire` : "Continuer : route et météo"} <ChevronRight size={18} aria-hidden />
      </Link>
    </div>
  );
}
