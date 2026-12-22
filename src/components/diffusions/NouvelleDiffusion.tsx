"use client";

import { startTransition, useActionState, useRef, useState } from "react";
import { FilePlus2, FileText, Send, X } from "lucide-react";
import { creerDiffusion } from "@/app/(app)/diffusions/actions";
import type { Candidat } from "@/lib/diffusions";
import { Destinataires } from "./Destinataires";

type Props = {
  categories: readonly string[];
  candidats: Candidat[];
  maxEnvoi: number;
  maxFichiers: number;
  aujourdhui: string;
  /** Document qualité envoyé tel quel. */
  document?: { id: string; titre: string; nom: string } | null;
};

const mo = (o: number) => (o / 1024 / 1024).toLocaleString("fr-FR", { maximumFractionDigits: 1 });
const estCourriel = (f: File) => /\.(msg|eml)$/i.test(f.name);

export function NouvelleDiffusion({ categories, candidats, maxEnvoi, maxFichiers, aujourdhui, document: doc }: Props) {
  const [state, action, pending] = useActionState(creerDiffusion, undefined);
  const [fichiers, setFichiers] = useState<File[]>([]);
  const [titre, setTitre] = useState(doc?.titre ?? "");
  const input = useRef<HTMLInputElement>(null);
  const total = fichiers.reduce((s, f) => s + f.size, 0);
  const trop = total > maxEnvoi ? `L’envoi fait ${mo(total)} Mo : retirez un fichier pour rester sous ${mo(maxEnvoi)} Mo.` : fichiers.length > maxFichiers ? `${maxFichiers} fichiers au maximum par envoi.` : "";

  function ajouter(liste: FileList | null) {
    const nouveaux = [...(liste ?? [])];
    if (input.current) input.current.value = "";
    if (!nouveaux.length) return;
    setFichiers((s) => [...s, ...nouveaux.filter((n) => !s.some((x) => x.name === n.name && x.size === n.size))]);
    if (!titre) setTitre(nouveaux[0].name.replace(/\.\w+$/, "").replace(/_/g, " "));
  }

  return (
    <form
      onSubmit={(e) => {
        // Envoi manuel : le formulaire garde sa saisie et ses fichiers si le serveur refuse.
        e.preventDefault();
        if (trop) return;
        const fd = new FormData(e.currentTarget);
        fichiers.forEach((f) => fd.append("fichiers", f));
        startTransition(() => action(fd));
      }}
    >
      <div className="fields">
        <div className="field full">
          <span className="label" id="l-fichiers">Documents <span className="hint">· le PDF s’ouvre sur tous les téléphones</span></span>
          {(doc || fichiers.length > 0) && (
            <ul className="fichiers" aria-labelledby="l-fichiers">
              {doc && <li><FileText size={20} /><span><b>{doc.nom}</b><span className="muted">Document qualité</span></span></li>}
              {fichiers.map((f) => (
                <li key={f.name + f.size}>
                  <FileText size={20} />
                  <span>
                    <b>{f.name}</b>
                    <span className="muted">{f.size < 1024 * 1024 ? `${Math.max(1, Math.round(f.size / 1024))} Ko` : `${mo(f.size)} Mo`}</span>
                    {estCourriel(f) && <span className="field-err">Un e-mail ne s’ouvre pas sur la plupart des téléphones et montre les coordonnées des correspondants. Joignez plutôt ses pièces jointes.</span>}
                  </span>
                  <button type="button" className="iconbtn" aria-label={`Retirer ${f.name}`} onClick={() => setFichiers((s) => s.filter((x) => x !== f))}><X size={18} /></button>
                </li>
              ))}
            </ul>
          )}
          <label className="photobtn">
            <FilePlus2 size={18} /> {doc || fichiers.length ? "Ajouter un autre fichier" : "Choisir des fichiers"}
            <input ref={input} type="file" multiple className="visually-hidden" onChange={(e) => ajouter(e.target.files)} />
          </label>
          {trop && <p className="field-err" role="alert">{trop}</p>}
        </div>
        {doc && <input type="hidden" name="documentId" value={doc.id} />}
        <div className="field full">
          <label htmlFor="d-titre">Titre <span aria-hidden="true">*</span></label>
          <input id="d-titre" name="titre" value={titre} onChange={(e) => setTitre(e.target.value)} maxLength={200} required />
        </div>
        <div className="field">
          <label htmlFor="d-cat">Catégorie <span aria-hidden="true">*</span></label>
          <select id="d-cat" name="categorie" required defaultValue="">
            <option value="">Choisir…</option>
            {categories.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="d-lim">À lire avant le <span className="hint">· facultatif</span></label>
          <input id="d-lim" name="dateLimite" type="date" min={aujourdhui} />
        </div>
        <div className="field full">
          <label htmlFor="d-msg">Message <span className="hint">· facultatif : ce qu’il faut retenir, pour quelle mission</span></label>
          <textarea id="d-msg" name="message" maxLength={4000} />
        </div>
      </div>
      <Destinataires candidats={candidats} />
      {state?.error && <div className="alert error" role="alert" style={{ margin: "18px 0 0" }}>{state.error}</div>}
      <div className="formbar">
        <button className="btn btn-primary" type="submit" disabled={pending || !!trop}><Send size={18} /> {pending ? "Envoi en cours…" : "Envoyer"}</button>
      </div>
    </form>
  );
}
