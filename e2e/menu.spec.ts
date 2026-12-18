import { test, expect, type Page } from "@playwright/test";
import { login, openNav } from "./helpers";

// On attend la fin de l’animation du menu (220 ms) avant la capture.
const shot = async (page: Page, name: string) =>
  (await page.waitForTimeout(350), page).screenshot({ path: `test-results/captures/${name}-${test.info().project.name}.png`, fullPage: false });

test("menu en cinq entrées et onglets de rubrique", async ({ page }) => {
  await login(page, "animateur");
  await openNav(page);
  const nav = page.getByRole("navigation", { name: "Navigation principale" });
  const liens = (await nav.getByRole("link").allTextContents()).map((t) => t.replace(/\d+$/, "").trim()).filter((t) => t !== "QHSE.RE");
  expect(liens).toEqual(["Déclarer", "Accueil", "Suivre", "Conformité", "Ressources", "Réglages"]);
  await shot(page, "menu");

  await nav.getByRole("link", { name: /^Suivre/ }).click();
  await expect(page).toHaveURL(/\/actions$/);
  const onglets = page.getByRole("navigation", { name: "Rubrique Suivre" });
  await expect(onglets.getByRole("link", { name: /Plan d’actions/ })).toHaveAttribute("aria-current", "page");
  await onglets.getByRole("link", { name: /^Constats/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Constats");
  await expect(onglets.getByRole("link", { name: /^Constats/ })).toHaveAttribute("aria-current", "page");

  await page.goto("/vehicules");
  await expect(page.getByRole("navigation", { name: "Rubrique Ressources" }).getByRole("link", { name: "Flotte" })).toHaveAttribute("aria-current", "page");
  await shot(page, "onglets-ressources");
});

test("le salarié : Déclarer, puis retrouver sa déclaration", async ({ page }) => {
  await login(page, "salarie");
  await openNav(page);
  const nav = page.getByRole("navigation", { name: "Navigation principale" });
  await expect(nav.getByRole("link", { name: "Mes déclarations" })).toBeVisible();
  await expect(nav.getByRole("link", { name: /^Suivre/ })).toHaveCount(0);
  await nav.getByRole("link", { name: "Déclarer" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Déclarer");
  await shot(page, "declarer");
  await page.getByRole("link", { name: /Demande d’intervention/ }).click();
  const desc = `Rétroviseur cassé ${test.info().project.name} ${Date.now()}`;
  await page.getByLabel(/^Urgence/).selectOption("Moyenne");
  await page.getByLabel(/^Problème rencontré/).fill(desc);
  await page.getByLabel(/^Où se trouve/).fill("Dépôt");
  await page.getByRole("button", { name: "Envoyer la demande" }).click();
  await expect(page.getByRole("status")).toContainText("bien été envoyée");
  await page.goto("/mes-declarations");
  await expect(page.getByRole("link", { name: desc })).toBeVisible();
  await shot(page, "mes-declarations");
});
