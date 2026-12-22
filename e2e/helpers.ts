import { expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

export const PASSWORD = "demo-qhse-2026";
export const ROLES = ["admin", "animateur", "manager", "logisticien", "salarie"] as const;
export type Who = (typeof ROLES)[number];
export const statePath = (who: Who) => `e2e/.auth/${who}.json`;

/** Réutilise la session ouverte une fois dans global-setup (la connexion est limitée en fréquence). */
export async function login(page: Page, who: Who) {
  const state = JSON.parse(readFileSync(statePath(who), "utf8"));
  await page.context().addCookies(state.cookies);
  await page.goto("/");
  await expect(page).toHaveURL(/\/$/);
}

export async function openNav(page: Page) {
  const menu = page.getByRole("button", { name: "Ouvrir le menu" });
  if (await menu.isVisible()) await menu.click();
}
