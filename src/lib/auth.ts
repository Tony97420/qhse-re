import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { organization, twoFactor } from "better-auth/plugins";
import { prisma } from "./db";

// Sur Vercel, l’adresse est fournie par la plateforme ; ailleurs, par BETTER_AUTH_URL.
const vercel = [process.env.VERCEL_PROJECT_PRODUCTION_URL, process.env.VERCEL_BRANCH_URL, process.env.VERCEL_URL]
  .filter((h): h is string => !!h)
  .map((h) => `https://${h}`);

export const auth = betterAuth({
  appName: "QHSE.RE",
  baseURL: process.env.BETTER_AUTH_URL || vercel[0],
  trustedOrigins: vercel,
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  emailAndPassword: { enabled: true, minPasswordLength: 10 },
  plugins: [
    organization({ creatorRole: "admin" }),
    twoFactor({ issuer: "QHSE.RE" }),
    nextCookies(),
  ],
});
