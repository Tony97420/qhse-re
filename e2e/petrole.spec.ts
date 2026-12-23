import { test, expect, type Page } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { login } from "./helpers";

const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/captures/${name}-${test.info().project.name}.png`, fullPage: true });

async function signer(page: Page, libelle: string) {
  const pad = page.getByRole("img", { name: `${libelle} : signez dans le cadre` });
  await pad.evaluate((el) => el.scrollIntoView({ block: "center" }));
  const b = (await pad.boundingBox())!;
  await page.mouse.move(b.x + 30, b.y + 110);
  await page.mouse.down();
  await page.mouse.move(b.x + 90, b.y + 40, { steps: 6 });
  await page.mouse.move(b.x + 200, b.y + 100, { steps: 6 });
  await page.mouse.up();
}

async function toutConforme(page: Page, attendu: number) {
  await page.getByRole("button", { name: "Tous les points" }).click();
  const oui = page.getByRole("radio", { name: "Conforme", exact: true });
  await expect(oui).toHaveCount(attendu);
  // Un clic par point, d’un seul coup : la grille la plus longue en compte plus de 70.
  await oui.evaluateAll((els) => els.forEach((el) => (el as HTMLElement).click()));
  await expect(page.getByText(`${attendu} sur ${attendu} renseignés`)).toBeVisible();
}

async function pdf(page: Page, nom: string) {
  const lien = page.getByRole("link", { name: /^Fiche .* en PDF$/ });
  const r = await page.request.get((await lien.getAttribute("href"))!);
  expect(r.status()).toBe(200);
  expect(r.headers()["content-type"]).toBe("application/pdf");
  const corps = await r.body();
  expect(corps.subarray(0, 5).toString()).toBe("%PDF-");
  writeFileSync(`test-results/captures/${nom}-${test.info().project.name}.pdf`, corps);
  return (await lien.getAttribute("href"))!;
}

test("Safe to Load : dernier chargement, signatures, PDF, puis signature du responsable", async ({ page, browser }) => {
  await login(page, "animateur");
  await page.goto("/petrole");
  await page.getByRole("link", { name: /Safe to Load/ }).first().click();
  await page.getByLabel("Tracteur").selectOption({ label: "GA-101-AA · Tracteur" });
  await expect(page.getByRole("button", { name: "Commencer" })).toBeDisabled();
  await page.getByLabel("Citerne *").selectOption({ label: "CT-201-BA · Citerne" });
  await page.getByLabel(/^Site/).selectOption({ label: "Dépôt du Port · Dépôt" });
  await page.getByLabel("Chauffeur *").fill("David Salarié");
  await page.getByRole("button", { name: "Commencer" }).click();
  await expect(page.getByText("1 / 21")).toBeVisible();
  await shot(page, "stl-point");
  await toutConforme(page, 21);

  const visibilite = page.locator(".run-list li").filter({ hasText: "Visibilté" });
  await visibilite.getByRole("radio", { name: "Non conforme" }).click();
  await visibilite.getByLabel(/Commentaire/).fill("Balai d’essuie-glace usé");
  await expect(page.getByText("20 sur 21 renseignés")).toBeVisible();
  await visibilite.getByRole("radio", { name: "Dernier chargement", exact: true }).click();
  await page.getByRole("button", { name: "Terminer" }).click();
  await expect(page.locator(".recap")).toContainText("Accepté, dernier chargement");

  await signer(page, "Signature du contrôleur");
  await page.getByRole("button", { name: "Valider et envoyer" }).click();
  await expect(page.getByText(/Signature du chauffeur : signez, ou indiquez/)).toBeVisible();
  await signer(page, "Signature du chauffeur");
  await shot(page, "stl-signatures");
  await page.getByRole("button", { name: "Valider et envoyer" }).click();
  await expect(page.getByRole("status")).toContainText("1 écart ajouté au plan d’actions");
  await expect(page.locator(".recap")).toContainText("Accepté, dernier chargement");
  const href = await pdf(page, "stl");
  // Le brouillon n’est effacé qu’une fois le contrôle reçu.
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("qhse-releve-")).length)).toBe(0);

  const section = page.locator("section").filter({ hasText: "Signature du Responsable QHSE" });
  await section.getByRole("button", { name: "Signer" }).click();
  await signer(page, "Signature du Responsable QHSE");
  await page.getByRole("button", { name: "Enregistrer la signature" }).click();
  await expect(page.getByRole("img", { name: "Signature du Responsable QHSE : Bruno Animateur" })).toBeVisible();
  await shot(page, "stl-rapport");
  await pdf(page, "stl-signe");

  // Un salarié ne voit pas les grilles de l’auditeur, ni la fiche d’un autre.
  const ctx2 = await browser.newContext({ ...test.info().project.use });
  const p2 = await ctx2.newPage();
  await login(p2, "salarie");
  await p2.goto("/controles");
  await expect(p2.getByRole("link", { name: /Contrôle quotidien tracteur et citerne/ }).first()).toBeVisible();
  await expect(p2.getByRole("link", { name: /Safe to|Audit opérationnel/ })).toHaveCount(0);
  expect((await p2.request.get(href)).status()).toBe(404);
  expect((await p2.goto("/petrole"))?.status()).toBe(404);
  await ctx2.close();
});

test("audit opérationnel v4 sur tablette, le chauffeur refuse de signer", async ({ page }) => {
  if (test.info().project.name === "desktop") await page.setViewportSize({ width: 1024, height: 768 });
  await login(page, "manager");
  await page.goto("/petrole");
  await page.getByRole("link", { name: /Audit opérationnel transport carburant/ }).first().click();
  // Un porteur citerne se contrôle seul.
  await page.getByLabel("Tracteur").selectOption({ label: "PO-301-CA · Porteur" });
  await page.getByLabel("Chauffeur *").fill("David Salarié");
  await page.getByLabel("Audit *").selectOption("inopiné");
  await page.getByRole("button", { name: "Commencer" }).click();
  await shot(page, "audit-point");
  await toutConforme(page, 40);
  const cale = page.locator(".run-list li").filter({ hasText: "cale de roue" });
  await cale.getByRole("radio", { name: "Non conforme" }).click();
  await cale.getByLabel(/Commentaire/).fill("Cale posée après le branchement");
  await shot(page, "audit-liste");
  await page.getByRole("button", { name: "Terminer" }).click();
  await signer(page, "Signature de l'auditeur");
  await page.getByLabel("Signature du Chauffeur : absente ou refusée").check();
  await page.getByLabel("Motif *").fill("Refuse de signer");
  await page.getByRole("button", { name: "Valider et envoyer" }).click();
  await expect(page.getByRole("status")).toContainText("1 écart ajouté");
  await expect(page.getByText("Non signé : Refuse de signer")).toBeVisible();
  await pdf(page, "audit");
});

test("Safe to Operate : la section F n’est demandée que pour un nouveau véhicule", async ({ page }) => {
  await login(page, "animateur");
  await page.goto("/petrole");
  await page.getByRole("link", { name: /Safe to Operate, porteur citerne/ }).first().click();
  await expect(page.getByLabel("Véhicule *").locator("option", { hasText: "Tracteur" })).toHaveCount(0);
  await page.getByLabel("Véhicule *").selectOption({ label: "PO-301-CA · Porteur" });
  await page.getByLabel("Relevé du compteur kilométrique *").fill("412350");
  await page.getByLabel("Type d’inspection *").selectOption("Nouveau véhicule ou inspection des 15 ans");
  await expect(page.getByText("73 points à vérifier")).toBeVisible();
  await page.getByLabel("Type d’inspection *").selectOption("Renouvellement (6 mois)");
  await expect(page.getByText("68 points à vérifier")).toBeVisible();
  await page.getByRole("button", { name: "Commencer" }).click();
  await toutConforme(page, 68);
  await page.getByRole("button", { name: "Terminer" }).click();
  await expect(page.locator(".recap")).toContainText("Réussi");
  await signer(page, "Signature de l’inspecteur");
  await page.getByRole("button", { name: "Valider et envoyer" }).click();
  await expect(page.getByRole("status")).toContainText("Contrôle enregistré");
  await pdf(page, "sto-porteur");
  // Le véhicule entre au calendrier des 6 mois, et la page du chauffeur ne mélange pas les deux.
  await page.getByRole("link", { name: "Contrôles pétroliers" }).last().click();
  await expect(page).toHaveURL(/\/petrole$/);
  const ligne = page.locator("section").filter({ hasText: "Calendrier Safe to Operate" }).getByRole("row", { name: /PO-301-CA/ });
  const d = new Date();
  const mois = new Date(Date.UTC(d.getFullYear(), d.getMonth() + 6, 1));
  await expect(ligne).toContainText(`${String(mois.getUTCMonth() + 1).padStart(2, "0")}/${mois.getUTCFullYear()}`);
  await expect(ligne).toContainText("Réussi");
  await shot(page, "petrole");
  await page.goto("/controles");
  await expect(page.getByText(/Safe to|Audit opérationnel/)).toHaveCount(0);
});
