// Stockage sur l’appareil (IndexedDB). Utilisé par les pages et par le service worker.
import { cleUtilisateur, couvre, type Brouillon, type Envoi, type Paquet, type Photo, type Utilisateur } from "./types";

type Table = "reglages" | "brouillons" | "envois" | "photos";

let ouverture: Promise<IDBDatabase> | null = null;
function ouvrir() {
  ouverture ??= new Promise<IDBDatabase>((ok, ko) => {
    const r = indexedDB.open("qhse-re", 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore("reglages");
      r.result.createObjectStore("brouillons", { keyPath: "cle" });
      r.result.createObjectStore("envois", { keyPath: "id" });
      r.result.createObjectStore("photos", { keyPath: "id" }).createIndex("parent", "parent");
    };
    r.onsuccess = () => {
      r.result.onversionchange = () => r.result.close();
      r.result.onclose = () => (ouverture = null);
      ok(r.result);
    };
    r.onerror = () => ko(r.error);
  }).catch((e) => {
    ouverture = null;
    throw e;
  });
  return ouverture;
}

const attendre = <T,>(r: IDBRequest<T>) => new Promise<T>((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });

/** Exécute `f` dans une seule transaction : tout est écrit, ou rien. */
async function ecrire<T>(tables: Table[], f: (t: (nom: Table) => IDBObjectStore) => Promise<T> | T): Promise<T> {
  const tx = (await ouvrir()).transaction(tables, "readwrite", { durability: "strict" });
  const fin = new Promise<void>((ok, ko) => {
    tx.oncomplete = () => ok();
    tx.onerror = tx.onabort = () => ko(tx.error ?? new Error("Écriture impossible sur l’appareil"));
  });
  fin.catch(() => {});
  let v: T;
  try {
    v = await f((nom) => tx.objectStore(nom));
  } catch (e) {
    try { tx.abort(); } catch {}
    throw e;
  }
  await fin;
  return v;
}
async function lire<T>(table: Table, f: (t: IDBObjectStore) => IDBRequest<T>) {
  return attendre(f((await ouvrir()).transaction(table).objectStore(table)));
}

const canal = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("qhse-appareil");
export type Message = { type: "change" } | { type: "envoye"; id: string; releveId: string };
const locaux = new Set<(m: Message) => void>();
export function annoncer(m: Message) {
  canal?.postMessage(m);
  locaux.forEach((f) => f(m));
}
/** Prévient quand le contenu de l’appareil change, dans cet onglet, un autre, ou en arrière-plan. */
export function ecouter(f: (m: Message) => void) {
  const g = (e: MessageEvent<Message>) => f(e.data);
  canal?.addEventListener("message", g);
  locaux.add(f);
  return () => {
    canal?.removeEventListener("message", g);
    locaux.delete(f);
  };
}

// ---------- Personne connectée et fiches disponibles ----------

export const lireCourant = () => lire<Utilisateur | undefined>("reglages", (t) => t.get("courant"));

/** Les listes préparées pour quelqu’un d’autre sont effacées dès qu’un nouveau compte ouvre l’application. */
export function definirCourant(u: Utilisateur) {
  return ecrire(["reglages"], async (t) => {
    const avant = (await attendre(t("reglages").get("courant"))) as Utilisateur | undefined;
    if (!avant || cleUtilisateur(avant) !== cleUtilisateur(u)) t("reglages").delete("paquet");
    t("reglages").put(u, "courant");
  });
}
/** Déconnexion : plus rien n’est ouvert ni envoyé tant que la personne ne s’est pas reconnectée. */
export function oublierCourant(sansReseau: boolean) {
  return ecrire(["reglages"], (t) => {
    t("reglages").delete("courant");
    t("reglages").delete("paquet");
    if (sansReseau) t("reglages").put(true, "deconnexion");
  });
}
export const deconnexionEnAttente = () => lire<boolean | undefined>("reglages", (t) => t.get("deconnexion"));
export const deconnexionFaite = () => ecrire(["reglages"], (t) => void t("reglages").delete("deconnexion"));

export async function lirePaquet(u: Utilisateur) {
  const p = await lire<Paquet | undefined>("reglages", (t) => t.get("paquet"));
  return p && cleUtilisateur(p.utilisateur) === cleUtilisateur(u) ? p : null;
}
/** Une réponse arrivée après un changement de compte est ignorée. */
export async function ecrirePaquet(p: Paquet) {
  await ecrire(["reglages"], async (t) => {
    const u = (await attendre(t("reglages").get("courant"))) as Utilisateur | undefined;
    if (u && cleUtilisateur(u) === cleUtilisateur(p.utilisateur)) t("reglages").put(p, "paquet");
  });
  annoncer({ type: "change" });
}

