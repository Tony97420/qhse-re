import "dotenv/config";
import { test, expect, type APIRequestContext } from "@playwright/test";
import { createECDH, randomBytes } from "node:crypto";
import { Client } from "pg";
import { login } from "./helpers";

// eslint-disable-next-line @typescript-eslint/no-require-imports -- dépendance de web-push, sans types
const ece = require("http_ece") as { decrypt: (b: Buffer, o: object) => Buffer };
const shot = (page: import("@playwright/test").Page, name: string) => page.screenshot({ path: `test-results/captures/${name}-${test.info().project.name}.png`, fullPage: true });

async function sql(texte: string, valeurs: unknown[] = []) {
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  try { return (await c.query(texte, valeurs)).rows; } finally { await c.end(); }
}

type Envoi = { vers: string; corps: string };
const envois = async (r: APIRequestContext, depuis: number) => ((await (await r.get("http://localhost:3999/envois")).json()) as Envoi[]).slice(depuis);
const passer = (r: APIRequestContext) => r.get("/api/alertes", { headers: { authorization: "Bearer cron-de-test" } });

test("sans réponse, l’alerte passe au responsable suivant, puis revient au premier", async ({ page, request }) => {
  const locale = new Date(Date.now() + 4 * 3600_000);
  test.skip(locale.getUTCHours() >= 21, "Trop près de minuit");
  const jour = locale.toISOString().slice(0, 10);
  const horaire = new Date(locale.getTime() + 2 * 3600_000).toISOString().slice(11, 16);
  const id = async (qui: string) => (await sql(`select id from "user" where email = $1`, [`${qui}@demo.qhse.re`]))[0].id as string;
  const [david, chloe, alice] = [await id("salarie"), await id("manager"), await id("admin")];
  const [{ org }] = await sql(`select "organizationId" org from member where "userId" = $1`, [david]);

  // Seul départ de la journée, dans deux heures. Chloé d’abord, avec un téléphone ; Alice ensuite.
  for (const t of ["Humeur", "Depart"]) await sql(`delete from "${t}" where "userId" = $1`, [david]);
  await sql(`delete from "AlerteDepart"`);
  await sql(`delete from "AbonnementPush"`);
  await sql(`update "PlanningLigne" set "userId" = null, section = 'MIS DE COTE' where "userId" = $1 and date = $2`, [david, jour]);
  await sql(`insert into "PlanningLigne" (id, "organizationId", date, section, activite, nom, "userId", horaire, vehicule, "updatedAt") values (gen_random_uuid()::text, $1, $2, 'TEST ALERTE', 'Carburants', 'SALARIE D', $3, $4, 'GA-102-AB', now())`, [org, jour, david, horaire]);
  const appareil = createECDH("prime256v1");
  appareil.generateKeys();
  const auth = randomBytes(16);
  for (const [qui, adresse] of [[chloe, "perime"], [chloe, "chloe"], [alice, "alice"]])
    await sql(`insert into "AbonnementPush" (id, "organizationId", "userId", endpoint, p256dh, auth) values (gen_random_uuid()::text, $1, $2, $3, $4, $5)`, [org, qui, `http://localhost:3999/push/${adresse}`, appareil.getPublicKey("base64url"), auth.toString("base64url")]);

  try {
    // Ordre d’appel réglé par l’administrateur.
    await login(page, "admin");
    await page.goto("/utilisateurs");
    await page.getByLabel("Ordre de Chloé Manager").fill("1");
    await page.getByLabel("Ordre de Alice Admin").fill("2");
    await page.getByRole("button", { name: "Enregistrer l’ordre" }).click();
    await expect(page.getByText("Ordre d’appel enregistré.")).toBeVisible();
    await page.reload();
    await expect(page.locator(".ordre-appel li").first()).toContainText("Chloé Manager");
    await shot(page, "alertes-ordre");

    const depuis = (await envois(request, 0)).length;
    await page.context().clearCookies();
    await login(page, "salarie");
    await page.goto("/depart");
    await page.getByRole("radio", { name: "Moyen" }).check();
    await page.getByLabel(/^Votre message/).fill("Mal dormi cette nuit");
    await page.getByRole("button", { name: "Envoyer et continuer" }).click();
    await expect.poll(async () => (await envois(request, depuis)).length).toBe(1);
    const [premier] = await envois(request, depuis);
    expect(premier.vers).toBe("/push/chloe");
    const clair = ece.decrypt(Buffer.from(premier.corps, "base64"), { version: "aes128gcm", privateKey: appareil, authSecret: auth.toString("base64url") }).toString();
    expect(JSON.parse(clair)).toMatchObject({ titre: "Alerte avant départ", texte: "Un chauffeur attend votre réponse avant de partir.", lien: "/departs" });
    expect(await sql(`select 1 from "AbonnementPush" where endpoint like '%perime'`)).toHaveLength(0);

    // Avant trois minutes, rien ne repart ; la tâche planifiée exige son secret.
    expect((await request.get("/api/alertes")).status()).toBe(401);
    await passer(request);
    expect(await envois(request, depuis)).toHaveLength(1);
    const attendre = () => sql(`update "AlerteDepart" set "prochainLe" = now() at time zone 'utc' - interval '1 second' where "prochainLe" is not null`);
    for (const qui of ["alice", "chloe"]) {
      await attendre();
      // Deux passages simultanés n’envoient qu’une fois.
      await Promise.all([passer(request), passer(request)]);
      expect((await envois(request, depuis)).at(-1)!.vers).toBe(`/push/${qui}`);
    }
    expect(await envois(request, depuis)).toHaveLength(3);

    // La réponse arrête tout.
    await page.context().clearCookies();
    await login(page, "manager");
    await page.goto("/departs");
    await page.getByRole("button", { name: "J’ai lu, je m’en occupe" }).click();
    await expect(page.getByText("Mal dormi cette nuit")).toHaveCount(0);
    await attendre();
    await passer(request);
    expect(await envois(request, depuis)).toHaveLength(3);

    // Retard : une nouvelle alerte, arrêtée par « Je m’en occupe ».
    await sql(`update "PlanningLigne" set horaire = $1 where section = 'TEST ALERTE'`, [new Date(locale.getTime() - 5 * 60_000).toISOString().slice(11, 16)]);
    await passer(request);
    await expect.poll(async () => (await envois(request, depuis)).length).toBe(4);
    await page.goto("/departs");
    await page.getByRole("button", { name: "Je m’en occupe" }).click();
    await expect(page.getByText("Chloé Manager s’en occupe depuis")).toBeVisible();
    await shot(page, "alertes-prise-en-charge");
    await attendre();
    await passer(request);
    expect(await envois(request, depuis)).toHaveLength(4);
  } finally {
    await sql(`delete from "PlanningLigne" where section = 'TEST ALERTE'`);
    await sql(`update "PlanningLigne" set section = 'ADR', "userId" = $1 where section = 'MIS DE COTE'`, [david]);
    await sql(`delete from "AbonnementPush"`);
  }
});

