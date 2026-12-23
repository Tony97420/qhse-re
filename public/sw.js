// Reçoit les alertes avant départ, même quand l’application est fermée.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  let m = {};
  try { m = e.data.json(); } catch {}
  e.waitUntil(
    self.registration.showNotification(m.titre || "QHSE.RE", {
      body: m.texte || "Ouvrez l’application.",
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      lang: "fr",
      tag: m.tag || "qhse",
      renotify: true, // un rappel sonne de nouveau
      requireInteraction: true,
      vibrate: [300, 150, 300, 150, 300],
      data: { lien: m.lien || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data.lien, self.location.origin).href;
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (l) => {
      const ouverte = l[0];
      if (!ouverte) return self.clients.openWindow(url);
      await ouverte.focus();
      return ouverte.navigate(url).catch(() => self.clients.openWindow(url));
    }),
  );
});
