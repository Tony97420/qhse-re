import "dotenv/config";
import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { Client } from "pg";
import { login, openNav } from "./helpers";

const shot = async (page: Page, name: string) =>
  (await page.waitForTimeout(300), page).screenshot({ path: `test-results/captures/${name}-${test.info().project.name}.png`, fullPage: true });

async function sql(texte: string, valeurs: unknown[] = []) {
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  try { return (await c.query(texte, valeurs)).rows; } finally { await c.end(); }
}
const PHOTO = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

/** Attend que l’appareil ait gardé l’écran hors connexion et les fiches du compte. */
async function preparerAppareil(page: Page) {
  await expect.poll(() => page.evaluate(async () => {
    if (!navigator.serviceWorker.controller || !(await caches.match("/hors-connexion"))) return false;
    const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open("qhse-re"); r.onsuccess = () => ok(r.result); });
    const p = await new Promise((ok) => { const r = db.transaction("reglages").objectStore("reglages").get("paquet"); r.onsuccess = () => ok(r.result); });
    db.close();
    return !!p;
  }), { timeout: 20_000 }).toBe(true);
}

async function signer(page: Page) {
  const pad = page.locator(".sigpad canvas").first();
  await pad.evaluate((el) => el.scrollIntoView({ block: "center" }));
  const b = (await pad.boundingBox())!;
  await page.mouse.move(b.x + 30, b.y + 80);
  await page.mouse.down();
  await page.mouse.move(b.x + 120, b.y + 40, { steps: 5 });
  await page.mouse.up();
}

/** Remplit le contrôle quotidien, premier point non conforme avec photo, jusqu’au récapitulatif signé. */
async function remplir(page: Page, defaut: string) {
  await page.getByLabel("Tracteur *").selectOption({ label: "GA-101-AA · Tracteur" });
  await page.getByLabel("Citerne *").selectOption({ label: "CT-201-BA · Citerne" });
  for (const l of await page.locator(".fields .field", { hasText: "*" }).locator("input").all()) if (!(await l.inputValue())) await l.fill("100000");
  if (await page.getByLabel("Lu et approuvé").count()) await page.getByLabel("Lu et approuvé").check();
  await page.getByRole("button", { name: "Commencer", exact: true }).click();
  await page.getByRole("button", { name: "Tous les points" }).click();
  await page.getByRole("radio", { name: "Conforme", exact: true }).evaluateAll((els) => els.forEach((e) => (e as HTMLElement).click()));
  for (const li of await page.locator(".run-list > li").all()) {
    for (const c of await li.getByLabel(/^Date de validité/).all()) await c.fill("2099-01-01");
    for (const c of await li.getByRole("textbox").all()) if (!(await c.inputValue())) await c.fill("1");
  }
  const li = page.locator(".run-list > li", { has: page.getByRole("radio", { name: "Non conforme" }) }).first();
  await li.getByRole("radio", { name: "Non conforme" }).click();
  await li.getByLabel(/^Commentaire/).fill(defaut);
  await li.locator("input[type=file]").setInputFiles({ name: "pneu.png", mimeType: "image/png", buffer: PHOTO });
  await expect(li.getByAltText("Photo de l’écart")).toBeVisible();
  await page.getByRole("button", { name: "Terminer" }).click();
  if (await page.locator(".sigpad canvas").count()) await signer(page);
}

const releves = (defaut: string) => sql(`select r.id, r."createdAt", r."recuLe", r."auteurNom", r.reponses::text reponses, (select count(*)::int from "Action" a where a."sourceId" = r.id) actions, (select count(*)::int from "Constat" c where c."sourceId" = r.id) constats from "Releve" r where r.reponses::text like $1`, [`%${defaut}%`]);

async function ouvrirSansReseau(page: Page, contexte: BrowserContext, qui: "salarie" | "animateur" = "salarie") {
  await login(page, qui);
  await preparerAppareil(page);
  await contexte.setOffline(true);
}

