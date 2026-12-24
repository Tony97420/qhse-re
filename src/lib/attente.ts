import "server-only";
import { after } from "next/server";
import { avancerAlertes, cleAlerte } from "./alertes";
import { prisma } from "./db";
import type { PriseDePoste } from "./depart";

/** Le chauffeur attend-il un responsable ? Tant que oui, son écran fait avancer les relances, même sans tâche planifiée. */
export async function attenteChauffeur(orgId: string, p: PriseDePoste, humeur: { niveau: string; vuLe: Date | null } | null) {
  const attente = p.etat === "defaut" || (!!humeur && humeur.niveau !== "bien" && !humeur.vuLe);
  if (attente) after(() => avancerAlertes(orgId));
  const suivi = p.etat === "defaut" ? await prisma.alerteDepart.findUnique({ where: { organizationId_cle: { organizationId: orgId, cle: cleAlerte(p) } }, select: { prisPar: true } }) : null;
  return { attente, suiviPar: suivi?.prisPar ?? null };
}
