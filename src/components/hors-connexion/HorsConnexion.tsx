"use client";

import { useEffect, useState } from "react";
import { Check, ChevronLeft, ChevronRight, RotateCw } from "lucide-react";
import { Appeler } from "./Appeler";
import { Deconnexion } from "./Deconnexion";
import { EtatAppareil } from "./EtatAppareil";
import { jourDe, momentDe, pluriel, useAppareil } from "./useAppareil";
import { ConfirmSubmit } from "@/components/grilles/ConfirmSubmit";
import { Runner } from "@/components/grilles/Runner";
import { Logo } from "@/components/Logo";
import { ecouter, lireBrouillon, lireCourant, lirePaquet, majEnvoi, retirerEnvoi, rouvrir, supprimerBrouillon } from "@/lib/hors-connexion/base";
import { envoyerTout } from "@/lib/hors-connexion/envoi";
import { cleUtilisateur, couvre, type Brouillon, type Envoi, type DepartPaquet, type Paquet, type Utilisateur } from "@/lib/hors-connexion/types";

const PAGE = "/hors-connexion";
type Demande = { vers: string | null; q: URLSearchParams };
type Etat = { utilisateur: Utilisateur | null; paquet: Paquet | null; demande: Demande; brouillon: Brouillon | null; maintenant: number };

/** Adresse demandée : une fiche précise, une fiche commencée, ou une page de l’application qui n’a pas pu s’ouvrir. */
function lireDemande(): Demande {
  const q = new URLSearchParams(window.location.search);
  const vers = q.get("vers");
  if (!vers?.startsWith("/") || vers.startsWith("//")) return { vers: null, q };
  const u = new URL(vers, window.location.origin);
  return u.pathname === "/controles/nouveau" ? { vers: null, q: u.searchParams } : { vers: u.pathname === PAGE ? null : u.pathname + u.search, q: new URLSearchParams() };
}

export function HorsConnexion() {
  const [etat, setEtat] = useState<Etat | null>(null);
  useEffect(() => {
    const lire = async () => {
      const demande = lireDemande();
      const utilisateur = (await lireCourant().catch(() => undefined)) ?? null;
      const paquet = utilisateur ? await lirePaquet(utilisateur).catch(() => null) : null;
      const cle = demande.q.get("brouillon");
      const b = cle ? await lireBrouillon(cle).catch(() => undefined) : undefined;
      setEtat({ utilisateur, paquet, demande, brouillon: b && utilisateur && b.proprietaire === cleUtilisateur(utilisateur) ? b : null, maintenant: Date.now() });
    };
    void lire();
    return ecouter(() => {
      // Liste plus récente. La fiche ouverte, elle, ne change pas sous les doigts.
      void lireCourant().then((u) => (u ? lirePaquet(u) : null)).then((paquet) => setEtat((e) => (e && paquet ? { ...e, paquet } : e)), () => {});
    });
  }, []);

  if (!etat) return <main className="coquille" aria-busy="true" />;
  const { utilisateur: u, paquet, demande, brouillon, maintenant } = etat;
  if (!u)
    return (
      <main className="coquille">
        <Entete />
        <h1>Connexion nécessaire</h1>
        <p>Personne n’est connecté sur cet appareil. Connectez-vous une fois avec du réseau : vos fiches pourront ensuite s’ouvrir sans réseau.</p>
        <p><a className="btn btn-primary" href="/connexion">Se connecter</a></p>
      </main>
    );

  const demandee = brouillon?.grille ?? paquet?.grilles.find((g) => g.id === demande.q.get("grille"));
  const depart = demande.q.get("depart")?.slice(0, 200);
  const fiche = paquet && demandee && (
    <>
      <a href={PAGE} className="crumb"><ChevronLeft size={16} aria-hidden /> Sur cet appareil</a>
      <Runner
        key={brouillon?.cle ?? demandee.id}
        utilisateur={u}
        grille={demandee}
        vehicules={paquet.vehicules}
        sites={paquet.sites}
        noms={paquet.noms}
        initial={{ tracteurId: demande.q.get("tracteur") ?? undefined, citerneId: demande.q.get("citerne") ?? undefined, siteId: demande.q.get("site") ?? undefined }}
        depart={brouillon ? brouillon.depart : depart ? { cle: depart, jour: paquet.departs.find((d) => d.cle === depart)?.jour ?? jourDe(maintenant) } : undefined}
        cleBrouillon={brouillon?.cle}
      />
    </>
  );
  return (
    <main className="coquille">
      <Entete utilisateur={u} />
      <EtatAppareil utilisateur={u} coquille />
      {fiche || <Liste u={u} paquet={paquet} maintenant={maintenant} vers={demande.vers} introuvable={demande.q.has("grille") || demande.q.has("brouillon")} />}
    </main>
  );
}

