"use server";

import { redirect } from "next/navigation";
import { getCtx } from "@/lib/context";
import { can } from "@/lib/permissions";
import { log } from "@/lib/records";
import { heureLocale, jourLocal, preparerTrajet } from "@/lib/trajet";

/** Le chauffeur confirme avoir vérifié son trajet : une ligne au journal d’activité. */
export async function confirmerTrajet(fd: FormData) {
  const ctx = await getCtx();
  if (!can(ctx.role, "create", "releves")) redirect("/");
  const v = (k: string) => String(fd.get(k) ?? "").slice(0, 80);
  const demande = { de: v("de"), vers: v("vers"), jour: v("jour"), heure: v("heure") };
  const t = await preparerTrajet(ctx, demande);
  const params = new URLSearchParams(demande);
  if (!("erreur" in t)) {
    const meteo = [...t.alertes.map((a) => a.titre), ...(t.vigilance ? [] : ["vigilance officielle non vérifiée"]), ...(t.meteoComplete ? [] : ["météo incomplète"])].join(" ; ") || "aucune alerte météo";
    await log(ctx, "trajet", ctx.userId, "vérification", `${t.de.nom} → ${t.vers.nom}, départ ${jourLocal(t.depart)} à ${heureLocale(t.depart)} · ${meteo}`);
    params.set("ok", "1");
  }
  redirect(`/trajet?${params}`);
}