test("sans réseau : ouvrir, remplir avec photo et signature, reprendre, garder, puis envoyer une seule fois", async ({ page, context }) => {
  test.setTimeout(120_000);
  const defaut = `Pneu entaillé ${Date.now()}`;
  await ouvrirSansReseau(page, context);

  // Une page ordinaire ne s’ouvre pas : l’écran hors connexion prend le relais.
  await page.goto("/controles");
  await expect(page).toHaveURL(/\/hors-connexion\?vers=/);
  await expect(page.getByText("La page demandée a besoin du réseau")).toBeVisible();
  await expect(page.getByText("Au nom de David Salarié")).toBeVisible();
  await shot(page, "hors-connexion-liste");
  await page.getByRole("link", { name: /Contrôle quotidien tracteur et citerne/ }).last().click();
  await remplir(page, defaut);
  await page.waitForTimeout(500);

  // Application fermée puis rouverte : réponses, photo et signature sont toujours là.
  await page.goto("/hors-connexion");
  await page.getByRole("link", { name: "Reprendre" }).click();
  await expect(page.getByText("Contrôle repris là où vous l’aviez laissé")).toBeVisible();
  await page.getByRole("button", { name: "Commencer", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Récapitulatif" })).toBeVisible();
  await page.getByRole("button", { name: "Valider et envoyer" }).click();
  await expect(page.getByRole("heading", { name: "Contrôle gardé sur cet appareil" })).toBeVisible();
  await expect(page.getByText("Vos responsables ne sont pas prévenus")).toBeVisible();
  await expect(page.getByRole("link", { name: /Appeler Chloé Manager/ })).toHaveAttribute("href", /^tel:/);
  await expect(page.getByText("1 contrôle attend d’être envoyé")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await shot(page, "hors-connexion-garde");
  await page.goto("/hors-connexion");
  await expect(page.getByRole("heading", { name: "Pas encore envoyés" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "À terminer" })).toHaveCount(0);
  await shot(page, "hors-connexion-attente");
  expect(await releves(defaut)).toHaveLength(0);

  // Terminé il y a deux heures : c’est cette heure qui compte, et la réception est notée à part.
  await page.evaluate(() => new Promise<void>((ok) => {
    const r = indexedDB.open("qhse-re");
    r.onsuccess = () => {
      const t = r.result.transaction("envois", "readwrite").objectStore("envois");
      t.getAll().onsuccess = (e) => { for (const x of (e.target as IDBRequest).result) t.put({ ...x, termineLe: x.termineLe - 7_200_000 }); };
      t.transaction.oncomplete = () => { r.result.close(); ok(); };
    };
  }));
  // Le serveur enregistre, mais la réponse se perd : l’appareil renvoie, sans doublon.
  let perdues = 0;
  await context.route("**/api/controles", async (route) => {
    if (perdues++ === 0) { await route.fetch(); await route.abort(); } else await route.continue();
  });
  await context.setOffline(false);
  await expect(page.getByText("1 contrôle envoyé.")).toBeVisible({ timeout: 40_000 });
  await expect(page.getByRole("heading", { name: "Pas encore envoyés" })).toHaveCount(0);
  const [r, ...reste] = await releves(defaut);
  expect(reste).toHaveLength(0);
  expect(perdues).toBeGreaterThan(1);
  expect({ actions: r.actions, constats: r.constats, auteur: r.auteurNom }).toEqual({ actions: 1, constats: 1, auteur: "David Salarié" });
  expect(Math.round((+r.recuLe - +r.createdAt) / 3_600_000)).toBe(2);
  expect(r.reponses).toContain("photoId");
  await page.goto(`/controles/${r.id}`);
  await expect(page.getByText(/Rempli sans réseau, reçu le/)).toBeVisible();
  await expect(page.getByRole("img", { name: /^Photo : / })).toBeVisible();
  await expect(page.getByRole("img", { name: /^Signature de/ })).toBeVisible();
});

test("réseau perdu en cours de contrôle, puis tablette partagée entre deux comptes", async ({ page, context }) => {
  test.setTimeout(120_000);
  const defaut = `Fuite ${Date.now()}`;
  await login(page, "salarie");
  await preparerAppareil(page);
  await page.goto("/controles");
  await page.getByRole("link", { name: /Contrôle quotidien tracteur et citerne/ }).first().click();
  await expect(page.getByRole("heading", { name: "Avant de commencer" })).toBeVisible();
  await context.setOffline(true);
  await remplir(page, defaut);
  await page.getByRole("button", { name: "Valider et envoyer" }).click();
  await expect(page.getByRole("heading", { name: "Contrôle gardé sur cet appareil" })).toBeVisible();

  // Se déconnecter sans réseau : prévenu, puis plus rien n’est ouvert au nom de David.
  await openNav(page);
  await page.getByRole("button", { name: "Se déconnecter" }).click();
  const dialogue = page.getByRole("dialog");
  await expect(dialogue).toContainText("1 contrôle n’est pas envoyé");
  await shot(page, "hors-connexion-deconnexion");
  await dialogue.getByRole("button", { name: "Se déconnecter quand même" }).click();
  await expect(page.getByRole("heading", { name: "Connexion nécessaire" })).toBeVisible();
  await expect(page.locator("main")).not.toContainText("David");

  // Une autre personne prend la tablette : elle voit qu’une fiche attend, sans pouvoir l’ouvrir ni l’envoyer.
  await page.evaluate(() => new Promise<void>((ok) => {
    const r = indexedDB.open("qhse-re");
    r.onsuccess = () => { const tx = r.result.transaction("reglages", "readwrite"); tx.objectStore("reglages").delete("deconnexion"); tx.oncomplete = () => { r.result.close(); ok(); }; };
  }));
  await context.clearCookies();
  await context.setOffline(false);
  await login(page, "animateur");
  await expect(page.getByText(/1 contrôle de David Salarié attend sur cet appareil/)).toBeVisible();
  await preparerAppareil(page);
  await page.goto("/hors-connexion");
  await expect(page.getByText("Au nom de Bruno Animateur")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Pas encore envoyés" })).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText(defaut);
  await shot(page, "hors-connexion-partage");
  expect(await releves(defaut)).toHaveLength(0);

  // David se reconnecte : son contrôle part sous son nom.
  await context.clearCookies();
  await login(page, "salarie");
  await expect.poll(async () => (await releves(defaut)).map((r) => r.auteurNom), { timeout: 20_000 }).toEqual(["David Salarié"]);
});

test("le modèle change et le véhicule disparaît pendant l’attente : accepté, ou rendu à corriger", async ({ page, context }) => {
  test.setTimeout(120_000);
  const defaut = `Rétroviseur ${Date.now()}`;
  await ouvrirSansReseau(page, context);
  await page.goto("/hors-connexion");
  await page.getByRole("link", { name: /Contrôle quotidien tracteur et citerne/ }).last().click();
  await remplir(page, defaut);
  await page.getByRole("button", { name: "Valider et envoyer" }).click();
  await expect(page.getByRole("heading", { name: "Contrôle gardé sur cet appareil" })).toBeVisible();

  const [g] = await sql(`update "Grille" set version = version + 1, actif = false where titre = 'Contrôle quotidien tracteur et citerne' returning id`);
  await sql(`update "Vehicule" set "organizationId" = 'x-' || "organizationId" where immatriculation = 'GA-101-AA'`);
  try {
    await context.setOffline(false);
    await expect(page.getByText(/1 contrôle refusé par le serveur/)).toBeVisible({ timeout: 40_000 });
    await page.goto("/hors-connexion");
    await expect(page.getByText(/Refusé : Le véhicule choisi n’existe plus/)).toBeVisible();
    await shot(page, "hors-connexion-refuse");
    await sql(`update "Vehicule" set "organizationId" = replace("organizationId", 'x-', '') where immatriculation = 'GA-101-AA'`);
    await page.getByRole("button", { name: "Corriger" }).click();
    await page.getByRole("button", { name: "Commencer", exact: true }).click();
    await page.getByRole("button", { name: "Valider et envoyer" }).click();
    await expect(page).toHaveURL(/\/controles\/.*ok=1/);
    await expect(page.getByRole("img", { name: /^Photo : / })).toBeVisible();
    expect(await releves(defaut)).toHaveLength(1);
  } finally {
    await sql(`update "Vehicule" set "organizationId" = replace("organizationId", 'x-', '') where immatriculation = 'GA-101-AA'`);
    await sql(`update "Grille" set actif = true where id = $1`, [g.id]);
  }
});

test("le serveur refuse un modèle falsifié, un autre compte et un appel venu d’ailleurs", async ({ page }) => {
  await login(page, "salarie");
  const { paquet } = await (await page.request.get("/api/hors-connexion", { headers: { "X-QHSE": "1" } })).json();
  expect(paquet.grilles.some((g: { structure: { encadrement?: boolean } }) => g.structure.encadrement)).toBe(false);
  expect(paquet.noms).toEqual([]);
  const corps = { cle: crypto.randomUUID(), utilisateur: paquet.utilisateur.id, ageMs: 0, grille: paquet.grilles[0], entete: {}, reponses: {}, eliminatoires: [], photos: {} };
  const poster = (data: object, headers: Record<string, string> = { "X-QHSE": "1" }) => page.request.post("/api/controles", { data, headers });
  expect((await poster(corps, {})).status()).toBe(403);
  const autre = await poster({ ...corps, utilisateur: "quelqu-un-d-autre" });
  expect([autre.status(), (await autre.json()).code]).toEqual([409, "compte"]);
  const faux = await poster({ ...corps, grille: { ...corps.grille, titre: "Modèle inventé" } });
  expect((await faux.json()).error).toContain("n’est pas reconnu");
  await page.context().clearCookies();
  expect((await poster(corps)).status()).toBe(401);
});

test("une fiche commencée pour un autre véhicule le dit et peut repartir avec celui prévu", async ({ page }) => {
  await login(page, "salarie");
  const [g] = await sql(`select g.id from "Grille" g where g.titre like 'Contrôle quotidien tracteur et citerne%' and g.actif limit 1`);
  const [t] = await sql(`select id, immatriculation from "Vehicule" where type = 'Tracteur' and immatriculation <> 'GA-101-AA' order by immatriculation limit 1`);
  await page.goto(`/controles/nouveau?grille=${g.id}`);
  await remplir(page, `Brouillon ${Date.now()}`);
  await page.waitForTimeout(500);
  await page.goto(`/controles/nouveau?grille=${g.id}&tracteur=${t.id}`);
  await expect(page.getByText(`Contrôle commencé avec GA-101-AA + CT-201-BA, alors que ${t.immatriculation} est prévu.`)).toBeVisible();
  await expect(page.getByLabel("Tracteur *")).not.toHaveValue(t.id);
  await shot(page, "brouillon-autre-vehicule");
  await page.getByRole("button", { name: `Recommencer avec ${t.immatriculation}` }).click();
  await expect(page.getByLabel("Tracteur *")).toHaveValue(t.id);
  await page.reload();
  await expect(page.getByLabel("Tracteur *")).toHaveValue(t.id);
  await expect(page.getByText("Contrôle commencé avec")).toHaveCount(0);
});
