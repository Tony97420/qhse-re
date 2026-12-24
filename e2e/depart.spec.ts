import "dotenv/config";
import { test, expect, type Browser, type Page } from "@playwright/test";
import { Client } from "pg";
import { login, openNav } from "./helpers";

const shot = async (page: Page, name: string) =>
  (await page.waitForTimeout(300), page).screenshot({ path: `test-results/captures/${name}-${test.info().project.name}.png`, fullPage: true });

const local = (minutes = 0) => new Date(Date.now() + 4 * 3600_000 + minutes * 60_000).toISOString();
const jour = () => local().slice(0, 10);

async function sql(texte: string, valeurs: unknown[] = []) {
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  try { return (await c.query(texte, valeurs)).rows; } finally { await c.end(); }
}

/** Contrôles encore à faire. */
const controles = (page: Page) => page.locator(".depart-controles a");

/** Un seul départ pour David aujourd’hui, rien de fait. */
async function preparer(horaire: string) {
  const [d] = await sql(`select u.id, m."organizationId" org from "user" u join member m on m."userId" = u.id where u.email = 'salarie@demo.qhse.re'`);
  for (const t of ["Humeur", "Depart"]) await sql(`delete from "${t}" where "userId" = $1`, [d.id]);
  await sql(`delete from "Releve" where "organizationId" = $1`, [d.org]);
  await sql(`delete from "PlanningLigne" where "userId" = $1 and section = 'TEST DEPART'`, [d.id]);
  // Quel que soit le jour du test : l’hebdomadaire est attendu, le mensuel pas encore.
  await sql(`update "Grille" set "createdAt" = case frequence when 'Hebdomadaire' then timestamp '2020-01-01' else now() + interval '10 days' end where frequence in ('Hebdomadaire', 'Mensuelle')`);
  // Les lignes d’exemple sont mises de côté le temps du test.
  await sql(`update "PlanningLigne" set "userId" = null, section = 'MIS DE COTE' where "userId" = $1 and date = $2`, [d.id, jour()]);
  await sql(`insert into "PlanningLigne" (id, "organizationId", date, section, activite, nom, "userId", horaire, vehicule, remorque, mission, "updatedAt")
    values (gen_random_uuid()::text, $1, $2, 'TEST DEPART', 'Carburants', 'SALARIE D', $3, $4, 'GA-102-AB', 'CT-202-BB', 'MAT : livraison Saint-Paul, puis dépôt du Port', now())`, [d.org, jour(), d.id, horaire]);
}

test.afterEach(async () => {
  await sql(`update "Grille" set "createdAt" = now() where "createdAt" > now()`);
  await sql(`delete from "PlanningLigne" where section = 'TEST DEPART'`);
  await sql(`update "PlanningLigne" set section = 'ADR', "userId" = (select id from "user" where email = 'salarie@demo.qhse.re') where section = 'MIS DE COTE'`);
});

async function autre(browser: Browser, qui: "manager" | "animateur") {
  const c = await browser.newContext({ ...test.info().project.use });
  const p = await c.newPage();
  await login(p, qui);
  return p;
}

/** Remplit la grille ouverte ; le premier point est non conforme si `defaut` est donné. */
async function remplir(page: Page, defaut?: string) {
  await expect(page.getByLabel("Tracteur *")).toHaveValue(/.+/);
  await expect(page.getByLabel("Citerne *")).toHaveValue(/.+/);
  for (const l of await page.locator(".fields .field", { hasText: "*" }).locator("input").all()) if (!(await l.inputValue())) await l.fill("100000");
  const lu = page.getByLabel("Lu et approuvé");
  if (await lu.count()) await lu.check();
  await page.getByRole("button", { name: "Commencer" }).click();
  await page.getByRole("button", { name: "Tous les points" }).click();
  for (const li of await page.locator(".run-list > li").all()) {
    const conforme = li.getByRole("radio", { name: "Conforme", exact: true });
    if (!(await conforme.count())) {
      const champ = li.getByRole("textbox");
      if (await champ.count()) await champ.first().fill("1");
      continue;
    }
    if (defaut) {
      await li.getByRole("radio", { name: "Non conforme" }).click();
      await li.getByLabel(/^Commentaire/).fill(defaut);
      defaut = undefined;
    } else {
      await conforme.click();
      if (await li.getByLabel(/^Commentaire/).count()) await li.getByLabel(/^Commentaire/).fill("RAS");
    }
    if (await li.getByLabel(/^Date de validité/).count()) await li.getByLabel(/^Date de validité/).fill("2099-01-01");
  }
  await page.getByRole("button", { name: "Terminer" }).click();
  await expect(page.getByText("Il reste des points à renseigner")).toHaveCount(0);
  if (await page.locator(".sigpad canvas").count()) {
    // Centré à l’écran : la barre d’envoi collée en bas ne doit pas recouvrir le cadre.
    await page.locator(".sigpad canvas").evaluate((el) => el.scrollIntoView({ block: "center" }));
    const b = (await page.locator(".sigpad canvas").boundingBox())!;
    await page.mouse.move(b.x + 20, b.y + 20);
    await page.mouse.down();
    await page.mouse.move(b.x + 90, b.y + 50, { steps: 5 });
    await page.mouse.up();
  }
  await page.getByRole("button", { name: "Valider et envoyer" }).click();
  await expect(page).toHaveURL(/\/depart\?/);
}

