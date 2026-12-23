/** Les 24 communes de La Réunion, avec leur code INSEE et un point situé au centre-ville (latitude, longitude). */
export const COMMUNES: { nom: string; insee: string; lat: number; lon: number }[] = [
  { nom: "Bras-Panon", insee: "97402", lat: -21.0019, lon: 55.6772 },
  { nom: "Cilaos", insee: "97424", lat: -21.1342, lon: 55.4714 },
  { nom: "Entre-Deux", insee: "97403", lat: -21.2489, lon: 55.4714 },
  { nom: "L’Étang-Salé", insee: "97404", lat: -21.2644, lon: 55.3828 },
  { nom: "La Plaine-des-Palmistes", insee: "97406", lat: -21.1333, lon: 55.6261 },
  { nom: "La Possession", insee: "97408", lat: -20.9253, lon: 55.3358 },
  { nom: "Le Port", insee: "97407", lat: -20.9373, lon: 55.2919 },
  { nom: "Le Tampon", insee: "97422", lat: -21.2781, lon: 55.5153 },
  { nom: "Les Avirons", insee: "97401", lat: -21.2417, lon: 55.3389 },
  { nom: "Les Trois-Bassins", insee: "97423", lat: -21.1114, lon: 55.3042 },
  { nom: "Petite-Île", insee: "97405", lat: -21.3536, lon: 55.5637 },
  { nom: "Saint-André", insee: "97409", lat: -20.9633, lon: 55.6503 },
  { nom: "Saint-Benoît", insee: "97410", lat: -21.0339, lon: 55.7128 },
  { nom: "Saint-Denis", insee: "97411", lat: -20.8789, lon: 55.4481 },
  { nom: "Saint-Joseph", insee: "97412", lat: -21.3786, lon: 55.6192 },
  { nom: "Saint-Leu", insee: "97413", lat: -21.1706, lon: 55.2882 },
  { nom: "Saint-Louis", insee: "97414", lat: -21.2858, lon: 55.4111 },
  { nom: "Saint-Paul", insee: "97415", lat: -21.0096, lon: 55.2707 },
  { nom: "Saint-Philippe", insee: "97417", lat: -21.3585, lon: 55.7672 },
  { nom: "Saint-Pierre", insee: "97416", lat: -21.3393, lon: 55.4781 },
  { nom: "Sainte-Marie", insee: "97418", lat: -20.8969, lon: 55.5493 },
  { nom: "Sainte-Rose", insee: "97419", lat: -21.1297, lon: 55.7958 },
  { nom: "Sainte-Suzanne", insee: "97420", lat: -20.9064, lon: 55.6069 },
  { nom: "Salazie", insee: "97421", lat: -21.0275, lon: 55.5394 },
];

export const simple = (s: string) =>
  ` ${s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/\bst\b/g, "saint").replace(/\bste\b/g, "sainte").trim()} `;

/** Commune citée dans un nom ou une adresse : « Station Saint-Denis Centre » donne Saint-Denis. */
export function communeDans(texte: string) {
  const t = simple(texte);
  return COMMUNES.find((c) => {
    // « port » seul est trop courant (« zone du port » compte, « portique » ou « port de l’EPI » non).
    if (c.nom === "Le Port") return /97420| le port | du port $| au port $/.test(t);
    return t.includes(` ${simple(c.nom).trim().replace(/^(les|le|la|l) /, "")} `);
  });
}

export function communeLaPlusProche(lat: number, lon: number) {
  const d = (c: { lat: number; lon: number }) => (c.lat - lat) ** 2 + ((c.lon - lon) * Math.cos((lat * Math.PI) / 180)) ** 2;
  return COMMUNES.reduce((a, b) => (d(b) < d(a) ? b : a));
}
