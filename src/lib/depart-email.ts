import "server-only";
import type { Ctx } from "./context";
import { jourPlanning } from "./planning";
import { prisesDePoste, responsablesDepart } from "./depart";
import { adresseFictive, adresseSite, de, echapper, emailConfigure, ouvrirBoite } from "./email";

/** E-mail aux responsables désignés. Le détail reste dans l’application : le message ne dit rien de l’humeur. */
async function prevenir(orgId: string, objet: string, phrase: string) {
  if (!emailConfigure()) return;
  const { liste } = await responsablesDepart(orgId);
  const lien = `${adresseSite()}/departs`;
  const boite = ouvrirBoite();
  try {
    await Promise.all(
      liste.filter((r) => !adresseFictive(r.email)).map((r) =>
        boite
          .sendMail({
            from: de,
            to: { name: r.nom, address: r.email },
            subject: objet,
            priority: "high",
            text: [`Bonjour ${r.nom},`, phrase, lien, "Message automatique de QHSE.RE, merci de ne pas y répondre."].join("\n\n"),
            html: `<div style="font:16px/1.5 Arial,sans-serif;color:#14181d;max-width:520px">
<p>Bonjour ${echapper(r.nom)},</p><p>${echapper(phrase)}</p>
<p><a href="${echapper(lien)}" style="display:inline-block;background:#f5c518;color:#14181d;font-weight:bold;text-decoration:none;padding:12px 20px;border-radius:8px">Voir les départs</a></p>
<p style="color:#59636e;font-size:13px">Message automatique de QHSE.RE, merci de ne pas y répondre.</p></div>`,
          })
          .catch((e: { code?: string }) => console.error("Alerte de départ non envoyée", r.userId, e.code)),
      ),
    );
  } finally {
    boite.close();
  }
}

export async function prevenirHumeur(ctx: Ctx) {
  await prevenir(ctx.orgId, "Un chauffeur a besoin de vous avant son départ", `${ctx.userName} vous a laissé un message avant de prendre la route. Lisez-le dans l’application dès maintenant.`);
}

/** Après un contrôle avec un point non conforme, si ce contrôle précède un départ prévu. */
export async function prevenirDefaut(ctx: Ctx, releveId: string) {
  if (!emailConfigure()) return;
  const p = (await prisesDePoste(ctx.orgId, [jourPlanning(), jourPlanning(1)], ctx.userId)).find((x) => x.defauts.some((d) => d.releveId === releveId));
  if (!p) return;
  await prevenir(ctx.orgId, `Défaut avant départ : ${p.vehicule}`, `${ctx.userName} a signalé un point non conforme sur ${[p.vehicule, p.remorque].filter(Boolean).join(" + ")}${p.heure ? `, départ prévu à ${p.heure}` : ""}. Une décision est attendue avant le départ.`);
}