test("humeur, contrôles puis météo : le départ est prêt, avec alertes et décision", async ({ page, browser, request }) => {
  test.setTimeout(150_000);
  // Départ dans 20 minutes (borné à la fin de journée).
  const horaire = local(20).slice(0, 10) === jour() ? local(20).slice(11, 16) : "23:59";
  await preparer(horaire);
  const manager = await autre(browser, "manager");
  const animateur = await autre(browser, "animateur");

  await login(page, "salarie");
  // L’humeur est demandée dès l’accueil, puis seule à l’écran « Avant le départ ».
  await expect(page.getByRole("group", { name: "David, comment ça va aujourd’hui ?" }).getByRole("button")).toHaveCount(3);
  await shot(page, "depart-accueil");
  await openNav(page);
  await page.getByRole("navigation", { name: "Navigation principale" }).getByRole("link", { name: "Avant le départ" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("David, comment ça va aujourd’hui ?");
  await expect(page.locator(".depart-controles")).toHaveCount(0);
  await shot(page, "depart-smileys");

  // Orange et rouge : commentaire obligatoire.
  await page.getByRole("button", { name: "Ça ne va pas" }).click();
  const envoyer = page.getByRole("button", { name: "Envoyer" });
  await expect(envoyer).toBeDisabled();
  const message = `Nuit trop courte ${Date.now()}`;
  await page.getByLabel(/^Que se passe-t-il/).fill(message);
  await expect(page.getByText(/Lu seulement par .*Chloé Manager/)).toBeVisible();
  await shot(page, "depart-humeur");
  await envoyer.click();
  await expect(page.getByText("Appelez votre responsable avant de prendre la route")).toBeVisible();
  await expect(page.getByText(/attend d’être lu/)).toHaveCount(0);
  await expect(controles(page)).toHaveCount(2);
  await expect(page.locator(".depart-controles")).not.toContainText("mensuel");
  await shot(page, "depart-controles");

  // Visible pour la responsable désignée, pas pour l’animateur, ni dans l’e-mail, ni au journal.
  await manager.goto("/");
  await expect(manager.getByRole("alert").filter({ hasText: "avant départ" })).toContainText("ne va pas bien");
  await manager.goto("/departs");
  await expect(manager.getByText(message)).toBeVisible();
  await animateur.goto("/departs");
  await expect(animateur.getByRole("heading", { name: "À suivre avant le départ" })).toBeVisible();
  await expect(animateur.locator("main")).not.toContainText(message);
  await animateur.goto("/");
  await expect(animateur.locator("main")).not.toContainText("ne va pas bien");
  await animateur.goto("/journal");
  await expect(animateur.locator("main")).not.toContainText(message);
  type Mail = { a: string; brut: string };
  const mails = async () => ((await (await request.get("http://localhost:3999/emails")).json()) as Mail[]).filter((m) => /departs/.test(m.brut));
  await expect.poll(async () => (await mails()).some((m) => m.a === "manager@demo.qhse.re")).toBe(true);
  expect((await mails()).every((m) => !m.brut.includes("Nuit trop courte") && !m.a.startsWith("animateur"))).toBe(true);

  // Premier contrôle avec un défaut : décision attendue.
  await page.locator(".depart-controles .suivant").click();
  await remplir(page, "Pneu avant gauche entaillé");
  await expect(page.getByText("Attendez une décision avant de partir")).toBeVisible();
  await shot(page, "depart-defaut");
  await manager.goto("/departs");
  await expect(manager.locator(".a-decider")).toContainText("Pneu avant gauche entaillé");
  await shot(manager, "departs-responsable");
  await manager.getByRole("button", { name: "J’ai lu, je m’en occupe" }).click();
  await expect(manager.getByText(message)).toHaveCount(0);
  const decision = manager.getByRole("form", { name: /Décision pour David/ });
  await expect(decision.getByRole("button", { name: "Autoriser le départ" })).toBeDisabled();
  await decision.getByLabel(/^Consigne/).fill("Passe à l’atelier d’abord");
  await decision.getByRole("button", { name: "Ne pas partir" }).click();
  await expect(manager.locator(".a-decider")).toContainText("Refusé par Chloé Manager");
  await page.reload();
  await expect(page.getByText("Ne partez pas")).toBeVisible();
  await expect(page.getByText("Chloé Manager : Passe à l’atelier d’abord")).toBeVisible();
  // Message rouge lu : le rappel d’appeler disparaît.
  await expect(page.getByText("Appelez votre responsable avant de prendre la route")).toHaveCount(0);
  await decision.getByLabel(/^Consigne/).fill("Pneu changé, tu peux y aller");
  await decision.getByRole("button", { name: "Autoriser le départ" }).click();
  await expect(manager.locator(".a-decider")).toHaveCount(0);

  // Les autres contrôles, puis la route et la météo.
  await page.reload();
  await expect(page.getByText("Départ autorisé par Chloé Manager.")).toBeVisible();
  await expect(page.getByRole("button", { name: "J’ai tout vérifié" })).toHaveCount(0);
  for (let reste = 1; reste > 0; reste--) {
    await expect(controles(page)).toHaveCount(reste);
    await page.locator(".depart-controles .suivant").click();
    await remplir(page);
  }
  await page.getByText("Changer le trajet").click();
  await expect(page.getByLabel("Destination").locator("option:checked")).toHaveText("Saint-Paul");
  await expect(page.getByRole("heading", { name: /Météo sur le trajet/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await shot(page, "depart-meteo");
  await page.getByRole("button", { name: "J’ai tout vérifié" }).click();
  await expect(page.getByRole("heading", { name: "Bonne route, David !" })).toBeVisible();
  await shot(page, "depart-pret");
  await manager.goto("/departs");
  await expect(manager.getByRole("row", { name: /David Salarié/ })).toContainText("Terminé à");
  await shot(manager, "departs-tableau");
  expect((await page.goto("/departs"))?.status()).toBe(404);
});

test("heure passée sans contrôle : alerte, et le contrôle hebdomadaire d’un collègue compte", async ({ page, browser }) => {
  test.skip(local().slice(11, 16) < "00:10", "Trop près de minuit");
  await preparer("00:05");
  const [g] = await sql(`select g.*, v.id tracteur, c.id citerne from "Grille" g, "Vehicule" v, "Vehicule" c where g.frequence = 'Hebdomadaire' and v.immatriculation = 'GA-102-AB' and c.immatriculation = 'CT-202-BB' limit 1`);
  await sql(`insert into "Releve" (id, "organizationId", "grilleId", titre, categorie, version, structure, date, "tracteurId", "citerneId", reponses, "auteurNom")
    values (gen_random_uuid()::text, $1, $2, $3, $4, 1, $5, $6, $7, $8, '{}', 'Collègue Exemple')`, [g.organizationId, g.id, g.titre, g.categorie, JSON.stringify(g.structure), jour(), g.tracteur, g.citerne]);

  await login(page, "salarie");
  await page.goto("/depart");
  // Un seul geste, et rien sur le retard côté chauffeur.
  await page.getByRole("button", { name: "Tout va bien" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Vos contrôles");
  await expect(page.locator("main")).not.toContainText(/heure prévue|retard/i);
  await shot(page, "depart-un-sur-deux");
  await expect(page.locator(".depart-controles li", { hasText: "hebdomadaire" })).toContainText("par Collègue Exemple");
  await expect(controles(page)).toHaveCount(1);

  await page.getByRole("link", { name: "Changer mon humeur" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("David, comment ça va aujourd’hui ?");
  await page.goto("/");
  // L’accueil garde les visages, avec la réponse du jour, et enchaîne sur les contrôles.
  await expect(page.getByRole("button", { name: "Tout va bien" })).toHaveAttribute("aria-pressed", "true");
  await expect(controles(page)).toHaveCount(1);
  await expect(page.locator("main")).not.toContainText(/retard/i);

  const manager = await autre(browser, "manager");
  await expect(manager.getByRole("alert").filter({ hasText: "avant départ" })).toContainText("En retard, 00:05");
  await manager.goto("/departs");
  await expect(manager.getByRole("heading", { name: "Messages des chauffeurs" })).toHaveCount(0);
  await expect(manager.locator(".a-decider")).toContainText("Contrôles 1 sur 2");
});

test("accueil avec deux départs, le premier déjà passé : les visages, puis les contrôles, sans les tournées", async ({ page }) => {
  test.skip(local().slice(11, 16) < "00:10", "Trop près de minuit");
  await preparer("00:05");
  await sql(`insert into "PlanningLigne" (id, "organizationId", date, section, activite, nom, "userId", horaire, vehicule, remorque, mission, "updatedAt")
    select gen_random_uuid()::text, "organizationId", date, section, activite, nom, "userId", '23:59', 'GA-101-AA', 'CT-201-BA', mission, now() from "PlanningLigne" where section = 'TEST DEPART'`);
  await login(page, "salarie");
  const visages = page.getByRole("group", { name: "David, comment ça va aujourd’hui ?" }).getByRole("button");
  await expect(visages).toHaveCount(3);
  await expect(page.locator(".depart-controles, .tournees, .terrain")).toHaveCount(0);
  await shot(page, "accueil-avant");
  await visages.first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Vos contrôles");
  await page.goto("/");
  await expect(visages).toHaveCount(3);
  await expect(visages.first()).toHaveAttribute("aria-pressed", "true");
  await expect(controles(page)).toHaveCount(2);
  await expect(page.locator(".tournees, .terrain")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Départ suivant : 23:59/ })).toBeVisible();
  await shot(page, "accueil-apres");
  await controles(page).first().click();
  await expect(page.getByLabel("Tracteur *")).toHaveValue(/.+/);
});

test("hebdomadaire et mensuel en attente : un seul est demandé avec le quotidien", async ({ page }) => {
  await preparer("23:59");
  await sql(`update "Grille" set "createdAt" = timestamp '2020-01-01' where frequence = 'Mensuelle'`);
  await login(page, "salarie");
  await page.goto("/depart");
  await page.getByRole("button", { name: "Tout va bien" }).click();
  await expect(controles(page)).toHaveCount(2);
  await expect(controles(page).nth(1)).toContainText(/hebdomadaire|mensuel/);
});

test("contrôle fait depuis le menu : le bon véhicule est proposé, puis la suite mène à la météo", async ({ page }) => {
  test.setTimeout(120_000);
  await preparer("23:59");
  const [v] = await sql(`select g.*, t.id tracteur, x.id autre, c.id citerne from "Grille" g, "Vehicule" t, "Vehicule" x, "Vehicule" c where g.frequence = 'Quotidienne' and g.cible = 'tracteur_citerne' and g.categorie = 'Contrôle véhicule'
    and t.immatriculation = 'GA-102-AB' and x.immatriculation = 'GA-101-AA' and c.immatriculation = 'CT-202-BB' and t."organizationId" = g."organizationId" limit 1`);
  const [{ id: david }] = await sql(`select id from "user" where email = 'salarie@demo.qhse.re'`);
  const releve = async (g: Record<string, unknown>, tracteur: unknown) =>
    (await sql(`insert into "Releve" (id, "organizationId", "grilleId", titre, categorie, version, structure, date, "tracteurId", "citerneId", reponses, "auteurNom", "createdById")
      values (gen_random_uuid()::text, $1, $2, $3, $4, 1, $5, $6, $7, $8, '{}', 'David Salarié', $9) returning id`, [g.organizationId, g.id, g.titre, g.categorie, JSON.stringify(g.structure), jour(), tracteur, v.citerne, david]))[0].id as string;

  await login(page, "salarie");
  await page.goto(`/controles/nouveau?grille=${v.id}`);
  await expect(page.getByLabel("Tracteur *")).toHaveValue(v.tracteur);
  await expect(page.getByLabel("Citerne *")).toHaveValue(v.citerne);

  // Autre tracteur que celui du planning : c’est dit, avec le lien vers le départ.
  await page.goto(`/controles/${await releve(v, v.autre)}?ok=1`);
  await expect(page.getByText("Ce contrôle ne compte pas pour votre départ de 23:59, prévu avec GA-102-AB + CT-202-BB.")).toBeVisible();
  await shot(page, "controle-autre-vehicule");

  await page.goto("/depart");
  await page.getByRole("button", { name: "Tout va bien" }).click();
  await expect(controles(page)).toHaveCount(2);
  let dernier = "";
  for (const g of await sql(`select * from "Grille" where "organizationId" = $1 and actif and categorie = 'Contrôle véhicule' and cible in ('tracteur_citerne', 'vehicule') and frequence in ('Quotidienne', 'Hebdomadaire', 'Mensuelle')`, [v.organizationId])) dernier = await releve(g, v.tracteur);
  await page.goto(`/controles/${dernier}?ok=1`);
  await expect(page.getByText("Ce contrôle ne compte pas")).toHaveCount(0);
  await page.getByRole("link", { name: "Continuer : route et météo" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Route et météo");
  await expect(page.getByRole("heading", { name: /Météo sur le trajet/ })).toBeVisible();
});

test("l’administrateur désigne qui lit l’humeur", async ({ page }) => {
  await login(page, "admin");
  await page.goto("/utilisateurs");
  await page.getByRole("button", { name: "Désigner Bruno Animateur pour les alertes avant départ" }).click();
  await page.getByRole("button", { name: "Retirer Bruno Animateur pour les alertes avant départ" }).click();
  await expect(page.getByRole("button", { name: "Désigner Bruno Animateur pour les alertes avant départ" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Désigner David/ })).toHaveCount(0);
});
