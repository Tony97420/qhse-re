import "server-only";
import * as webpush from "web-push";
import { prisma } from "./db";
import { adresseSite } from "./email";

/** Clés du serveur : créées une fois, gardées en base pour que les appareils déjà inscrits restent valables. */
export async function clesPush() {
  const deja = await prisma.cleServeur.findUnique({ where: { id: "push" } });
  if (deja) return deja;
  const k = webpush.generateVAPIDKeys();
  await prisma.cleServeur.createMany({ data: { id: "push", publique: k.publicKey, privee: k.privateKey }, skipDuplicates: true });
  return prisma.cleServeur.findUniqueOrThrow({ where: { id: "push" } });
}

const SERVICES = [/^fcm\.googleapis\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)notify\.windows\.com$/, /(^|\.)push\.services\.mozilla\.com$/];

/** L’adresse vient de l’appareil : seuls les services de notification des navigateurs sont acceptés. */
export function adressePushValide(endpoint: string) {
  try {
    const u = new URL(endpoint);
    if (process.env.PUSH_TEST_LOCAL === "1" && u.origin === "http://localhost:3999") return true;
    return u.protocol === "https:" && !u.port && SERVICES.some((s) => s.test(u.hostname));
  } catch {
    return false;
  }
}

export type MessagePush = { titre: string; texte: string; lien: string; tag: string };

/** Envoie à tous les appareils de la personne. Renvoie le nombre d’appareils atteints. */
export async function envoyerPush(orgId: string, userId: string, m: MessagePush) {
  const [appareils, cles] = await Promise.all([prisma.abonnementPush.findMany({ where: { organizationId: orgId, userId } }), clesPush()]);
  const site = adresseSite();
  const envois = await Promise.all(
    appareils.map(async (a) => {
      try {
        if (!adressePushValide(a.endpoint)) return false;
        const r = webpush.generateRequestDetails({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }, JSON.stringify(m), {
          vapidDetails: { subject: site.startsWith("https:") ? site : "https://qhse.re", publicKey: cles.publique, privateKey: cles.privee },
          TTL: 1800, // une alerte de départ n’a plus de sens une demi-heure plus tard
          urgency: "high",
        });
        const rep = await fetch(r.endpoint, { method: "POST", headers: r.headers as Record<string, string>, body: new Uint8Array(r.body as Buffer), redirect: "error", signal: AbortSignal.timeout(10_000) });
        // L’appareil a retiré l’autorisation ou désinstallé l’application.
        if (rep.status === 404 || rep.status === 410) await prisma.abonnementPush.deleteMany({ where: { id: a.id } });
        else if (!rep.ok) console.error("Notification refusée", new URL(a.endpoint).hostname, rep.status);
        return rep.ok;
      } catch (e) {
        console.error("Notification non envoyée", (e as Error).name);
        return false;
      }
    }),
  );
  return envois.filter(Boolean).length;
}
