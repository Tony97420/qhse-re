// Envoi des fiches gardées sur l’appareil. Le même code sert à la page et au service worker (envoi en arrière-plan).
import { annoncer, lireCourant, lireEnvois, lirePhotos, majEnvoi, marquerPhoto, retirerEnvoi } from "./base";
import { cleUtilisateur, type CorpsReleve, type Envoi, type Issue, type Photo } from "./types";

/** En-tête exigé par le serveur : un autre site ne peut pas l’ajouter. */
export const ENTETES = { "X-QHSE": "1" };

async function poster(url: string, corps: BodyInit, type: string): Promise<Issue | { etat: "ok"; json: Record<string, unknown> } | { etat: "photos" }> {
  let r: Response;
  let json: Record<string, unknown> | null = null;
  try {
    r = await fetch(url, { method: "POST", body: corps, headers: { ...ENTETES, "Content-Type": type }, redirect: "error", signal: AbortSignal.timeout(90_000) });
    json = await r.json().catch(() => null);
  } catch {
    return { etat: "reseau" };
  }
  // Un portail Wi-Fi répond « 200 » avec sa propre page : seule une réponse de l’application compte.
  if (r.ok) return json?.ok === true ? { etat: "ok", json } : { etat: "reseau" };
  const code = json?.code;
  if (code === "session" || code === "compte" || code === "photos") return { etat: code };
  if (r.status === 413) return { etat: "refuse", erreur: "Une photo est trop lourde. Rouvrez la fiche et reprenez-la." };
  if (r.status < 500 && typeof json?.error === "string") return { etat: "refuse", erreur: json.error };
  return { etat: "serveur" };
}

/** Envoie les photos manquantes, puis la fiche. Peut être rejoué sans créer de doublon. */
export async function transmettre(e: Envoi, photos: Photo[], noter: (p: Photo, envoyee: boolean) => Promise<unknown> = async () => {}): Promise<Issue> {
  for (let essai = 0; essai < 2; essai++) {
    for (const p of photos) {
      if (p.envoyee) continue;
      const q = new URLSearchParams({ cle: p.id, nom: p.nom, utilisateur: e.corps.utilisateur });
      const r = await poster(`/api/controles/photos?${q}`, p.image, p.image.type || "image/jpeg");
      if (r.etat === "photos") return { etat: "serveur" };
      if (r.etat !== "ok") return r;
      p.envoyee = true;
      await noter(p, true);
    }
    const corps: CorpsReleve = { ...e.corps, ageMs: Math.max(0, Date.now() - e.termineLe), photos: Object.fromEntries(photos.map((p) => [p.item, p.id])) };
    const r = await poster("/api/controles", JSON.stringify(corps), "application/json");
    if (r.etat === "ok") return { etat: "recu", releveId: String(r.json.id) };
    if (r.etat !== "photos") return r;
    // Le serveur n’a plus une des photos : on les renvoie toutes, une fois.
    for (const p of photos) {
      p.envoyee = false;
      await noter(p, false);
    }
  }
  return { etat: "serveur" };
}

async function parcourir(seulement?: string): Promise<Map<string, Issue>> {
  const issues = new Map<string, Issue>();
  const u = await lireCourant();
  if (!u) return issues;
  for (const e of await lireEnvois()) {
    if (e.proprietaire !== cleUtilisateur(u) || (e.statut !== "attente" && e.id !== seulement)) continue;
    const issue = await transmettre(e, await lirePhotos(e.id), (p, envoyee) => marquerPhoto(p.id, envoyee));
    issues.set(e.id, issue);
    if (issue.etat === "recu") {
      await retirerEnvoi(e.id, true);
      annoncer({ type: "envoye", id: e.id, releveId: issue.releveId });
    } else if (issue.etat === "refuse") await majEnvoi(e.id, { statut: "refuse", erreur: issue.erreur });
    else if (issue.etat !== "serveur") break; // sans réseau ou sans session, inutile d’essayer les suivants
  }
  return issues;
}

/** Un seul envoi à la fois sur l’appareil, tous onglets confondus. */
export async function envoyerTout(seulement?: string) {
  return "locks" in navigator ? navigator.locks.request("qhse-envoi", () => parcourir(seulement)) : parcourir(seulement);
}
