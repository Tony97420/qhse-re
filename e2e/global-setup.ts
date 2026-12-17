import { chromium, type FullConfig } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { PASSWORD, ROLES, statePath } from "./helpers";

export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0].use.baseURL!;
  mkdirSync("e2e/.auth", { recursive: true });
  const browser = await chromium.launch({ channel: "chrome" });
  for (const who of ROLES) {
    const ctx = await browser.newContext({ baseURL });
    const res = await ctx.request.post("/api/auth/sign-in/email", {
      data: { email: `${who}@demo.qhse.re`, password: PASSWORD },
      headers: { origin: baseURL },
    });
    if (!res.ok()) throw new Error(`Connexion ${who} impossible : ${res.status()} ${await res.text()}`);
    await ctx.storageState({ path: statePath(who) });
    await ctx.close();
    await new Promise((r) => setTimeout(r, 11_000));
  }
  await browser.close();
}
