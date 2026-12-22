import "server-only";
import nodemailer from "nodemailer";

const hote = process.env.SMTP_HOST ?? "";
const local = hote === "localhost";
const expediteur = process.env.EMAIL_FROM || process.env.SMTP_USER || "";

/** Sans boîte d’envoi réglée (SMTP_HOST…), l’application n’envoie aucun e-mail. */
export function emailConfigure() {
  return !!hote && !!expediteur;
}

/** Les comptes de démonstration ont des adresses fictives : on ne leur écrit pas (sauf serveur de test local). */
export function adresseFictive(adresse: string) {
  return !local && /@demo\./i.test(adresse);
}

/** Adresse publique de l’application, pour les liens. */
export function adresseSite() {
  const vercel = process.env.VERCEL_ENV === "production" ? process.env.VERCEL_PROJECT_PRODUCTION_URL : process.env.VERCEL_BRANCH_URL || process.env.VERCEL_URL;
  return (process.env.BETTER_AUTH_URL || (vercel ? `https://${vercel}` : "http://localhost:3000")).replace(/\/$/, "");
}

export function ouvrirBoite() {
  const port = Number(process.env.SMTP_PORT) || 465;
  return nodemailer.createTransport({
    host: hote,
    port,
    secure: port === 465,
    requireTLS: !local,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD ?? "" } : undefined,
    pool: true,
    maxConnections: 2,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
}

export const de = { name: "QHSE.RE", address: expediteur };

export function echapper(t: string) {
  return t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
