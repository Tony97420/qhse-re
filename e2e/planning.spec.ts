import { test, expect, type Page } from "@playwright/test";
import ExcelJS from "exceljs";
import { login, openNav } from "./helpers";
import { associer, correspond } from "../src/lib/planning-noms";

const shot = async (page: Page, name: string) =>
  (await page.waitForTimeout(300), page).screenshot({ path: `test-results/captures/${name}-${test.info().project.name}.png`, fullPage: true });

/** Une date propre à chaque passage : les plannings ne se mélangent pas. */
const jour = (n: number) => new Date(Date.now() + 4 * 3600_000 + n * 86_400_000).toISOString().slice(0, 10);
const fr = (iso: string) => iso.split("-").reverse().join("-");

/** Classeur fictif à la forme des plannings réels : titres fusionnés, deux postes, congés, bloc sur plusieurs lignes. */
async function classeur(date: string, options: { mission?: string } = {}) {
  const wb = new ExcelJS.Workbook();
  const adr = wb.addWorksheet("ADR");
  adr.addRows([
    [`JOUR\n${fr(date)}`, "MATIERES DANGEREUSES"], [],
    ["LOGISTIQUE", null, "BUREAU", null, "SERVICE LOGISTIQUE", null, "MAT = BUREAUNOM\nAPM = BUREAUNOM"],
    ["CARBURANT", 1, "SEMI-CITERNE", null, "TRACTEUR ", "CITERNE", "MATIN  /  APM"],
    [null, "CHGT EN 1", options.mission ?? "MAT = STATION NORD\nAPM = STATION SUD", "2+1", "ZZ 101 AA", "ZZ 201 BA", "SALARIE D/EXEMPLE"],
    [null, "DEPT 07H30", "MAT = STATION EST", 2, "ZZ 102 AB", "ZZ 202 BB", "FICTIF"],
    ["CHAUFFEUR NON DISPONIBLE", null, "Mr. MALADIF EN ARRET DE TRAVAIL"],
  ]);
  adr.mergeCells("A4:A6");
  const brut = wb.addWorksheet("CONTENEUR");
  brut.addRows([
    [`JOUR ${fr(date)}`, "CONTENEUR"], [],
    ["PLATEAU", 2, "SEMI PLATEAU", null, "ZZ 301 CA", "X", "DUPONT", "CLIENT A"],
    [null, null, null, "ABSENTNOM = CP", "ZZ 302 CB", "X", null, "CLIENT B"],
    [null, null, null, "GARAGE", "ZZ 303 CC"],
  ]);
  brut.mergeCells("A3:A5");
  const tp = wb.addWorksheet("TP");
  tp.addRows([
    [`JOUR ${fr(date)}`, "TP"], [],
    ["LEVAGE", "1\n1", "GRUE\nPILOTE", "7H00", "JOURNEE", "ZZ 401 DA\nZZ 402 DB", "\nZZ 403 DC", "GRUTIER\nPILOTE", "OK"],
    [null, null, "TRANSFERT DE CUVES"],
  ]);
  tp.mergeCells("A3:A4");
  const recap = wb.addWorksheet("RECAP DISPO");
  recap.addRows([["RECAP CONGES"], [], ["ARRET MALADIE", "AM", "DEPUIS LE 01/02/2026", null, null, "SECRETNOM"]]);
  return { name: `planning ${fr(date)}.xlsx`, mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: Buffer.from(await wb.xlsx.writeBuffer()) };
}

test("les noms du planning se relient aux comptes sans confondre les homonymes", () => {
  expect(correspond("PAYET.L", "Payet Lucas")).toBe(true);
  expect(correspond("Mme. MÂRTIN", "Martin Anne")).toBe(true);
  expect(correspond("DUPOND RC", "Dupond René Claude")).toBe(true);
  expect(correspond("PAYET D", "Payet Lucas")).toBe(false);
  expect(correspond("L", "Payet Lucas")).toBe(false);
  const comptes = [{ userId: "1", nom: "Payet Lucas", detail: "" }];
  expect(associer("PAYET", comptes, ["Lucas Payet"], {})).toEqual({ userId: "1", etat: "trouve" });
  // Un homonyme de l’annuaire, même sans compte, empêche le choix automatique.
  expect(associer("PAYET", comptes, ["PAYET Denis"], {}).etat).toBe("plusieurs");
  expect(associer("PAYET", comptes, ["PAYET Denis"], { payet: "1" }).userId).toBe("1");
});