test("le téléphone affiche l’alerte et ouvre les départs", async ({ page, context }) => {
  await context.grantPermissions(["notifications"]);
  await login(page, "manager");
  await expect(page.getByRole("region", { name: "Alertes sur cet appareil" })).toBeVisible();
  await page.goto("/departs");
  await expect(page.getByRole("button", { name: "Activer" })).toBeVisible();
  await shot(page, "alertes-activer");
  const cdp = await context.newCDPSession(page);
  const inscrit = new Promise<string>((r) => cdp.on("ServiceWorker.workerRegistrationUpdated", (e) => e.registrations[0] && r(e.registrations[0].registrationId)));
  await cdp.send("ServiceWorker.enable");
  await page.evaluate(async () => { await navigator.serviceWorker.register("/sw.js", { scope: "/" }); await navigator.serviceWorker.ready; });
  await cdp.send("ServiceWorker.deliverPushMessage", { origin: "http://localhost:3000", registrationId: await inscrit, data: JSON.stringify({ titre: "Alerte avant départ", texte: "Essai", lien: "/departs", tag: "t" }) });
  await expect.poll(() => page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => `${n.title} ${n.body}`))).toEqual(["Alerte avant départ Essai"]);
});

test("un salarié ne peut pas s’inscrire aux alertes", async ({ page }) => {
  await login(page, "salarie");
  await expect(page.getByRole("region", { name: "Alertes sur cet appareil" })).toHaveCount(0);
});
