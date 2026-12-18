"use client";

import { useActionState } from "react";
import { RefreshCw } from "lucide-react";
import { enregistrerMotsCles, rechercherMaintenant } from "@/app/(app)/exigences/actions";

type Props = { active: boolean; peutModifier: boolean; motsCles: string; derniere: string | null; resultat: string | null };

export function VeillePanel(p: Props) {
  const [rech, lancer, enCours] = useActionState(rechercherMaintenant, undefined);
  const [mots, enregistrer, enreg] = useActionState(enregistrerMotsCles, undefined);
  const msg = rech ?? mots;
  return (
    <section className="panel" aria-label="Veille automatique">
      <h2>Veille automatique Légifrance</h2>
      {p.active ? (
        <p className="muted">
          Chaque lundi, les textes du Journal officiel publiés dans la semaine qui contiennent vos mots-clés entrent dans le registre, à évaluer.
          {p.derniere && <> Dernière recherche : {p.derniere}{p.resultat ? `, ${p.resultat}` : ""}.</>}
        </p>
      ) : (
        <p className="muted">
          À activer : créez un compte gratuit sur PISTE (piste.gouv.fr), abonnez une application à l’API Légifrance, puis renseignez
          ses identifiants sur le serveur (LEGIFRANCE_CLIENT_ID et LEGIFRANCE_CLIENT_SECRET). En attendant, le registre se tient à la main.
        </p>
      )}
      {msg?.ok && <div className="alert success" role="status">{msg.ok}</div>}
      {msg?.error && <div className="alert error" role="alert">{msg.error}</div>}
      {p.peutModifier && (
        <>
          {p.active && (
            <form action={lancer} style={{ marginBottom: 16 }}>
              <button className="btn btn-ghost" type="submit" disabled={enCours}>
                <RefreshCw size={18} /> {enCours ? "Recherche en cours…" : "Rechercher maintenant"}
              </button>
            </form>
          )}
          <details>
            <summary style={{ cursor: "pointer", fontWeight: 600 }}>Mots-clés suivis</summary>
            <form action={enregistrer} className="form" style={{ marginTop: 12 }}>
              <div className="field full">
                <label htmlFor="motsCles">Un mot-clé par ligne, sous la forme « Thème : mots du titre »</label>
                <textarea id="motsCles" name="motsCles" defaultValue={p.motsCles} rows={8} />
              </div>
              <button className="btn btn-primary" type="submit" disabled={enreg} style={{ marginTop: 10 }}>Enregistrer les mots-clés</button>
            </form>
          </details>
        </>
      )}
    </section>
  );
}