test("le logisticien importe un Excel, le chauffeur voit seulement ses tournées", async ({ page, browser }) => {
  const mobile = test.info().project.name === "mobile";
  const date = jour(mobile ? 4 : 3);
  await login(page, "logisticien");
  await openNav(page);
  await page.getByRole("link", { name: "Planning", exact: true }).click();
  await page.getByRole("link", { name: "Importer un Excel" }).click();

  // Le fichier reste sur l’appareil : rien de son contenu ne part avant l’enregistrement.
  const envois: string[] = [];
  page.on("request", (r) => { if (r.method() === "POST") envois.push(r.postData() ?? ""); });
  await page.locator("input[type=file]").setInputFiles(await classeur(date));
  await expect(page.getByLabel(/^Date du planning/)).toHaveValue(date);
  await expect(page.getByRole("status")).toContainText("RECAP DISPO");
  expect(envois).toHaveLength(0);
  await expect(page.getByRole("row", { name: /ZZ-101-AA/ })).toHaveCount(2);
  await expect(page.getByRole("row", { name: /ZZ-302-CB/ })).toContainText("SEMI PLATEAU");
  await expect(page.getByRole("row", { name: /DUPONT/ })).toContainText("CLIENT A");
  await expect(page.getByRole("row", { name: /ZZ-303-CC/ })).toHaveCount(0);
  await expect(page.getByRole("row", { name: /ZZ-402-DB/ })).toContainText("TRANSFERT DE CUVES");
  await expect(page.locator("main")).not.toContainText(/MALADIF|SECRETNOM|ABSENTNOM|BUREAUNOM/);
  await expect(page.getByLabel("SALARIE D", { exact: true })).toHaveValue(/.+/);
  await expect(page.getByLabel("FICTIF", { exact: true })).toHaveValue("");
  await shot(page, "planning-import");
  await page.getByRole("button", { name: /^Enregistrer 7 lignes/ }).click();
  await expect(page.getByRole("status")).toContainText("Planning importé");
  expect(envois.join()).not.toMatch(/MALADIF|SECRETNOM|ABSENTNOM/);
  await expect(page.getByRole("row", { name: /FICTIF/ })).toContainText("07:30");
  await shot(page, "planning-jour");

  const ctx2 = await browser.newContext({ ...test.info().project.use });
  const p2 = await ctx2.newPage();
  await login(p2, "salarie");
  await openNav(p2);
  await p2.getByRole("link", { name: "Mon planning" }).click();
  const carte = p2.locator(".tournees li", { hasText: "ZZ-101-AA" });
  await expect(carte.first()).toContainText("STATION NORD");
  await expect(carte.first()).toContainText("EXEMPLE (après-midi)");
  await expect(p2.locator("main")).not.toContainText("FICTIF");
  await shot(p2, "planning-chauffeur");
  expect((await p2.goto("/planning/importer"))?.status()).toBe(404);
  expect((await p2.goto("/planning/nouveau"))?.status()).toBe(404);

  // Un nouvel import du même onglet remplace ses lignes, sans toucher aux ajouts manuels.
  await page.goto(`/planning/nouveau?jour=${date}`);
  await page.getByLabel(/^Activité/).fill("Dépannage");
  await page.getByLabel(/^Compte du salarié/).selectOption({ label: "David Salarié" });
  await page.getByLabel("Véhicule", { exact: true }).fill("zz501ea");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("row", { name: /ZZ-501-EA/ })).toContainText("David Salarié");
  await page.goto("/planning/importer");
  await page.locator("input[type=file]").setInputFiles(await classeur(date, { mission: "MAT = STATION OUEST" }));
  await page.getByRole("button", { name: /^Enregistrer 7 lignes/ }).click();
  await expect(page.getByRole("status")).toContainText("Planning importé");
  await expect(page.getByText("STATION NORD")).toHaveCount(0);
  await expect(page.getByRole("row", { name: /ZZ-101-AA/ })).toHaveCount(2);
  await expect(page.getByRole("row", { name: /ZZ-501-EA/ })).toHaveCount(1);

  // Affecter quelqu’un à un véhicule sans chauffeur, puis supprimer.
  await page.getByRole("row", { name: /ZZ-302-CB/ }).getByRole("link", { name: "Sans chauffeur" }).click();
  await page.getByLabel(/^Compte du salarié/).selectOption({ label: "David Salarié" });
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("row", { name: /ZZ-302-CB/ })).toContainText("David Salarié");
  await p2.goto("/planning");
  await expect(p2.locator(".tournees li", { hasText: "ZZ-302-CB" })).toHaveCount(1);
  await page.getByRole("button", { name: "Supprimer ce planning" }).click();
  await page.getByRole("button", { name: "Supprimer les 8 lignes" }).click();
  await expect(page.getByText("Aucun planning pour ce jour")).toBeVisible();
  await p2.reload();
  await expect(p2.locator(".tournees li", { hasText: "ZZ-302-CB" })).toHaveCount(0);
  await ctx2.close();
});

test("le chauffeur trouve sa tournée du jour dans son planning, pas à l’accueil ; le logisticien garde un accès de terrain", async ({ page }) => {
  await login(page, "salarie");
  await expect(page.locator(".tournees")).toHaveCount(0);
  await openNav(page);
  await page.getByRole("link", { name: "Mon planning" }).click();
  await expect(page.locator(".tournees li").first()).toContainText("GA-101-AA");
  await shot(page, "planning-accueil");
  await page.context().clearCookies();
  await login(page, "logisticien");
  expect((await page.goto("/journal"))?.status()).toBe(404);
  expect((await page.goto("/diffusions/nouveau"))?.status()).toBe(404);
  expect((await page.goto("/signalements/nouveau"))?.status()).toBe(200);
});
