export function isoDate(d: unknown): string {
  return d instanceof Date ? d.toISOString().slice(0, 10) : "";
}

export function frDate(d: unknown): string {
  const s = isoDate(d);
  return s ? `${s.slice(8)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : "";
}

/** « 2 » ou « 2+1 » (matin et après-midi) deviennent « 2 voyages », « 2+1 voyages » ; le reste est gardé tel quel. */
export function frVoyages(v: string | null | undefined): string {
  if (!v || !/^[\d+\s]+V?$/i.test(v)) return v ?? "";
  const n = v.replace(/V$/i, "").trim();
  return `${n} voyage${n === "1" ? "" : "s"}`;
}

/** Nombre de jours entre aujourd’hui (heure locale du serveur) et la date. */
export function daysFrom(d: unknown): number | null {
  if (!(d instanceof Date)) return null;
  const now = new Date();
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((d.getTime() - today) / 86_400_000);
}

export type Tone = "critical" | "high" | "medium" | "ok" | "info" | "";

const TONES: [RegExp, Tone][] = [
  [/^(Élevée|Haute|Hors service|Accident du travail|Accident de la route|Déversement|Incendie, explosion|Nouveau|Nouvelle|À analyser|Rupture|Périmé|En retard|Arrêt en cours|Urgente|Immobilisé|Non conforme|Éliminé|Insuffisant|Non efficace|Ouvert|Décision attendue|Ne pas partir|Refusé|Échoué)$/, "critical"],
  [/^(Moyenne|En cours|En analyse|Vérification|Approbation|En maintenance|Accident de trajet|Stock bas|Bientôt périmé|À faire|À reporter|Reprise autorisée|En traitement|Partiellement conforme|Partiellement efficace|À évaluer|À planifier|À lire|Ouvert, non confirmé|Départ proche|Accepté, dernier chargement)$/, "high"],
  [/^(Brouillon|Rédaction|Presqu’accident|Soin bénin|Normale|Passable|Archivée|En attente validation|En attente client|RDV pris|Pas ouvert)$/, "medium"],
  [/^(Fait|Lu|Clos|Traité|Diffusé|En service|Terminé|Signé|Analysé|OK|Faible|Basse|Réalisée|Actif|Conforme|Assez bien|Très bien|Clôturée|Clôturé|Efficace|Applicable|Active|Prêt|Départ autorisé|Accepté|Réussi)$/, "ok"],
];

export function toneOf(v: string): Tone {
  return TONES.find(([re]) => re.test(v))?.[1] ?? "";
}

export function stockAlert(r: { quantite?: unknown; seuil?: unknown; peremption?: unknown }) {
  const d = daysFrom(r.peremption);
  const q = typeof r.quantite === "number" ? r.quantite : null;
  const s = typeof r.seuil === "number" ? r.seuil : null;
  if (d !== null && d < 0) return "Périmé";
  if (q !== null && q <= 0) return "Rupture";
  if (q !== null && s !== null && q <= s) return "Stock bas";
  if (d !== null && d <= 30) return "Bientôt périmé";
  return "OK";
}