function Entete({ utilisateur }: { utilisateur?: Utilisateur }) {
  return (
    <header className="coquille-tete noprint">
      <span className="brand"><Logo size={26} /> QHSE.RE</span>
      {utilisateur && <span className="coquille-nom">Au nom de <b>{utilisateur.nom}</b></span>}
      {utilisateur && <Deconnexion utilisateur={utilisateur} className="linkbtn coquille-sortir" />}
    </header>
  );
}

function Liste({ u, paquet, maintenant, vers, introuvable }: { u: Utilisateur; paquet: Paquet | null; maintenant: number; vers: string | null; introuvable: boolean }) {
  const contenu = useAppareil(u);
  const departs = (paquet?.departs ?? []).filter((d) => d.jour >= jourDe(maintenant) && d.ouvreLe <= maintenant);
  const estGarde = (d: DepartPaquet, grilleId: string) => !!contenu?.envois.some((e) => couvre(e, d, grilleId));
  const categories = [...new Set((paquet?.grilles ?? []).map((g) => g.categorie))];
  return (
    <>
      <div className="pagehead">
        <div>
          <h1>Sur cet appareil</h1>
          <p>Ces fiches s’ouvrent sans réseau. Une fois terminées, elles restent ici jusqu’à leur envoi.</p>
        </div>
        <a className="btn btn-ghost" href={vers ?? "/"}>{vers ? <><RotateCw size={18} aria-hidden /> Réessayer la page demandée</> : "Ouvrir l’application"}</a>
      </div>
      {vers && <p className="alert info">La page demandée a besoin du réseau. En attendant, vous pouvez faire vos contrôles ici.</p>}
      {introuvable && <p className="alert error" role="alert">Cette fiche n’est pas sur l’appareil. Choisissez-en une ci-dessous, ou réessayez avec du réseau.</p>}

      {!!contenu?.envois.length && (
        <section aria-labelledby="t-envois">
          <h2 id="t-envois">Pas encore envoyés</h2>
          <ul className="gardes">{contenu.envois.map((e) => <LigneEnvoi key={e.id} e={e} />)}</ul>
          {contenu.envois.some((e) => e.alerte) && (
            <div className="stopalert">
              <h2>Un point non conforme n’est pas encore signalé</h2>
              <p>Vos responsables ne le verront qu’après l’envoi. Prévenez-les par téléphone.</p>
              <Appeler utilisateur={u} />
            </div>
          )}
        </section>
      )}

      {!!contenu?.brouillons.length && (
        <section aria-labelledby="t-brouillons">
          <h2 id="t-brouillons">À terminer</h2>
          <ul className="gardes">
            {contenu.brouillons.map((b) => (
              <li key={b.cle}>
                <div><b>{b.grille.titre}</b><span className="muted">{[b.objet, `commencée ${momentDe(b.majLe)}`].filter(Boolean).join(" · ")}</span></div>
                <div className="gardes-actions">
                  <ConfirmSubmit label="Supprimer" confirm="Confirmer la suppression" onConfirm={() => void supprimerBrouillon(b.cle)} />
                  <a className="btn btn-primary" href={`${PAGE}?${new URLSearchParams({ brouillon: b.cle })}`}>Reprendre</a>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {departs.map((d) => (
        <section key={`${d.jour}-${d.cle}`} aria-label={`Départ ${d.quand}`}>
          <h2>Avant le départ : {d.quand} · <span className="immats">{d.vehicules}</span></h2>
          <ul className="depart-controles">
            {d.controles.map((c, i) => {
              const garde = estGarde(d, c.grilleId);
              const q = new URLSearchParams({ grille: c.grilleId, depart: d.cle });
              if (d.tracteurId) q.set("tracteur", d.tracteurId);
              if (d.citerneId) q.set("citerne", d.citerneId);
              const suivant = i === d.controles.findIndex((x) => !x.fait && !estGarde(d, x.grilleId));
              return (
                <li key={c.grilleId}>
                  {c.fait || garde ? (
                    <div className="fait"><span>{c.titre}<small>{c.fait ? "Fait" : "Fait, gardé sur cet appareil"}</small></span><Check size={24} strokeWidth={3} aria-hidden /></div>
                  ) : (
                    <a className={suivant ? "suivant" : undefined} href={`${PAGE}?${q}`}><span>{c.titre}</span><ChevronRight size={24} aria-hidden /></a>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {departs.length > 0 && <p className="coquille-note muted">L’humeur, la route et la météo se font avec du réseau. Si vous ne vous sentez pas bien, appelez votre responsable avant de partir.</p>}

      {paquet && paquet.grilles.length > 0 ? (
        <section aria-labelledby="t-fiches">
          <h2 id="t-fiches">Faire un contrôle</h2>
          {categories.map((c) => (
            <div key={c} className="coquille-groupe">
              <h3>{c}</h3>
              <div className="tiles">
                {paquet.grilles.filter((g) => g.categorie === c).map((g) => (
                  <a key={g.id} className="tile" href={`${PAGE}?${new URLSearchParams({ grille: g.id })}`}>
                    <span className="k">{g.code}</span>
                    <b>{g.titre}</b>
                    <ChevronRight className="go" size={20} aria-hidden />
                  </a>
                ))}
              </div>
            </div>
          ))}
          <p className="muted">Fiches et véhicules mis à jour {momentDe(paquet.prepareLe)}.</p>
        </section>
      ) : (
        <div className="empty"><b>Aucune fiche sur cet appareil</b>Ouvrez l’application une fois avec du réseau : vos fiches seront ensuite disponibles ici.</div>
      )}
      <p className="alert error">Danger immédiat : arrêtez le travail et téléphonez. Un stop work ou un incident se déclare avec du réseau.</p>
    </>
  );
}

function LigneEnvoi({ e }: { e: Envoi }) {
  const refuse = e.statut === "refuse";
  return (
    <li className={refuse ? "refuse" : undefined}>
      <div>
        <b>{e.brouillon.grille.titre}</b>
        <span className="muted">{[e.brouillon.objet, `terminé ${momentDe(e.termineLe)}`, e.resultat, e.ecarts.length ? pluriel(e.ecarts.length, "écart") : ""].filter(Boolean).join(" · ")}</span>
        <span className={refuse ? "gardes-erreur" : "gardes-attente"}>{refuse ? `Refusé : ${e.erreur}` : "Attend le réseau"}</span>
      </div>
      {refuse && (
        <div className="gardes-actions">
          <ConfirmSubmit label="Supprimer" confirm="Confirmer la suppression" onConfirm={() => void retirerEnvoi(e.id)} />
          <button type="button" className="btn btn-ghost" onClick={() => void majEnvoi(e.id, { statut: "attente", erreur: undefined }).then(() => envoyerTout(e.id))}>Réessayer</button>
          <button type="button" className="btn btn-primary" onClick={async () => { const cle = await rouvrir(e.id); if (cle) window.location.assign(`${PAGE}?${new URLSearchParams({ brouillon: cle })}`); }}>Corriger</button>
        </div>
      )}
    </li>
  );
}
