/// <reference lib="webworker" />
// Service worker : ouvre l’écran « hors connexion » quand le réseau manque, et envoie en arrière-plan
// les fiches gardées sur l’appareil. Il reçoit aussi les alertes avant départ. Il ne met en cache aucune page contenant des données de l’entreprise.
// Compilé dans public/sw.js par scripts/construire-sw.mjs.
import { lireEnvois } from "../lib/hors-connexion/base";
import { envoyerTout } from "../lib/hors-connexion/envoi";

const sw = globalThis as unknown as ServiceWorkerGlobalScope;
const PAGE = "/hors-connexion";
const PREFIXE = "coquille-";
const DELAI = 15_000;

/** Enregistre l’écran hors connexion avec tous ses fichiers, puis seulement retire l’ancienne version. */
async function rafraichir() {
  const r = await fetch(PAGE, { cache: "no-store" });
  if (!r.ok || r.redirected) return;
  const html = await r.clone().text();
  if (!html.includes("data-hors-connexion")) return;
  const empreinte = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(html)))].slice(0, 8).map((x) => x.toString(16).padStart(2, "0")).join("");
  const nom = PREFIXE + empreinte;
  const cache = await caches.open(nom);
  if (!(await cache.match(PAGE))) {
    const urls = new Set([...html.matchAll(/\/_next\/static\/[^"'\\\s<>)]+/g)].map((m) => m[0]));
    for (const u of [...html.matchAll(/["'](static\/(?:chunks|media|css)\/[^"'\\\s<>)]+)/g)].map((m) => m[1])) urls.add(`/_next/${u}`);
    await Promise.all(
      [...urls].map(async (u) => {
        const f = await fetch(u);
        if (!f.ok) throw new Error(`Fichier absent : ${u}`);
        await cache.put(u, f.clone());
        if (!u.split("?")[0].endsWith(".css")) return;
        const polices = [...(await f.text()).matchAll(/url\(["']?([^"')]+\.woff2[^"')]*)/g)].map((m) => new URL(m[1], new URL(u, sw.location.origin)).pathname);
        await Promise.all([...new Set(polices)].map((p) => cache.add(p).catch(() => {})));
      }),
    );
    await cache.put(PAGE, r);
  }
  for (const n of await caches.keys()) if (n.startsWith(PREFIXE) && n !== nom) await caches.delete(n);
}

const coquille = () => caches.match(PAGE);

async function naviguer(req: Request) {
  const url = new URL(req.url);
  const secours = await coquille();
  if (!secours) return fetch(req);
  if (url.pathname === PAGE) return secours;
  // Réseau très faible : après ce délai, on ouvre l’écran hors connexion plutôt que d’attendre sans fin.
  let minuteur: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([fetch(req), new Promise<never>((_, non) => { minuteur = setTimeout(() => non(new Error("délai")), DELAI); })]);
  } catch {
    return Response.redirect(`${PAGE}?${new URLSearchParams({ vers: url.pathname + url.search })}`, 302);
  } finally {
    clearTimeout(minuteur);
  }
}

sw.addEventListener("install", (e) => {
  e.waitUntil(rafraichir().catch(() => {}).then(() => sw.skipWaiting()));
});
sw.addEventListener("activate", (e) => e.waitUntil(sw.clients.claim()));
sw.addEventListener("message", (e) => {
  if (e.data === "rafraichir") e.waitUntil(rafraichir().catch(() => {}));
});
sw.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== sw.location.origin) return;
  if (e.request.mode === "navigate" && !url.pathname.startsWith("/api/")) e.respondWith(naviguer(e.request));
  else if (url.pathname.startsWith("/_next/static/")) e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r ?? fetch(e.request)));
});
// Reçoit les alertes avant départ, même quand l’application est fermée.
sw.addEventListener("push", (e) => {
  let m: { titre?: string; texte?: string; tag?: string; lien?: string } = {};
  try { m = e.data?.json() ?? {}; } catch {}
  const options = {
    body: m.texte || "Ouvrez l’application.",
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    lang: "fr",
    tag: m.tag || "qhse",
    renotify: true, // un rappel sonne de nouveau
    requireInteraction: true,
    vibrate: [300, 150, 300, 150, 300],
    data: { lien: m.lien || "/" },
  };
  e.waitUntil(sw.registration.showNotification(m.titre || "QHSE.RE", options));
});
sw.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data.lien, sw.location.origin).href;
  e.waitUntil(
    sw.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (l) => {
      const ouverte = l[0];
      if (!ouverte) return sw.clients.openWindow(url);
      await ouverte.focus();
      return ouverte.navigate(url).catch(() => sw.clients.openWindow(url));
    }),
  );
});

// Le réseau est revenu, même si l’application est fermée (Chrome et Edge sur Android).
sw.addEventListener("sync" as never, (e: ExtendableEvent & { tag: string }) => {
  if (e.tag !== "qhse-envoi") return;
  e.waitUntil(
    (async () => {
      const issues = await envoyerTout();
      const encore = new Set((await lireEnvois()).map((x) => x.id));
      // Un échec fait reprogrammer l’essai par le navigateur.
      if ([...issues].some(([id, i]) => encore.has(id) && (i.etat === "reseau" || i.etat === "serveur"))) throw new Error("Envoi à reprendre");
    })(),
  );
});
