import { test, expect, type Page } from "@playwright/test";
import { login, openNav } from "./helpers";

const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/captures/${name}-${test.info().project.name}.png`, fullPage: true });

async function verifier(page: Page, destination: string) {
  await page.getByLabel("Destination").selectOption({ label: destination });
  await page.getByLabel("Jour").selectOption("demain");
  await page.getByLabel("Heure de départ").fill("06:30");
  await page.getByRole("button", { name: "Vérifier le trajet" }).click();
}

test("le chauffeur vérifie son itinéraire et la météo, puis le confirme", async ({ page }) => {
  await login(page, "salarie");
  await openNav(page);
  await page.getByRole("navigation", { name: "Navigation principale" }).getByRole("link", { name: "Avant le départ" }).click();
  await page.getByRole("link", { name: "Vérifier un autre trajet" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Itinéraire et météo");
  await expect(page.getByLabel("Départ", { exact: true }).locator("option:checked")).toHaveText("Dépôt du Port");

  await verifier(page, "Saint-Pierre");
  await expect(page.getByText("62 km, 58 min en voiture")).toBeVisible();
  await expect(page.getByText("Par N1, Route des Tamarins")).toBeVisible();
  await expect(page.getByText("Orage prévu : Saint-Pierre")).toBeVisible();
  await expect(page.getByText("Forte pluie : Saint-Pierre")).toBeVisible();
  await expect(page.getByText("06:30", { exact: true })).toBeVisible();
  await expect(page.getByText("07:28", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Waze" })).toHaveAttribute("href", /ll=-21\.33930,55\.47810/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await shot(page, "trajet-orage");

  await page.getByRole("button", { name: "J’ai vérifié mon trajet" }).click();
  await expect(page.getByText("Vérification enregistrée")).toBeVisible();

  await page.context().clearCookies();
  await login(page, "animateur");
  await page.goto("/journal");
  await expect(page.getByText(/Dépôt du Port → Saint-Pierre, départ .* à 06:30 · Orage prévu/).first()).toBeVisible();
});

test("vigilance jaune sur les zones traversées, même si la prévision est calme", async ({ page }) => {
  await login(page, "salarie");
  await page.goto("/trajet");
  await verifier(page, "Station Saint-Denis Centre");
  await expect(page.getByText("Vigilance jaune Météo-France : Nord", { exact: true })).toBeVisible();
  await expect(page.getByText("Fortes pluies et orages.")).toBeVisible();
  await expect(page.getByText("ni orage, ni pluie marquée")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Google Maps" })).toHaveAttribute("href", /destination=-20\.88230,55\.45040/);
  await shot(page, "trajet-vigilance");
});

test("aucune alerte dans l’Ouest, resté en vert", async ({ page }) => {
  await login(page, "salarie");
  await page.goto("/trajet");
  await verifier(page, "Saint-Paul");
  await expect(page.getByText("Pas de vigilance Météo-France")).toBeVisible();
  await expect(page.getByText(/Vigilance jaune/)).toHaveCount(0);
});

test("une panne de service est dite clairement", async ({ page }) => {
  await login(page, "salarie");
  await page.goto("/trajet");
  await verifier(page, "Cilaos");
  await expect(page.getByText("L’itinéraire n’a pas pu être calculé")).toBeVisible();
  await verifier(page, "Saint-Joseph");
  await expect(page.getByText("La météo manque sur une partie du trajet")).toBeVisible();
  await expect(page.getByText("ni orage, ni pluie marquée")).toHaveCount(0);
  await expect(page.getByLabel("Destination")).toHaveCount(1);
  await shot(page, "trajet-panne");
});
