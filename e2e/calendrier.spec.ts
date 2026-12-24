import { test, expect } from "@playwright/test";
import { aDemander, dernierPrevu, estFerie } from "../src/lib/calendrier-controles";

const j = (s: string) => new Date(`${s}T00:00:00Z`);
const hebdo = (s: string) => dernierPrevu("Hebdomadaire", j(s)).toISOString().slice(0, 10);
const mensuel = (s: string) => dernierPrevu("Mensuelle", j(s)).toISOString().slice(0, 10);

test("jours prévus : hebdomadaire le vendredi, mensuel le dernier jour ouvré", () => {
  test.skip(test.info().project.name !== "desktop", "Calcul sans écran");
  // Semaine ordinaire : dû le vendredi, encore réclamé le samedi et jusqu’au jeudi suivant.
  expect(hebdo("2027-01-15")).toBe("2027-01-15");
  expect(hebdo("2027-01-16")).toBe("2027-01-15");
  expect(hebdo("2027-01-21")).toBe("2027-01-15");
  // Noël 2026 tombe un vendredi : jeudi 24. Le 1er janvier aussi, mais le 31 est pris par le mensuel : mercredi 30.
  expect(hebdo("2026-12-24")).toBe("2026-12-24");
  expect(hebdo("2026-12-29")).toBe("2026-12-24");
  expect(hebdo("2026-12-31")).toBe("2026-12-30");
  expect(mensuel("2026-12-30")).toBe("2026-11-30");
  expect(mensuel("2026-12-31")).toBe("2026-12-31");
  // Vendredi 30 avril 2027, dernier jour ouvré : mensuel ce jour-là, hebdomadaire la veille.
  expect(mensuel("2027-04-30")).toBe("2027-04-30");
  expect(hebdo("2027-04-30")).toBe("2027-04-29");
  // Fin de mois un dimanche.
  expect(mensuel("2027-01-31")).toBe("2027-01-29");
});

test("jours fériés de La Réunion", () => {
  test.skip(test.info().project.name !== "desktop", "Calcul sans écran");
  for (const d of ["2026-12-20", "2027-01-01", "2027-03-29", "2027-05-06", "2027-05-17", "2028-04-17"]) expect(estFerie(j(d)), d).toBe(true);
  for (const d of ["2026-12-21", "2027-03-26", "2027-06-01"]) expect(estFerie(j(d)), d).toBe(false);
});

test("jamais plus d’un contrôle périodique le même jour", () => {
  test.skip(test.info().project.name !== "desktop", "Calcul sans écran");
  const deux = ["Hebdomadaire", "Mensuelle"] as const;
  expect(aDemander(j("2026-12-31"), [...deux])).toBe("Mensuelle");
  expect(aDemander(j("2027-01-04"), [...deux])).toBe("Hebdomadaire");
  expect(aDemander(j("2027-01-04"), ["Mensuelle"])).toBe("Mensuelle");
  // Un camion qui ne roule que le vendredi finit quand même par faire le mensuel.
  expect(aDemander(j("2027-01-08"), [...deux])).toBe("Mensuelle");
  expect(aDemander(j("2027-01-08"), [])).toBeNull();
});
