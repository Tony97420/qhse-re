import { test, expect, type Page } from "@playwright/test";
import { login } from "./helpers";

const shot = (page: Page, name: string) =>
  page.screenshot({ path: `test-results/captures/${name}-${test.info().project.name}.png`, fullPage: true });

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

test("sociétés du groupe : logo du groupe en tête du menu, filtre par société", async ({ page }) => {
  await login(page, "admin");
  await page.goto("/societes");
  await page.getByRole("link", { name: "Groupe Démo" }).click();
  await page.locator("#f-logoId").setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: PNG });
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("status")).toContainText("Enregistré");
  await expect(page.locator(".orglogo img")).toHaveAttribute("alt", "Groupe Démo");

  await page.goto("/vehicules");
  await expect(page.getByRole("link", { name: "GR-401-LD" })).toBeVisible();
  await page.getByLabel("Société").selectOption({ label: "Transports Démo" });
  await page.getByRole("button", { name: "Filtrer" }).click();
  await expect(page.getByRole("link", { name: "GA-101-AA" })).toBeVisible();
  await expect(page.getByRole("link", { name: "GR-401-LD" })).toHaveCount(0);
  await shot(page, "vehicules-societe");
});

test("échéances du parc : alerte, action créée pour un retard, liste sur la fiche véhicule", async ({ page }) => {
  await login(page, "animateur");
  // Le tableau de bord fait entrer les retards récents au plan d’actions.
  await expect(page.getByText(/échéances du parc sous 30 jours/)).toBeVisible();
  await page.goto("/actions?vue=toutes&q=limiteur");
  await expect(page.getByRole("link", { name: "Réaliser : Contrôle du limiteur de vitesse (GA-101-AA)" })).toHaveCount(1);

  await page.goto("/echeances");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Échéances du parc");
  await shot(page, "echeances");
  await page.goto("/vehicules");
  await page.getByRole("link", { name: "GA-101-AA" }).click();
  await expect(page.getByRole("heading", { name: "Échéances" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Visite technique" })).toBeVisible();
});

test("nouvelle action : catégorie et responsable choisis dans des listes", async ({ page }) => {
  await login(page, "animateur");
  await page.goto("/personnes");
  await expect(page.getByRole("link", { name: "Émilie Atelier" })).toBeVisible();
  await page.goto("/actions/nouveau");
  const titre = `Purger le réservoir ${test.info().project.name} ${Date.now()}`;
  await page.locator("#f-titre").fill(titre);
  await page.getByLabel(/^Catégorie/).selectOption("Contrôle véhicule");
  // Annuaire et comptes de l’entreprise dans la même liste.
  const resp = page.getByLabel("Responsable", { exact: true });
  await expect(resp.locator("option", { hasText: "Émilie Atelier" })).toHaveCount(1);
  await expect(resp.locator("option", { hasText: "Chloé Manager" })).toHaveCount(1);
  await resp.selectOption("Émilie Atelier");
  await shot(page, "action-nouvelle");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("status")).toContainText("Enregistré");
  // Sans constat choisi, un constat de cette catégorie est créé et rattaché.
  await expect(page.getByLabel(/^Catégorie/)).toHaveValue("Contrôle véhicule");
  await expect(page.getByLabel("Responsable", { exact: true })).toHaveValue("Émilie Atelier");
  await expect(page.locator("#f-constatId")).not.toHaveValue("");
});
