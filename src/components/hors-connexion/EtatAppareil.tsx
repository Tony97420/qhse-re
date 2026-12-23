"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { CloudOff, CloudUpload, TriangleAlert } from "lucide-react";
import { desinscrireAppareil } from "@/components/depart/NotificationsDepart";
import { authClient } from "@/lib/auth-client";
import { deconnexionEnAttente, deconnexionFaite, definirCourant, ecouter, ecrirePaquet, lireEnvois, lirePaquet } from "@/lib/hors-connexion/base";
import { ENTETES, envoyerTout } from "@/lib/hors-connexion/envoi";
import { cleUtilisateur, type Utilisateur } from "@/lib/hors-connexion/types";
import { pluriel, useAppareil } from "./useAppareil";

const FRAIS = 10 * 60_000;
const REPRISE = 30_000;

/** Prépare le travail hors connexion et dit, sur chaque écran, ce qui attend encore d’être envoyé. */
export function EtatAppareil({ utilisateur, coquille = false }: { utilisateur: Utilisateur; /** Écran hors connexion : le compte vient de l’appareil, pas du serveur. */ coquille?: boolean }) {
  const router = useRouter();
  const contenu = useAppareil(utilisateur);
  const [sansReseau, setSansReseau] = useState(false);
  const [session, setSession] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [envoyes, setEnvoyes] = useState(0);
  const occupe = useRef(false);
  const { id, orgId, nom } = utilisateur;

  const synchroniser = useCallback(async (force = false) => {
    if (occupe.current) return;
    occupe.current = true;
    const u = { id, orgId, nom };
    try {
      let coupe = false;
      if ((await lireEnvois()).some((e) => e.proprietaire === cleUtilisateur(u) && e.statut === "attente")) {
        setEnvoi(true);
        const etats = [...(await envoyerTout()).values()].map((x) => x.etat);
        coupe = etats.some((e) => e === "reseau" || e === "serveur");
        setSession(etats.some((e) => e === "session" || e === "compte"));
      }
      if (!coupe) {
        const p = await lirePaquet(u);
        if (force || !p || Date.now() - p.prepareLe > FRAIS) {
          const r = await fetch("/api/hors-connexion", { headers: ENTETES, redirect: "error", signal: AbortSignal.timeout(30_000) }).catch(() => null);
          const json = await r?.json().catch(() => null);
          if (json?.ok) {
            await ecrirePaquet(json.paquet);
            setSession(false);
          } else if (json?.code === "session") setSession(true);
          else coupe = !r || !json;
          if (json?.ok) navigator.serviceWorker?.controller?.postMessage("rafraichir");
        } else coupe = !navigator.onLine;
      }
      setSansReseau(coupe);
    } catch {
      // Stockage refusé (navigation privée) : l’application marche, sans le mode hors connexion.
    } finally {
      setEnvoi(false);
      occupe.current = false;
    }
  }, [id, orgId, nom]);

  // Démarrage : compte de cet appareil, service worker, premier envoi.
  useEffect(() => {
    let fini = false;
    void (async () => {
      try {
        if (!coquille) {
          // Déconnexion demandée sans réseau : elle est terminée avant toute autre chose.
          if (await deconnexionEnAttente()) {
            await desinscrireAppareil().catch(() => {});
            const { error } = await authClient.signOut();
            if (error) return;
            await deconnexionFaite();
            window.location.replace("/connexion");
            return;
          }
          await definirCourant({ id, orgId, nom });
        }
        await navigator.serviceWorker?.register("/sw.js", { updateViaCache: "none" });
        void navigator.storage?.persist?.();
      } catch {}
      if (!fini) void synchroniser(!navigator.onLine);
    })();
    return () => { fini = true; };
  }, [coquille, id, orgId, nom, synchroniser]);

  const attente = contenu?.envois.filter((e) => e.statut === "attente").length ?? 0;
  const refuses = contenu?.envois.filter((e) => e.statut === "refuse").length ?? 0;
  const reprendre = sansReseau || attente > 0;
  useEffect(() => {
    const coupure = () => setSansReseau(true);
    const retour = () => void synchroniser(true);
    const visible = () => document.visibilityState === "visible" && void synchroniser();
    window.addEventListener("offline", coupure);
    window.addEventListener("online", retour);
    document.addEventListener("visibilitychange", visible);
    const t = reprendre ? setInterval(retour, REPRISE) : undefined;
    return () => {
      window.removeEventListener("offline", coupure);
      window.removeEventListener("online", retour);
      document.removeEventListener("visibilitychange", visible);
      clearInterval(t);
    };
  }, [synchroniser, reprendre]);

  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const arret = ecouter((m) => {
      if (m.type !== "envoye") return;
      setSansReseau(false);
      setSession(false);
      setEnvoyes((n) => n + 1);
      clearTimeout(t);
      t = setTimeout(() => setEnvoyes(0), 8000);
      if (!coquille) router.refresh();
    });
    return () => { arret(); clearTimeout(t); };
  }, [router, coquille]);

  const voir = coquille ? null : <a href="/hors-connexion">Voir</a>;
  const autres = contenu?.autres ?? [];
  return (
    <div className="appareil noprint" aria-live="polite">
      {refuses > 0 && (
        <p className="appareil-ligne grave"><TriangleAlert size={18} aria-hidden /><span>{pluriel(refuses, "contrôle refusé", "contrôles refusés")} par le serveur, à corriger.</span>{voir}</p>
      )}
      {session ? (
        <p className="appareil-ligne grave"><TriangleAlert size={18} aria-hidden /><span>{attente ? `${pluriel(attente, "contrôle attend", "contrôles attendent")}. ` : ""}Votre connexion a expiré : reconnectez-vous{attente ? " pour envoyer" : ""}.</span><a href="/connexion">Se connecter</a></p>
      ) : attente > 0 ? (
        <p className="appareil-ligne attend">
          <CloudUpload size={18} aria-hidden />
          <span>{pluriel(attente, "contrôle attend d’être envoyé", "contrôles attendent d’être envoyés")}{envoi ? ". Envoi en cours…" : sansReseau ? `. Pas de réseau : ${attente > 1 ? "ils partiront" : "il partira"} dès son retour.` : "."}</span>
          {!envoi && <button type="button" className="linkbtn" onClick={() => void synchroniser(true)}>Envoyer maintenant</button>}
          {voir}
        </p>
      ) : (
        sansReseau && <p className="appareil-ligne attend"><CloudOff size={18} aria-hidden /><span>Pas de réseau. Vous pouvez faire vos contrôles, ils seront gardés sur cet appareil.</span>{!coquille && <a href="/hors-connexion">Faire un contrôle</a>}</p>
      )}
      {envoyes > 0 && <p className="appareil-ligne parti"><CloudUpload size={18} aria-hidden /><span>{pluriel(envoyes, "contrôle envoyé", "contrôles envoyés")}.</span></p>}
      {autres.map((a) => (
        <p key={a.nom} className="appareil-ligne attend"><CloudUpload size={18} aria-hidden /><span>{pluriel(a.n, "contrôle")} de {a.nom} {a.n > 1 ? "attendent" : "attend"} sur cet appareil. {a.nom} doit s’y reconnecter pour l’envoi.</span></p>
      ))}
    </div>
  );
}
