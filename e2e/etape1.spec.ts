import { test, expect, type Page } from "@playwright/test";
import { login } from "./helpers";

const shot = (page: Page, name: string) =>
  page.screenshot({ path: `test-results/captures/${name}-${test.info().project.name}.png`, fullPage: true });

async function signer(page: Page) {
  const pad = page.locator(".sigpad canvas");
  // Centré à l’écran : la barre d’envoi collée en bas ne doit pas recouvrir le cadre.
  await pad.evaluate((el) => el.scrollIntoView({ block: "center" }));
  const b = (await pad.boundingBox())!;
  await page.mouse.move(b.x + 30, b.y + 110);
  await page.mouse.down();
  await page.mouse.move(b.x + 90, b.y + 40, { steps: 6 });
  await page.mouse.move(b.x + 160, b.y + 120, { steps: 6 });
  await page.mouse.move(b.x + 230, b.y + 50, { steps: 6 });
  await page.mouse.up();
  await expect(page.locator(".sigpad .hint")).toHaveCount(0);
}

test("contrôle quotidien pas à pas par un chauffeur, l’écart part au plan d’actions", async ({ page, browser }) => {
  await login(page, "salarie");
  await page.goto("/declarer");
  await page.getByRole("navigation", { name: "Actions terrain" }).getByRole("link", { name: /Faire un contrôle/ }).click();
  await page.getByRole("link", { name: /Contrôle quotidien tracteur et citerne/ }).click();

  await page.getByLabel("Tracteur").selectOption({ label: "GA-101-AA · Tracteur" });
  // Citerne sans flexibles : les points câble de terre et bac à égouttures disparaissent.
  await page.getByLabel("Citerne").selectOption({ label: "CT-202-BB · Citerne" });
  await expect(page.getByText("27 points à vérifier")).toBeVisible();
  await expect(page.getByRole("button", { name: "Commencer" })).toBeDisabled();
  await page.getByLabel("Lu et approuvé").check();
  await page.getByRole("button", { name: "Commencer" }).click();

  const titre = page.locator("h1.run-item");
  let vus = 0;
  while ((await page.locator("h1").first().textContent()) !== "Récapitulatif") {
    const point = (await titre.textContent()) ?? "";
    vus++;
    if (point === "Freins") {
      await page.getByRole("radio", { name: "Non conforme" }).click();
      await expect(page.getByRole("button", { name: "Suivant" })).toBeDisabled();
      await page.getByLabel(/Commentaire/).fill("Bruit de frottement roue avant gauche");
      if (vus === 12) await shot(page, "controle-ecart");
      await page.getByRole("button", { name: "Suivant" }).click();
    } else if (point.startsWith("Numéro du scellé")) {
      await page.getByRole("radio", { name: "Conforme", exact: true }).click();
      await page.getByLabel(/Commentaire/).fill("Scellé 004512");
      await page.getByRole("button", { name: /Suivant|Terminer/ }).click();
    } else {
      if (vus === 1) await shot(page, "controle-pas-a-pas");
      await page.getByRole("radio", { name: "Conforme", exact: true }).click();
    }
    await expect(page.locator("h1").first()).not.toHaveText(point);
  }
  expect(vus).toBe(27);
  await expect(page.locator(".recap")).toContainText("1écart");
  await expect(page.getByText("Bruit de frottement roue avant gauche")).toBeVisible();

  await page.getByRole("button", { name: "Valider et envoyer" }).click();
  await expect(page.getByText("La signature est obligatoire.")).toBeVisible();
  await signer(page);
  await shot(page, "controle-recapitulatif");
  await page.getByRole("button", { name: "Valider et envoyer" }).click();
  await expect(page.getByRole("status")).toContainText("1 écart ajouté au plan d’actions");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Contrôle quotidien tracteur et citerne");
  await expect(page.locator(".signature")).toBeVisible();
  await shot(page, "controle-rapport");

  // L’animateur retrouve l’écart dans le plan d’actions.
  const ctx2 = await browser.newContext({ ...test.info().project.use });
  const p2 = await ctx2.newPage();
  await login(p2, "animateur");
  await p2.goto("/actions?q=Bruit+de+frottement");
  await expect(p2.getByRole("link", { name: /Freins \(GA-101-AA \+ CT-202-BB\)/ }).first()).toBeVisible();
  await ctx2.close();
});

test("stop work en deux gestes, alerte immédiate sur le tableau de bord du manager", async ({ page, browser }) => {
  await login(page, "salarie");
  await page.goto("/declarer");
  await page.getByRole("navigation", { name: "Actions terrain" }).getByRole("link", { name: /Stop work/ }).click();
  const lieu = `Quai 3 ${test.info().project.name} ${Date.now()}`;
  await page.getByLabel(/^Où/).fill(lieu);
  await page.getByLabel(/^Pourquoi/).selectOption("Fuite ou odeur de produit");
  await shot(page, "stopwork-declaration");
  await page.getByRole("button", { name: "Déclarer l’arrêt" }).click();
  await expect(page.getByRole("status")).toContainText("Arrêt déclaré");

  const ctx2 = await browser.newContext({ ...test.info().project.use });
  const p2 = await ctx2.newPage();
  await login(p2, "manager");
  const alerte = p2.locator(".stopalert", { hasText: "de travail en cours" });
  await expect(alerte).toContainText(lieu);
  await shot(p2, "tableau-de-bord-stopwork");
  // Le manager autorise la reprise.
  await alerte.getByRole("link", { name: new RegExp(lieu) }).click();
  await p2.getByLabel("Statut").selectOption("Reprise autorisée");
  await p2.getByLabel("Mesures prises avant la reprise").fill("Fuite colmatée, zone nettoyée");
  await p2.getByRole("button", { name: "Enregistrer" }).click();
  await expect(p2.getByRole("status")).toContainText("Enregistré");
  await p2.goto("/");
  await expect(alerte).not.toContainText(lieu);
  await ctx2.close();
});

