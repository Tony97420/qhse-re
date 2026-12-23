"use client";

import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { essayer, inscrireAppareil, retirerAppareil } from "@/app/(app)/departs/notifications";

type Etat = "lecture" | "a_activer" | "active" | "iphone" | "refuse" | "impossible";

function octets(cle: string) {
  const brut = atob(cle.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(brut, (c) => c.charCodeAt(0));
}

async function abonnementActuel() {
  if (!("serviceWorker" in navigator)) return null;
  const sw = await navigator.serviceWorker.getRegistration("/");
  return (await sw?.pushManager?.getSubscription()) ?? null;
}

/** À la déconnexion, l’appareil ne reçoit plus rien. */
export async function desinscrireAppareil() {
  const a = await abonnementActuel();
  if (!a) return;
  await retirerAppareil(a.endpoint);
  await a.unsubscribe();
}

/** Active les alertes sur le téléphone du responsable. L’iPhone exige d’abord l’ajout à l’écran d’accueil. */
export function NotificationsDepart({ cle }: { cle: string }) {
  const [etat, setEtat] = useState<Etat>("lecture");
  const [message, setMessage] = useState("");
  const [enCours, setEnCours] = useState(false);

  useEffect(() => {
    (async () => {
      const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      if (!("PushManager" in window) || !("serviceWorker" in navigator)) return setEtat(apple ? "iphone" : "impossible");
      if (Notification.permission === "denied") return setEtat("refuse");
      setEtat(Notification.permission === "granted" && (await abonnementActuel()) ? "active" : "a_activer");
    })();
  }, []);

  async function activer() {
    setEnCours(true);
    setMessage("");
    try {
      if ((await Notification.requestPermission()) !== "granted") return setEtat(Notification.permission === "denied" ? "refuse" : "a_activer");
      await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      const sw = await navigator.serviceWorker.ready;
      const a = await sw.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: octets(cle) });
      const { ok } = await inscrireAppareil(a.toJSON());
      if (!ok) await a.unsubscribe();
      setEtat(ok ? "active" : "a_activer");
      setMessage(ok ? "Une notification d’essai vient de partir." : "L’inscription a échoué. Réessayez dans un instant.");
    } catch {
      setMessage("Ce navigateur a refusé l’inscription. Réessayez, ou utilisez Chrome.");
    } finally {
      setEnCours(false);
    }
  }

  async function tester() {
    setEnCours(true);
    const { ok } = await essayer().catch(() => ({ ok: false }));
    setMessage(ok ? "Une notification d’essai vient de partir." : "L’essai n’est pas parti. Désactivez puis réactivez les alertes.");
    setEnCours(false);
  }

  async function arreter() {
    setEnCours(true);
    await desinscrireAppareil().catch(() => {});
    setEtat("a_activer");
    setMessage("");
    setEnCours(false);
  }

  if (etat === "lecture") return null;
  return (
    <section className={`notifs${etat === "active" ? " active" : ""}`} aria-label="Alertes sur cet appareil">
      <BellRing size={22} aria-hidden />
      <div>
        <b>{etat === "active" ? "Cet appareil reçoit les alertes" : "Recevez les alertes sur cet appareil, même application fermée"}</b>
        {etat === "iphone" && <span>Sur iPhone : ouvrez cette page dans Safari, touchez Partager, puis « Sur l’écran d’accueil ». Ouvrez QHSE.RE depuis la nouvelle icône et revenez ici.</span>}
        {etat === "refuse" && <span>Les notifications sont bloquées pour ce site. Autorisez-les dans les réglages du navigateur, puis rechargez la page.</span>}
        {etat === "impossible" && <span>Ce navigateur ne gère pas les notifications. Utilisez Chrome sur Android, ou l’application ajoutée à l’écran d’accueil sur iPhone.</span>}
        {message && <span role="status">{message}</span>}
      </div>
      {etat === "a_activer" && <button type="button" className="btn btn-primary" disabled={enCours} onClick={activer}>{enCours ? "Activation…" : "Activer"}</button>}
      {etat === "active" && (
        <span className="notifs-boutons">
          <button type="button" className="btn btn-ghost btn-sm" disabled={enCours} onClick={tester}>Essayer</button>
          <button type="button" className="btn btn-ghost btn-sm" disabled={enCours} onClick={arreter}>Désactiver</button>
        </span>
      )}
    </section>
  );
}
