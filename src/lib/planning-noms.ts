// Rapproche les noms du planning (souvent un nom de famille seul) des comptes de l’application.

const normal = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\b(m|mr|mme|mlle)\.?\s+/g, " ").replace(/['’]/g, "");

export const cleNom = (s: string) => normal(s).split(/[^a-z0-9]+/).filter(Boolean).join(" ");

/** « PAYET.L » correspond à « Payet Lucas » : un mot entier au moins, les autres entiers ou en initiales. */
export function correspond(ecrit: string, complet: string) {
  const reste = cleNom(complet).split(" ").filter(Boolean);
  const initiales: string[] = [];
  let entiers = 0;
  for (const mot of cleNom(ecrit).split(" ").filter(Boolean)) {
    const i = reste.indexOf(mot);
    if (i >= 0) { reste.splice(i, 1); if (mot.length > 2) entiers++; }
    else if (mot.length <= 2) initiales.push(mot);
    else return false;
  }
  if (!entiers) return false;
  return initiales.every((ini) => {
    const i = reste.findIndex((r) => r.startsWith(ini));
    if (i >= 0) { reste.splice(i, 1); return true; }
    return [...ini].every((l) => { const j = reste.findIndex((r) => r.startsWith(l)); if (j < 0) return false; reste.splice(j, 1); return true; });
  });
}

export type Compte = { userId: string; nom: string; detail: string };
export type Association = { userId: string; etat: "trouve" | "plusieurs" | "aucun" };

/**
 * Compte d’une personne du planning. Un choix déjà fait par le logisticien pour ce nom est repris.
 * En cas d’homonyme possible (autre compte ou autre salarié de l’annuaire), rien n’est choisi d’office.
 */
export function associer(nom: string, comptes: Compte[], annuaire: string[], habitudes: Record<string, string>): Association {
  const habituel = habitudes[cleNom(nom)];
  if (habituel && comptes.some((c) => c.userId === habituel)) return { userId: habituel, etat: "trouve" };
  const trouves = comptes.filter((c) => correspond(nom, c.nom));
  if (trouves.length === 0) return { userId: "", etat: "aucun" };
  const mots = (s: string) => cleNom(s).split(" ").sort().join(" ");
  const personnes = new Set([...trouves.map((c) => mots(c.nom)), ...annuaire.filter((p) => correspond(nom, p)).map(mots)]);
  return trouves.length === 1 && personnes.size === 1 ? { userId: trouves[0].userId, etat: "trouve" } : { userId: "", etat: "plusieurs" };
}