test("évaluation de conduite Vivo Energy notée sur 102 points", async ({ page }) => {
  await login(page, "animateur");
  await page.goto("/controles");
  await page.getByRole("link", { name: /Évaluation pratique de conduite citerne/ }).click();
  await page.getByLabel("Personne évaluée").fill("Chauffeur stagiaire");
  await page.getByLabel("Météo").fill("Ensoleillé");
  await page.getByLabel("Lu et approuvé").check();
  await page.getByRole("button", { name: "Commencer" }).click();
  await expect(page.getByText("1 / 40")).toBeVisible();

  // Vue d’ensemble : tous les critères sur une page.
  await page.getByRole("button", { name: "Tous les points" }).click();
  const groupes = page.getByRole("radiogroup");
  await expect(groupes).toHaveCount(40);
  for (let i = 0; i < 40; i++) await groupes.nth(i).getByRole("radio").last().click();
  // Une faute de 2 points sur la distance de sécurité (4 points).
  await page.getByRole("radiogroup", { name: /distance de sécurité/ }).getByRole("radio", { name: "2", exact: true }).click();
  await shot(page, "evaluation-vue-ensemble");
  await page.getByRole("button", { name: "Terminer" }).click();
  await expect(page.locator(".recap")).toContainText("100 / 102 points");
  await expect(page.locator(".recap")).toContainText("Très bien");
  // Un motif d’élimination fait échouer, quelle que soit la note.
  await page.getByLabel("Usage du téléphone portable en conduisant").check();
  await expect(page.locator(".recap")).toContainText("Éliminé");
  await page.getByLabel("Usage du téléphone portable en conduisant").uncheck();
  await signer(page);
  await page.getByRole("button", { name: "Valider et envoyer" }).click();
  await expect(page.getByRole("status")).toContainText("Contrôle enregistré");
  await expect(page.locator(".recap")).toContainText("Très bien");
  await expect(page.locator(".recap")).toContainText("98 %");
  await shot(page, "evaluation-rapport");
});

test("créer une grille sans développement, puis la remplir", async ({ page }) => {
  await login(page, "animateur");
  await page.goto("/grilles");
  await expect(page.getByRole("link", { name: "Contrôle mensuel des équipements" })).toBeVisible();
  await page.getByRole("link", { name: "Nouvelle grille" }).click();
  const titre = `Contrôle station ${test.info().project.name} ${Date.now()}`;
  await page.getByLabel("Titre *").fill(titre);
  await page.getByLabel("Point 1", { exact: true }).fill("Aire de dépotage dégagée");
  await page.getByRole("button", { name: "Ajouter un point" }).click();
  await page.getByLabel("Point 2", { exact: true }).fill("Extincteurs de piste en place");
  await page.getByRole("button", { name: "Enregistrer la grille" }).click();
  await expect(page.getByRole("status")).toContainText("Grille enregistrée");
  await shot(page, "grille-editeur");

  await page.getByRole("link", { name: "Remplir" }).click();
  await page.getByLabel("Site *").selectOption({ label: "Station Saint-Denis Centre · Station-service" });
  await page.getByRole("button", { name: "Commencer" }).click();
  await page.getByRole("radio", { name: "Conforme", exact: true }).click();
  await expect(page.locator("h1.run-item")).toHaveText("Extincteurs de piste en place");
  await page.getByRole("radio", { name: "Conforme", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Récapitulatif" })).toBeVisible();
  await signer(page);
  await page.getByRole("button", { name: "Valider et envoyer" }).click();
  await expect(page.getByRole("status")).toContainText("Contrôle enregistré");
  await expect(page.locator(".recap")).toContainText("Conforme");
});

test("fiche d’incident élargie par un salarié, sans accès à l’administration", async ({ page }) => {
  await login(page, "salarie");
  await page.goto("/declarer");
  await page.getByRole("navigation", { name: "Actions terrain" }).getByRole("link", { name: /Fiche d’incident/ }).click();
  await expect(page.getByLabel("Analyse des causes")).toHaveCount(0);
  await page.getByLabel(/^Type/).selectOption("Déversement");
  await page.getByLabel("Heure").fill("14:30");
  await page.getByLabel("Véhicule").selectOption({ label: "CT-201-BA · Citerne" });
  await page.getByLabel(/Lieu précis/).fill(`Station ${Date.now()}`);
  await page.getByLabel("Ce qui s’est passé").fill("Débordement de 20 litres au dépotage");
  await page.getByLabel("Actions immédiates prises").fill("Absorbant, balisage, client prévenu");
  await page.getByRole("button", { name: "Envoyer la fiche d’incident" }).click();
  await expect(page.getByRole("status")).toContainText("fiche d’incident a bien été envoyée");
  await shot(page, "incident-salarie");

  for (const url of ["/grilles", "/vehicules", "/sites", "/risques"]) {
    const r = await page.goto(url);
    expect(r?.status(), url).toBe(404);
  }
});
