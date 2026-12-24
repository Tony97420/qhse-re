import { test, expect, type Page } from "@playwright/test";
import { login } from "./helpers";

const shot = (page: Page, name: string) =>
  page.screenshot({ path: `test-results/captures/${name}-${test.info().project.name}.png`, fullPage: true });

test("plan d’actions : vues, filtres, indicateurs et export EN-QUA 011", async ({ page }) => {
  await login(page, "animateur");
  await page.goto("/actions");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Plan d’actions");
  await expect(page.getByRole("navigation", { name: "Vues du plan d’actions" })).toBeVisible();
  await shot(page, "plan-actions");

  // L’action clôturée du constat d’exemple attend sa vérification d’efficacité.
  await page.getByRole("navigation", { name: "Vues du plan d’actions" }).getByRole("link", { name: /Efficacité à vérifier/ }).click();
  await expect(page.getByRole("link", { name: "Rappeler la séquence de fermeture des vannes aux conducteurs" })).toBeVisible();

  // Filtre par catégorie (colonne H).
  await page.goto("/actions?vue=toutes&categorie=Fiche+incident");
  await expect(page.getByRole("link", { name: "Afficher le mode opératoire de dépotage dans chaque cabine" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Faire vérifier et plomber/ })).toHaveCount(0);

  const r = await page.request.get("/api/plan-actions/export?vue=toutes");
  expect(r.status()).toBe(200);
  expect(r.headers()["content-type"]).toContain("spreadsheetml");
  expect((await r.body()).subarray(0, 2).toString()).toBe("PK");
});

test("constat coté, action ajoutée puis clôturée : le constat se clôture", async ({ page }) => {
  await login(page, "animateur");
  await page.goto("/constats/nouveau");
  const desc = `Flexible fissuré ${test.info().project.name} ${Date.now()}`;
  await page.getByLabel(/^Catégorie/).selectOption("Safe To Load");
  await page.getByLabel("Description des faits").fill(desc);
  await page.getByLabel(/^Gravité potentielle/).selectOption("3");
  await page.getByLabel(/^Probabilité/).selectOption("2");
  await expect(page.locator(".riskcalc")).toContainText("6");
  await page.getByRole("checkbox", { name: "Environnement" }).check();
  await shot(page, "constat-nouveau");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Constat \d{4}-\d{4} · Safe To Load$/);
  await expect(page.getByRole("checkbox", { name: "Environnement" })).toBeChecked();

  await page.getByRole("button", { name: "Ajouter une action" }).click();
  await expect(page).toHaveURL(/\/actions\/.+/);
  await expect(page.getByLabel("Origine")).toHaveValue("Contrôle");
  await expect(page.getByRole("link", { name: /Safe To Load/ })).toBeVisible();
  await page.locator("#f-titre").fill(`Remplacer le flexible ${desc}`);
  // Nom hors annuaire : « Autre nom… » passe en saisie libre.
  await page.getByLabel("Responsable", { exact: true }).selectOption("Autre nom…");
  await page.getByLabel("Responsable", { exact: true }).fill("Atelier");
  await page.getByLabel("État").selectOption("Clôturée");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("status")).toContainText("Enregistré");
  // Date de clôture et date de vérification d’efficacité remplies seules.
  await expect(page.getByLabel(/^Date de clôture/)).not.toHaveValue("");
  await expect(page.getByLabel(/^Vérification de l’efficacité prévue/)).not.toHaveValue("");
  await expect(page.getByLabel("Clôturée par")).toHaveValue("Bruno Animateur");

  await page.getByRole("link", { name: /Safe To Load/ }).click();
  await expect(page.getByLabel("Statut")).toHaveValue("Clôturé");
  await expect(page.locator(".feed")).toContainText("Remplacer le flexible");
});

test("un stop work entre seul au registre des constats", async ({ page, browser }) => {
  await login(page, "salarie");
  await page.goto("/declarer");
  await page.getByRole("navigation", { name: "Actions terrain" }).getByRole("link", { name: /Stop work/ }).click();
  const lieu = `Dépotage ${test.info().project.name} ${Date.now()}`;
  await page.getByLabel(/^Où/).fill(lieu);
  await page.getByLabel(/^Pourquoi/).selectOption("Consignes non respectées");
  await page.getByRole("button", { name: "Déclarer l’arrêt" }).click();
  await expect(page.getByRole("status")).toContainText("Arrêt déclaré");
  // Le salarié n’a accès ni au plan d’actions ni à la veille.
  expect((await page.goto("/actions"))?.status()).toBe(404);
  expect((await page.goto("/exigences"))?.status()).toBe(404);

  const ctx2 = await browser.newContext({ ...test.info().project.use });
  const p2 = await ctx2.newPage();
  await login(p2, "manager");
  await p2.goto(`/constats?q=${encodeURIComponent(lieu)}`);
  await p2.locator("table a.rowlink").first().click();
  await expect(p2.getByRole("heading", { level: 1 })).toContainText("Stop work");
  await expect(p2.getByLabel("Lieu", { exact: true })).toHaveValue(lieu);
  await expect(p2.getByRole("link", { name: "arrêt de travail" })).toBeVisible();
  await ctx2.close();
});

test("veille réglementaire : registre, vues et évaluation", async ({ page }) => {
  await login(page, "animateur");
  await page.goto("/exigences");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Veille réglementaire");
  await expect(page.getByRole("heading", { name: "Veille automatique Légifrance" })).toBeVisible();
  await expect(page.getByText(/arrêté TMD/).first()).toBeVisible();
  await shot(page, "veille");
  await page.getByRole("navigation", { name: "Vues de la veille" }).getByRole("link", { name: /Non conformes/ }).click();
  await page.getByRole("link", { name: /document unique/ }).click();
  await expect(page.getByLabel("Conformité", { exact: true })).toHaveValue("Partiellement conforme");
  await expect(page.getByRole("button", { name: "Créer une action liée" })).toBeVisible();
  await shot(page, "exigence");
});