// ---------- Fiches commencées ----------

export const lireBrouillon = (cle: string) => lire<Brouillon | undefined>("brouillons", (t) => t.get(cle));
export const lireBrouillons = () => lire<Brouillon[]>("brouillons", (t) => t.getAll());
export const ecrireBrouillon = (b: Brouillon) => ecrire(["brouillons"], (t) => void t("brouillons").put(b));
export const lirePhotos = (parent: string) => lire<Photo[]>("photos", (t) => t.index("parent").getAll(parent));

async function retirerPhotos(photos: IDBObjectStore, parent: string, item?: string) {
  for (const p of (await attendre(photos.index("parent").getAll(parent))) as Photo[]) if (!item || p.item === item) photos.delete(p.id);
}
export const ecrirePhoto = (p: Photo) =>
  ecrire(["photos"], async (t) => {
    await retirerPhotos(t("photos"), p.parent, p.item);
    t("photos").put(p);
  });
export async function supprimerBrouillon(cle: string) {
  await ecrire(["brouillons", "photos"], async (t) => {
    t("brouillons").delete(cle);
    await retirerPhotos(t("photos"), cle);
  });
  annoncer({ type: "change" });
}

// ---------- Fiches terminées, à envoyer ----------

export const lireEnvois = async () => (await lire<Envoi[]>("envois", (t) => t.getAll())).sort((a, b) => a.termineLe - b.termineLe);

/** Le brouillon devient un envoi en une seule écriture : jamais les deux, jamais aucun. */
export async function deposer(e: Envoi, photos: Photo[]) {
  await ecrire(["envois", "brouillons", "photos"], async (t) => {
    t("envois").put(e);
    t("brouillons").delete(e.brouillon.cle);
    await retirerPhotos(t("photos"), e.brouillon.cle);
    for (const p of photos) t("photos").put({ ...p, parent: e.id });
  });
  annoncer({ type: "change" });
}
export async function retirerEnvoi(id: string, recu = false) {
  await ecrire(["envois", "photos", "reglages"], async (t) => {
    const e = (await attendre(t("envois").get(id))) as Envoi | undefined;
    t("envois").delete(id);
    await retirerPhotos(t("photos"), id);
    // Contrôle reçu : il ne doit plus être proposé « à faire » avant ce départ, même si le réseau est reparti.
    const p = (await attendre(t("reglages").get("paquet"))) as Paquet | undefined;
    if (!recu || !p || !e || cleUtilisateur(p.utilisateur) !== e.proprietaire) return;
    const departs = p.departs.map((d) => ({ ...d, controles: d.controles.map((c) => (couvre(e, d, c.grilleId) ? { ...c, fait: true } : c)) }));
    t("reglages").put({ ...p, departs }, "paquet");
  });
  annoncer({ type: "change" });
}
export async function majEnvoi(id: string, patch: Partial<Envoi>) {
  await ecrire(["envois"], async (t) => {
    const e = (await attendre(t("envois").get(id))) as Envoi | undefined;
    if (e) t("envois").put({ ...e, ...patch });
  });
  annoncer({ type: "change" });
}
export const marquerPhoto = (id: string, envoyee: boolean) =>
  ecrire(["photos"], async (t) => {
    const p = (await attendre(t("photos").get(id))) as Photo | undefined;
    if (p) t("photos").put({ ...p, envoyee });
  });

/** Un contrôle refusé redevient une fiche à corriger. Renvoie la clé du brouillon. */
export async function rouvrir(id: string) {
  const cle = await ecrire(["envois", "brouillons", "photos"], async (t) => {
    const e = (await attendre(t("envois").get(id))) as Envoi | undefined;
    if (!e) return null;
    // Une autre fiche du même modèle a pu être commencée depuis : elle est gardée.
    const cle = (await attendre(t("brouillons").get(e.brouillon.cle))) ? `${e.brouillon.cle}|${id}` : e.brouillon.cle;
    t("brouillons").put({ ...e.brouillon, cle, majLe: Date.now() });
    // Nouvel identifiant : une photo déjà reçue pour le contrôle refusé ne bloque pas la fiche corrigée.
    for (const p of (await attendre(t("photos").index("parent").getAll(id))) as Photo[]) {
      t("photos").delete(p.id);
      t("photos").put({ ...p, id: crypto.randomUUID(), parent: cle, envoyee: false });
    }
    t("envois").delete(id);
    return cle;
  });
  annoncer({ type: "change" });
  return cle;
}
