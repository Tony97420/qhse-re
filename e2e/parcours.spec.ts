import { test, expect } from "@playwright/test";
import { login, openNav } from "./helpers";

test("sans session, on arrive sur la connexion", async ({ page }) => {
  await page.goto("/risques");
  await expect(page).toHaveURL(/\/connexion/);
});

test("mauvais mot de passe refusé", async ({ page }) => {
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill("admin@demo.qhse.re");
  await page.getByLabel("Mot de passe").fill("faux-mot-de-passe");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.locator(".alert.error")).toContainText("incorrect");
});

test("tableau de bord de l’animateur", async ({ page }) => {
  await login(page, "animateur");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("action");
  await expect(page.getByText("jours sans accident déclaré")).toBeVisible();
  await page.screenshot({ path: `test-results/captures/tableau-de-bord-${test.info().project.name}.png`, fullPage: true });
});

test("DUER : créer un risque, le score se calcule", async ({ page }) => {
  await login(page, "animateur");
  await page.goto("/risques/nouveau");
  await page.getByLabel("Unité de travail").fill("Atelier test Playwright");
  await page.getByLabel("Danger", { exact: true }).selectOption("Bruit");
  await page.getByLabel(/^Gravité/).selectOption("4");
  await page.getByLabel(/^Probabilité/).selectOption("4");
  await expect(page.getByText("Risque critique")).toBeVisible();
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("status")).toContainText("Enregistré");
  await page.goto("/risques");
  await expect(page.getByRole("link", { name: "Atelier test Playwright" }).first()).toBeVisible();
  await page.screenshot({ path: `test-results/captures/risques-${test.info().project.name}.png`, fullPage: true });
});

test("signalement avec photo par un salarié, puis action liée par l’animateur", async ({ page, browser }) => {
  await login(page, "salarie");
  await openNav(page);
  await expect(page.getByRole("link", { name: /Évaluation des risques/ })).toHaveCount(0);
  await page.goto("/signalements/nouveau");
  const lieu = `Parking ${test.info().project.name} ${Date.now()}`;
  await page.getByLabel(/^Lieu/).fill(lieu);
  await page.getByLabel(/Ce que vous avez vu/).fill("Nid de poule profond près de l’entrée");
  await page.getByLabel("Photo").setInputFiles({
    name: "photo.png",
    mimeType: "image/png",
    buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64"),
  });
  await page.getByRole("button", { name: "Envoyer le signalement" }).click();
  await expect(page.getByRole("status")).toContainText("bien été envoyé");
  await page.screenshot({ path: `test-results/captures/signalement-salarie-${test.info().project.name}.png`, fullPage: true });

  // Le salarié n’a pas accès au DUER.
  const r = await page.goto("/risques");
  expect(r?.status()).toBe(404);

  const ctx2 = await browser.newContext({ ...test.info().project.use });
  const p2 = await ctx2.newPage();
  await login(p2, "animateur");
  await p2.goto("/signalements");
  await p2.getByRole("link", { name: lieu }).click();
  await expect(p2.getByRole("img", { name: "Photo jointe" })).toBeVisible();
  await p2.getByRole("button", { name: "Créer une action liée" }).click();
  await expect(p2).toHaveURL(/\/actions\/.+/);
  await expect(p2.getByLabel("Origine")).toHaveValue("Situation dangereuse");
  await ctx2.close();
});

test("document : code automatique et nouvelle version", async ({ page }) => {
  await login(page, "animateur");
  await page.goto("/documents/nouveau");
  await page.getByLabel(/^Type/).selectOption("Formulaire");
  await page.getByLabel(/^Processus/).selectOption("RH");
  await page.getByLabel(/^Titre/).fill("Fiche d’accueil sécurité");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/FO-RH-\d{3}/);
  await page.getByRole("button", { name: "Nouvelle version" }).click();
  await expect(page.locator("#f-version")).toHaveText("B");
  await expect(page.locator("#f-historique")).toContainText("Version A remplacée");
});

test("le manager ne peut pas supprimer", async ({ page }) => {
  await login(page, "manager");
  await page.goto("/risques");
  await page.getByRole("link", { name: "Atelier découpe" }).click();
  await expect(page.getByRole("button", { name: /Supprimer/ })).toHaveCount(0);
  await expect(page.getByLabel("Unité de travail")).toBeDisabled();
});

test("administrateur : création d’un utilisateur", async ({ page }) => {
  await login(page, "admin");
  await page.goto("/utilisateurs");
  const email = `nouveau-${Date.now()}-${test.info().project.name}@demo.qhse.re`;
  await page.getByLabel("Nom et prénom").fill("Emma Nouvelle");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Rôle", { exact: true }).selectOption("manager");
  await page.getByLabel(/Mot de passe provisoire/).fill("provisoire-123");
  await page.getByRole("button", { name: "Créer le compte" }).click();
  await expect(page.getByRole("status")).toContainText("Compte créé");
  await expect(page.getByText(email)).toBeVisible();
  await page.goto("/journal");
  await expect(page.getByText("Emma Nouvelle (manager)").first()).toBeVisible();
});

test("écran d’affichage", async ({ page }) => {
  await login(page, "manager");
  await page.goto("/affichage");
  await expect(page.locator(".screen .lead")).toBeVisible();
  await page.screenshot({ path: `test-results/captures/affichage-${test.info().project.name}.png`, fullPage: true });
});
