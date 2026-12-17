import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { organization, twoFactor } from "better-auth/plugins";
import { prisma } from "./db";

export const auth = betterAuth({
  appName: "QHSE.RE",
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  emailAndPassword: { enabled: true, minPasswordLength: 10 },
  plugins: [
    organization({ creatorRole: "admin" }),
    twoFactor({ issuer: "QHSE.RE" }),
    nextCookies(),
  ],
});
