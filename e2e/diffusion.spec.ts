import { test, expect, type Page } from "@playwright/test";
import { login, openNav } from "./helpers";

const shot = async (page: Page, name: string) =>
  (await page.waitForTimeout(300), page).screenshot({ path: `test-results/captures/${name}-${test.info().project.name}.png`, fullPage: true });

const pdf = (texte: string) => Buffer.from(`%PDF-1.4\n% ${texte}\n%%EOF`);
/** Plus de 1 Mo : au-delà de la limite par défaut de Next.js pour un formulaire. */
const lourd = Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(3 * 1024 * 1024, 32), Buffer.from("\n%%EOF")]);

async function ouvrir(page: Page, nom: string) {
  const lien = page.getByRole("link", { name: nom });
  const r = await page.request.get((await lien.getAttribute("href"))!);
  await lien.evaluate((a) => { a.removeAttribute("target"); a.addEventListener("click", (e) => e.preventDefault()); });
  await lien.click();
  return r;
}

test("un manager envoie un protocole, le chauffeur l’ouvre puis confirme", async ({ page, browser }) => {
  const titre = `Protocole dépôt ${test.info().project.name} ${Date.now()}`;
  await login(page, "manager");
  await page.goto("/diffusions");
  await page.getByRole("link", { name: "Envoyer un document" }).click();
  await page.locator("input[type=file]").setInputFiles([
    { name: "protocole.pdf", mimeType: "application/pdf", buffer: lourd },
    { name: "plan-acces.pdf", mimeType: "application/pdf", buffer: pdf("plan") },
    { name: "demande.msg", mimeType: "", buffer: Buffer.from("courriel") },
  ]);
  await expect(page.getByText(/Un e-mail ne s’ouvre pas/)).toBeVisible();
  await page.getByRole("button", { name: "Retirer demande.msg" }).click();
  await page.getByLabel(/^Titre/).fill(titre);
  await page.getByLabel(/^Catégorie/).selectOption("Protocole de sécurité");
  await page.getByLabel(/^Message/).fill("Grutage de trois cuves. Passerelles livrées en colis.");

  // Sans destinataire : refus, et la saisie reste.
  await page.getByRole("button", { name: "Envoyer", exact: true }).click();
  await expect(page.locator(".alert.error")).toContainText("au moins une personne");
  await expect(page.getByLabel(/^Titre/)).toHaveValue(titre);
  await expect(page.getByText("plan-acces.pdf")).toBeVisible();

  await page.getByLabel("Rechercher une personne").fill("citerne");
  await page.getByLabel(/^David Salarié/).check();
  await page.getByLabel("Rechercher une personne").fill("");
  await expect(page.getByText(/^1 sur/)).toBeVisible();
  await shot(page, "diffusion-envoi");
  await page.getByRole("button", { name: "Envoyer", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Document envoyé");
  await expect(page.getByRole("heading", { name: "Lecture confirmée : 0 sur 1" })).toBeVisible();
  const url = page.url().split("?")[0];

  const ctx2 = await browser.newContext({ ...test.info().project.use });
  const p2 = await ctx2.newPage();
  await login(p2, "salarie");
  await p2.goto("/diffusions");
  await expect(p2.getByRole("heading", { level: 2, name: /à lire/ })).toBeVisible();
  await shot(p2, "diffusion-accueil-salarie");
  await p2.getByRole("link", { name: new RegExp(titre) }).click();
  const confirmer = p2.getByRole("button", { name: "J’ai lu et compris" });
  await expect(confirmer).toBeDisabled();
  const r = await ouvrir(p2, "protocole.pdf");
  expect(r.headers()["content-type"]).toBe("application/pdf");
  expect((await r.body()).length).toBe(lourd.length);
  await expect(confirmer).toBeDisabled();
  await shot(p2, "diffusion-lecture");
  await ouvrir(p2, "plan-acces.pdf");
  await confirmer.click();
  await expect(p2.getByRole("status")).toContainText("Vous avez confirmé la lecture");
  await openNav(p2);
  await p2.getByRole("link", { name: /^Documents à lire/ }).first().click();
  await expect(p2.getByRole("heading", { name: "Déjà lus" })).toBeVisible();
  await expect(p2.locator(".feed").getByRole("link", { name: titre })).toBeVisible();
  // Le suivi est réservé aux responsables.
  await expect(p2.getByRole("link", { name: "Envoyer un document" })).toHaveCount(0);
  expect((await p2.goto("/diffusions/nouveau"))?.status()).toBe(404);

  await page.goto(url);
  await expect(page.getByRole("heading", { name: "Lecture confirmée : 1 sur 1" })).toBeVisible();
  await expect(page.getByRole("row", { name: /David Salarié/ }).getByText("Lu", { exact: true })).toBeVisible();
  await shot(page, "diffusion-suivi");

  // Retrait : le salarié ne voit plus ni l’envoi ni les fichiers, la preuve reste.
  const fichier = (await page.getByRole("link", { name: "protocole.pdf" }).getAttribute("href"))!.split("?")[0];
  expect((await p2.request.get(fichier)).status()).toBe(200);
  await page.getByRole("button", { name: "Retirer l’envoi" }).click();
  await page.getByRole("button", { name: "Confirmer le retrait" }).click();
  await expect(page.getByText("Cet envoi est retiré")).toBeVisible();
  await expect(page.getByRole("row", { name: /David Salarié/ }).getByText("Lu", { exact: true })).toBeVisible();
  expect((await p2.goto(url))?.status()).toBe(404);
  expect((await p2.request.get(fichier)).status()).toBe(404);
  await ctx2.close();
});

test("un salarié non destinataire n’accède ni à l’envoi ni au fichier ; ajout ensuite", async ({ page, browser }) => {
  const titre = `Note manager ${test.info().project.name} ${Date.now()}`;
  await login(page, "animateur");
  await page.goto("/diffusions/nouveau");
  await page.locator("input[type=file]").setInputFiles({ name: "note.docx", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", buffer: Buffer.from("PK") });
  await page.getByLabel(/^Titre/).fill(titre);
  await page.getByLabel(/^Catégorie/).selectOption("Note de service");
  await page.getByLabel(/^Chloé Manager/).check();
  await page.getByRole("button", { name: "Envoyer", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Document envoyé");
  const url = page.url().split("?")[0];
  const fichier = (await page.getByRole("link", { name: "note.docx" }).getAttribute("href"))!;

  const ctx2 = await browser.newContext({ ...test.info().project.use });
  const p2 = await ctx2.newPage();
  await login(p2, "salarie");
  expect((await p2.goto(url))?.status()).toBe(404);
  expect((await p2.request.get(fichier)).status()).toBe(404);

  await page.getByText("Ajouter des destinataires").click();
  await page.getByLabel(/^David Salarié/).check();
  await page.getByRole("button", { name: "Envoyer à ces personnes" }).click();
  await expect(page.getByRole("heading", { name: "Lecture confirmée : 0 sur 2" })).toBeVisible();
  expect((await p2.goto(url))?.status()).toBe(200);
  const r = await p2.request.get(fichier);
  expect(r.headers()["content-disposition"]).toContain("attachment");
  await page.reload();
  await expect(page.getByRole("row", { name: /David Salarié/ }).getByText("Ouvert, non confirmé")).toBeVisible();
  await expect(page.getByRole("row", { name: /Chloé Manager/ }).getByText("Pas ouvert")).toBeVisible();
  await ctx2.close();
});

test("un document qualité diffusé s’envoie depuis sa fiche", async ({ page }) => {
  await login(page, "animateur");
  await page.goto("/documents/nouveau");
  const titre = `Consigne ${test.info().project.name} ${Date.now()}`;
  await page.getByLabel(/^Type/).selectOption("Instruction");
  await page.getByLabel(/^Processus/).selectOption("QHSE");
  await page.getByLabel(/^Titre/).fill(titre);
  await page.locator("#f-fichierId").setInputFiles({ name: "consigne.pdf", mimeType: "application/pdf", buffer: pdf("consigne") });
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("status")).toContainText("Enregistré");
  await expect(page.getByRole("link", { name: "Envoyer aux salariés" })).toHaveCount(0);
  await page.getByLabel(/^Statut/).selectOption("Diffusé");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await page.getByRole("link", { name: "Envoyer aux salariés" }).click();
  await expect(page.getByLabel(/^Titre/)).toHaveValue(new RegExp(titre));
  await page.getByLabel(/^Catégorie/).selectOption("Mode opératoire");
  await page.getByLabel(/^Tout le monde/).check();
  await page.getByRole("button", { name: "Envoyer", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Document envoyé");
  await expect(page.getByRole("link", { name: "consigne.pdf" })).toBeVisible();
});

test("chaque destinataire est prévenu par e-mail ; un échec se voit et se renvoie", async ({ page }) => {
  type Email = { a: string; brut: string };
  const titre = `Alerte ${test.info().project.name} ${Date.now()}`;
  const recus = async () => ((await (await page.request.get("http://localhost:3999/emails")).json()) as Email[]).filter((e) => e.brut.includes(titre));
  await login(page, "animateur");
  await page.goto("/diffusions/nouveau");
  await expect(page.getByText(/reçoit un e-mail/)).toBeVisible();
  await page.locator("input[type=file]").setInputFiles({ name: "note.pdf", mimeType: "application/pdf", buffer: pdf("note") });
  await page.getByLabel(/^Titre/).fill(titre);
  await page.getByLabel(/^Catégorie/).selectOption("Note de service");
  await page.getByLabel(/^David Salarié/).check();
  await page.getByLabel(/^Alice Admin/).check();
  await page.getByRole("button", { name: "Envoyer", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("prévenu par e-mail");
  const id = page.url().match(/diffusions\/(\w+)/)![1];

  await expect.poll(async () => (await recus()).map((e) => e.a)).toEqual(["salarie@demo.qhse.re"]);
  // Le lien mène à l’envoi ; le fichier n’est pas joint.
  const brut = (await recus())[0].brut.replace(/=\n/g, "");
  expect(brut).toContain(`/diffusions/${id}`);
  expect(brut).not.toContain("note.pdf");

  // L’adresse de l’administratrice est refusée par le serveur de test.
  const alice = page.getByRole("row", { name: /Alice Admin/ });
  await expect(async () => { await page.reload(); await expect(alice.getByText("Adresse refusée")).toBeVisible({ timeout: 500 }); }).toPass();
  await shot(page, "diffusion-email");
  await page.getByRole("button", { name: "Envoyer l’e-mail à la personne non prévenue" }).click();
  await expect(page.getByRole("status")).toContainText("Envoi des e-mails terminé");
  // Personne n’est prévenu deux fois.
  expect(await recus()).toHaveLength(1);
});
