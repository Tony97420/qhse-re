import "server-only";
import { prisma } from "./db";
import { EN_COURS } from "./diffusions";
import { adresseFictive, adresseSite, de, echapper, emailConfigure, ouvrirBoite } from "./email";
import { frDate } from "./format";

/**
 * Prévient par e-mail les destinataires pas encore prévenus et qui n’ont pas confirmé.
 * L’e-mail contient un lien, jamais le fichier : la lecture reste tracée dans l’application.
 * Renvoie le nombre d’e-mails partis.
 */
export async function prevenirParEmail(orgId: string, diffusionId: string): Promise<number> {
  if (!emailConfigure()) return 0;
  const d = await prisma.diffusion.findFirst({
    where: { id: diffusionId, organizationId: orgId, statut: EN_COURS },
    include: { destinataires: { where: { emailLe: null, confirmeLe: null } } },
  });
  if (!d || d.destinataires.length === 0) return 0;
  // Seulement les personnes toujours membres de l’entreprise.
  const membres = await prisma.member.findMany({
    where: { organizationId: orgId, userId: { in: d.destinataires.map((x) => x.userId) } },
    select: { userId: true, user: { select: { email: true } }, organization: { select: { name: true } } },
  });
  const membre = new Map(membres.map((m) => [m.userId, m]));
  const lien = `${adresseSite()}/diffusions/${d.id}`;
  const limite = d.dateLimite ? `À lire avant le ${frDate(d.dateLimite)}.` : "";
  const boite = ouvrirBoite();
  let partis = 0;

  async function prevenir(x: { id: string; userId: string; nom: string }) {
    const m = membre.get(x.userId);
    if (!m) return;
    if (adresseFictive(m.user.email)) {
      await prisma.diffusionDestinataire.update({ where: { id: x.id }, data: { emailErreur: "Adresse de démonstration" } });
      return;
    }
    // Réservé avant l’envoi : deux envois lancés en même temps n’écrivent pas deux fois à la même personne.
    const { count } = await prisma.diffusionDestinataire.updateMany({ where: { id: x.id, emailLe: null }, data: { emailLe: new Date(), emailErreur: null } });
    if (!count) return;
    const intro = `${d!.auteurNom} (${m.organization.name}) vous a envoyé un document à lire :`;
    const consigne = "Ouvrez-le dans l’application, puis confirmez votre lecture.";
    try {
      await boite.sendMail({
        from: de,
        to: { name: x.nom, address: m.user.email },
        subject: `Document à lire : ${d!.titre}`,
        text: [`Bonjour ${x.nom},`, intro, `${d!.titre}\n${d!.categorie}`, limite, consigne, lien, "Message automatique de QHSE.RE, merci de ne pas y répondre."].filter(Boolean).join("\n\n"),
        html: `<div style="font:16px/1.5 Arial,sans-serif;color:#14181d;max-width:520px">
<p>Bonjour ${echapper(x.nom)},</p><p>${echapper(intro)}</p>
<p style="border-left:4px solid #f5c518;padding-left:12px"><b>${echapper(d!.titre)}</b><br>${echapper(d!.categorie)}${limite ? `<br>${limite}` : ""}</p>
<p>${consigne}</p>
<p><a href="${echapper(lien)}" style="display:inline-block;background:#f5c518;color:#14181d;font-weight:bold;text-decoration:none;padding:12px 20px;border-radius:8px">Lire le document</a></p>
<p style="color:#59636e;font-size:13px">Message automatique de QHSE.RE, merci de ne pas y répondre.</p></div>`,
      });
      partis++;
    } catch (e) {
      const code = (e as { code?: string; responseCode?: number }).responseCode ?? 0;
      console.error("E-mail non envoyé", diffusionId, x.id, (e as { code?: string }).code, code);
      await prisma.diffusionDestinataire.update({ where: { id: x.id }, data: { emailLe: null, emailErreur: code >= 550 && code < 560 ? "Adresse refusée" : "Échec de l’envoi" } });
    }
  }

  try {
    await Promise.all(d.destinataires.map(prevenir));
  } finally {
    boite.close();
  }
  return partis;
}
