/**
 * Jours prévus des contrôles du chauffeur, fixés par l’exploitation : hebdomadaire le vendredi, mensuel le dernier
 * jour ouvré du mois. Un camion qui ne roule pas ce jour-là fait le contrôle à son prochain départ.
 * Les jours sont des dates à minuit UTC, comme au planning.
 */
const JOUR = 86_400_000;
const plus = (d: Date, n: number) => new Date(d.getTime() + n * JOUR);

/** Dimanche de Pâques (calendrier grégorien). */
function paques(a: number) {
  const g = a % 19, s = Math.floor(a / 100), b = a % 100;
  const h = (19 * g + s - Math.floor(s / 4) - Math.floor((s - Math.floor((s + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (s % 4) + 2 * Math.floor(b / 4) - h - (b % 4)) % 7;
  const m = Math.floor((g + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return new Date(Date.UTC(a, Math.floor(n / 31) - 1, (n % 31) + 1));
}

/** Jours fériés de La Réunion, abolition de l’esclavage (20 décembre) comprise. */
const FIXES = ["01-01", "05-01", "05-08", "07-14", "08-15", "11-01", "11-11", "12-20", "12-25"];
export function estFerie(d: Date) {
  if (FIXES.includes(d.toISOString().slice(5, 10))) return true;
  const ecart = Math.round((d.getTime() - paques(d.getUTCFullYear()).getTime()) / JOUR);
  return ecart === 1 || ecart === 39 || ecart === 50; // Lundi de Pâques, Ascension, lundi de Pentecôte.
}

/** Ce jour s’il est ouvré (lundi à vendredi, hors fériés), sinon le dernier jour ouvré avant lui. */
function ouvre(d: Date): Date {
  return [0, 6].includes(d.getUTCDay()) || estFerie(d) ? ouvre(plus(d, -1)) : d;
}
const finDeMois = (a: number, m: number) => ouvre(new Date(Date.UTC(a, m + 1, 0)));

function hebdomadaire(vendredi: Date) {
  const d = ouvre(vendredi);
  // Jamais trois contrôles le même matin : le jour du mensuel, l’hebdomadaire passe à la veille ouvrée.
  return +d === +finDeMois(d.getUTCFullYear(), d.getUTCMonth()) ? ouvre(plus(d, -1)) : d;
}

export type Periodique = "Hebdomadaire" | "Mensuelle";

/** Dernier jour prévu, au plus tard à cette date. */
export function dernierPrevu(frequence: Periodique, date: Date) {
  if (frequence === "Mensuelle") {
    const d = finDeMois(date.getUTCFullYear(), date.getUTCMonth());
    return d <= date ? d : finDeMois(date.getUTCFullYear(), date.getUTCMonth() - 1);
  }
  const vendredi = plus(date, 5 - (date.getUTCDay() || 7));
  const d = hebdomadaire(vendredi);
  return d <= date ? d : hebdomadaire(plus(vendredi, -7));
}

/**
 * Contrôle périodique à demander ce jour-là, en plus du quotidien : un seul, même si les deux attendent.
 * Celui du jour passe d’abord, sauf si l’autre attend depuis plus d’une semaine ; sinon le plus ancien.
 */
export function aDemander(date: Date, attendus: Periodique[]): Periodique | null {
  if (attendus.length < 2) return attendus[0] ?? null;
  const [ancien, recent] = [...attendus].sort((a, b) => dernierPrevu(a, date).getTime() - dernierPrevu(b, date).getTime());
  const attente = date.getTime() - dernierPrevu(ancien, date).getTime();
  return +dernierPrevu(recent, date) === +date && attente <= 7 * JOUR ? recent : ancien;
}
