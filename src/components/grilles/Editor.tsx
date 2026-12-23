"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { ArrowDown, ArrowUp, Copy, Play, Plus, Trash2 } from "lucide-react";
import { dupliquerGrille, enregistrerGrille, supprimerGrille } from "@/app/(app)/grilles/actions";
import {
  CATEGORIES, CIBLES, CONDITIONS, FREQUENCES, ITEM_TYPES, REPONSES, nouvelId,
  type Champ, type Condition, type GrilleInput, type Item, type ItemType, type Reponse, type Section,
} from "@/lib/grilles";

type Props = { id: string | null; initial: GrilleInput; version: number; used: number; canEdit: boolean; canDelete: boolean; created: boolean };

function move<T>(arr: T[], i: number, d: -1 | 1) {
  const j = i + d;
  if (j < 0 || j >= arr.length) return arr;
  const c = [...arr];
  [c[i], c[j]] = [c[j], c[i]];
  return c;
}

export function Editor({ id, initial, version, used, canEdit, canDelete, created }: Props) {
  const [g, setG] = useState<GrilleInput>(initial);
  const [dirty, setDirty] = useState(false);
  const [state, action, pending] = useActionState(enregistrerGrille.bind(null, id), undefined);
  const s = g.structure;
  const ro = !canEdit;

  const setMeta = (patch: Partial<GrilleInput>) => { setG((x) => ({ ...x, ...patch })); setDirty(true); };
  const setS = (patch: Partial<GrilleInput["structure"]>) => { setG((x) => ({ ...x, structure: { ...x.structure, ...patch } })); setDirty(true); };
  const setSections = (f: (secs: Section[]) => Section[]) => setS({ sections: f(s.sections) });
  const setSection = (si: number, patch: Partial<Section>) => setSections((secs) => secs.map((x, k) => (k === si ? { ...x, ...patch } : x)));
  const setItem = (si: number, ii: number, patch: Partial<Item>) =>
    setSections((secs) => secs.map((x, k) => (k === si ? { ...x, items: x.items.map((it, m) => (m === ii ? { ...it, ...patch } : it)) } : x)));
  const setChamp = (ci: number, patch: Partial<Champ>) => setS({ entete: s.entete.map((c, k) => (k === ci ? { ...c, ...patch } : c)) });

  const nbPoints = s.sections.reduce((a, x) => a + x.items.length, 0);
  const total = s.sections.reduce((a, x) => a + x.items.reduce((b, it) => b + (it.type === "note" ? it.points ?? 0 : 0), 0), 0);
  const notation = total > 0;

  return (
    <form
      className="editor"
      action={(fd) => {
        fd.set("grille", JSON.stringify(g));
        setDirty(false);
        return action(fd);
      }}
    >
      <div className="pagehead">
        <div>
          <h1>{id ? g.titre || "Grille sans titre" : "Nouvelle grille"}</h1>
          {id && <p>Version {version} · {nbPoints} points{notation ? ` · ${total} points de barème` : ""} · remplie {used} fois</p>}
        </div>
        {id && (
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            {g.actif && <Link className="btn btn-ghost" href={`/controles/nouveau?grille=${id}`}><Play size={18} /> Remplir</Link>}
            {canEdit && <button className="btn btn-ghost" type="submit" formAction={dupliquerGrille.bind(null, id)} formNoValidate><Copy size={18} /> Dupliquer</button>}
          </div>
        )}
      </div>

      {(created || state?.ok) && !dirty && <div className="alert success" role="status">Grille enregistrée.</div>}
      {state?.error && <div className="alert error" role="alert">{state.error}</div>}
      {used > 0 && canEdit && <p className="alert info">Cette grille a déjà été remplie : vos modifications créeront une nouvelle version, les contrôles passés restent inchangés.</p>}

      <fieldset className="block" disabled={ro}>
        <legend>Identité</legend>
        <div className="fields">
          <div className="field full">
            <label htmlFor="g-titre">Titre *</label>
            <input id="g-titre" value={g.titre} onChange={(e) => setMeta({ titre: e.target.value })} required />
          </div>
          <div className="field">
            <label htmlFor="g-code">Référence</label>
            <input id="g-code" value={g.code ?? ""} onChange={(e) => setMeta({ code: e.target.value })} placeholder="EN-LOG 004" />
          </div>
          <div className="field">
            <label htmlFor="g-cat">Catégorie</label>
            <select id="g-cat" value={g.categorie} onChange={(e) => setMeta({ categorie: e.target.value as GrilleInput["categorie"] })}>
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="g-freq">Fréquence</label>
            <select id="g-freq" value={g.frequence} onChange={(e) => setMeta({ frequence: e.target.value as GrilleInput["frequence"] })}>
              {FREQUENCES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="g-cible">Ce qu’on contrôle</label>
            <select id="g-cible" value={g.cible} onChange={(e) => setMeta({ cible: e.target.value as GrilleInput["cible"] })}>
              {Object.entries(CIBLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <label className="check field">
            <input type="checkbox" checked={g.actif} onChange={(e) => setMeta({ actif: e.target.checked })} /> Proposée sur le terrain
          </label>
        </div>
      </fieldset>

      <fieldset className="block" disabled={ro}>
        <legend>Déroulé</legend>
        <div className="fields">
          {s.fiche && (
            <div className="field full">
              <label htmlFor="g-rev">Date et indice imprimés sur la fiche PDF</label>
              <input id="g-rev" maxLength={60} value={s.fiche.revision ?? ""} onChange={(e) => setS({ fiche: { ...s.fiche!, revision: e.target.value || undefined } })} placeholder="15/10/2025 (4)" />
              <span className="hint">À mettre à jour quand vous modifiez le contenu de la fiche.</span>
            </div>
          )}
          <div className="field full">
            <label htmlFor="g-consigne">Consigne à accepter avant de commencer <span className="hint">· facultatif</span></label>
            <textarea id="g-consigne" rows={3} value={s.consigne ?? ""} onChange={(e) => setS({ consigne: e.target.value })} />
          </div>
          <div className="field full">
            <span className="label">Réponses proposées pour les points « conforme / non conforme »</span>
            <div className="checks">
              {(Object.keys(REPONSES) as Reponse[]).map((r) => (
                <label key={r} className="check">
                  <input
                    type="checkbox"
                    disabled={r === "conforme" || r === "non_conforme"}
                    checked={s.reponses.includes(r)}
                    onChange={(e) => setS({ reponses: (Object.keys(REPONSES) as Reponse[]).filter((x) => (x === r ? e.target.checked : s.reponses.includes(x))) })}
                  />
                  {REPONSES[r]}
                </label>
              ))}
            </div>
          </div>
          <label className="check field full">
            <input type="checkbox" checked={s.signature} onChange={(e) => setS({ signature: e.target.checked })} /> Signature obligatoire avant l’envoi
          </label>
          <label className="check field full">
            <input type="checkbox" checked={!!s.encadrement} onChange={(e) => setS({ encadrement: e.target.checked || undefined })} /> Réservée à l’encadrement, invisible pour les salariés
          </label>
        </div>
      </fieldset>

      <fieldset className="block" disabled={ro}>
        <legend>Informations demandées au début</legend>
        <p className="muted">Exemples : équipe, météo, kilométrage. Le véhicule, le site ou la personne sont demandés automatiquement.</p>
        {s.entete.map((c, ci) => (
          <div key={c.id} className="row-edit">
            <div className="field">
              <label htmlFor={`c-${c.id}`}>Libellé</label>
              <input id={`c-${c.id}`} value={c.libelle} onChange={(e) => setChamp(ci, { libelle: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor={`ct-${c.id}`}>Type</label>
              <select id={`ct-${c.id}`} value={c.type} onChange={(e) => setChamp(ci, { type: e.target.value as Champ["type"] })}>
                <option value="texte">Texte</option><option value="nombre">Nombre</option><option value="date">Date</option><option value="choix">Liste de choix</option>
              </select>
            </div>
            {c.type === "choix" && (
              <div className="field">
                <label htmlFor={`co-${c.id}`}>Choix <span className="hint">· séparés par « ; »</span></label>
                <input id={`co-${c.id}`} value={(c.options ?? []).join(" ; ")} onChange={(e) => setChamp(ci, { options: e.target.value.split(";").map((x) => x.trim()).filter(Boolean) })} />
              </div>
            )}
            <label className="check"><input type="checkbox" checked={!!c.obligatoire} onChange={(e) => setChamp(ci, { obligatoire: e.target.checked })} /> Obligatoire</label>
            <button type="button" className="iconbtn" aria-label={`Retirer ${c.libelle || "ce champ"}`} onClick={() => setS({ entete: s.entete.filter((_, k) => k !== ci) })}><Trash2 size={18} /></button>
          </div>
        ))}
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setS({ entete: [...s.entete, { id: nouvelId("e"), libelle: "", type: "texte" }] })}><Plus size={16} /> Ajouter une information</button>
      </fieldset>

      {s.sections.map((sec, si) => (
        <fieldset key={sec.id} className="block" disabled={ro}>
          <legend>Section {si + 1}</legend>
          <div className="row-edit">
            <div className="field grow">
              <label htmlFor={`s-${sec.id}`}>Titre de la section</label>
              <input id={`s-${sec.id}`} value={sec.titre} onChange={(e) => setSection(si, { titre: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor={`sc-${sec.id}`}>Afficher seulement si</label>
              <select id={`sc-${sec.id}`} value={sec.condition ?? ""} onChange={(e) => setSection(si, { condition: (e.target.value || undefined) as Condition | undefined })}>
                <option value="">Toujours</option>
                {Object.entries(CONDITIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div className="tools">
              <button type="button" className="iconbtn" aria-label="Monter la section" onClick={() => setSections((x) => move(x, si, -1))}><ArrowUp size={18} /></button>
              <button type="button" className="iconbtn" aria-label="Descendre la section" onClick={() => setSections((x) => move(x, si, 1))}><ArrowDown size={18} /></button>
              <button type="button" className="iconbtn" aria-label="Supprimer la section" onClick={() => setSections((x) => x.filter((_, k) => k !== si))}><Trash2 size={18} /></button>
            </div>
          </div>
          <ol className="items-edit">
            {sec.items.map((it, ii) => (
              <li key={it.id}>
                <div className="row-edit">
                  <div className="field grow">
                    <label htmlFor={`i-${it.id}`}>Point {ii + 1}</label>
                    <input id={`i-${it.id}`} value={it.libelle} onChange={(e) => setItem(si, ii, { libelle: e.target.value })} placeholder="Ce qu’il faut vérifier" />
                  </div>
                  <div className="field">
                    <label htmlFor={`it-${it.id}`}>Réponse</label>
                    <select id={`it-${it.id}`} value={it.type} onChange={(e) => setItem(si, ii, { type: e.target.value as ItemType, points: e.target.value === "note" ? it.points ?? 2 : undefined })}>
                      {Object.entries(ITEM_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </div>
                  {it.type === "note" && (
                    <div className="field narrow">
                      <label htmlFor={`ip-${it.id}`}>Sur</label>
                      <input id={`ip-${it.id}`} type="number" min={1} max={100} inputMode="numeric" value={it.points ?? ""} onChange={(e) => setItem(si, ii, { points: Number(e.target.value) || undefined })} />
                    </div>
                  )}
                  <div className="tools">
                    <button type="button" className="iconbtn" aria-label={`Monter le point ${ii + 1}`} onClick={() => setSection(si, { items: move(sec.items, ii, -1) })}><ArrowUp size={18} /></button>
                    <button type="button" className="iconbtn" aria-label={`Descendre le point ${ii + 1}`} onClick={() => setSection(si, { items: move(sec.items, ii, 1) })}><ArrowDown size={18} /></button>
                    <button type="button" className="iconbtn" aria-label={`Supprimer le point ${ii + 1}`} onClick={() => setSection(si, { items: sec.items.filter((_, k) => k !== ii) })}><Trash2 size={18} /></button>
                  </div>
                </div>
                <details className="more">
                  <summary>Options{[it.aide && "aide", it.date && "date de validité", it.commentaire && it.commentaire !== "si_ecart" && "commentaire", it.fige && "sans objet d’office", it.condition && "condition", it.facultatif && "facultatif"].filter(Boolean).map((x) => ` · ${x}`).join("")}</summary>
                  <div className="fields">
                    <div className="field full">
                      <label htmlFor={`ia-${it.id}`}>Aide affichée sous le point</label>
                      <textarea id={`ia-${it.id}`} rows={(it.aide?.length ?? 0) > 120 ? 5 : 2} value={it.aide ?? ""} onChange={(e) => setItem(si, ii, { aide: e.target.value || undefined })} />
                    </div>
                    <div className="field">
                      <label htmlFor={`ir-${it.id}`}>Numéro, règle d’or ou rubrique</label>
                      <input id={`ir-${it.id}`} maxLength={80} value={it.repere ?? ""} onChange={(e) => setItem(si, ii, { repere: e.target.value || undefined })} />
                    </div>
                    {s.fiche && (
                      <div className="field">
                        <label htmlFor={`iq-${it.id}`}>Observation préimprimée</label>
                        <input id={`iq-${it.id}`} maxLength={400} value={it.precision ?? ""} onChange={(e) => setItem(si, ii, { precision: e.target.value || undefined })} />
                      </div>
                    )}
                    {it.type === "conformite" && (
                      <>
                        <label className="check"><input type="checkbox" checked={!!it.date} onChange={(e) => setItem(si, ii, { date: e.target.checked || undefined })} /> Date de validité obligatoire</label>
                        <div className="field">
                          <label htmlFor={`im-${it.id}`}>Commentaire</label>
                          <select id={`im-${it.id}`} value={it.commentaire ?? "si_ecart"} onChange={(e) => setItem(si, ii, { commentaire: e.target.value === "si_ecart" ? undefined : (e.target.value as Item["commentaire"]) })}>
                            <option value="si_ecart">Seulement en cas d’écart</option>
                            <option value="libre">Possible à chaque fois</option>
                            <option value="toujours">Toujours obligatoire</option>
                          </select>
                        </div>
                        {s.fiche && <label className="check"><input type="checkbox" checked={!!it.fige} onChange={(e) => setItem(si, ii, { fige: e.target.checked || undefined })} /> Sans objet d’office (imprimé, pas demandé)</label>}
                      </>
                    )}
                    <label className="check"><input type="checkbox" checked={!!it.facultatif} onChange={(e) => setItem(si, ii, { facultatif: e.target.checked || undefined })} /> Facultatif</label>
                    <div className="field">
                      <label htmlFor={`ic-${it.id}`}>Afficher seulement si</label>
                      <select id={`ic-${it.id}`} value={it.condition ?? ""} onChange={(e) => setItem(si, ii, { condition: (e.target.value || undefined) as Condition | undefined })}>
                        <option value="">Toujours</option>
                        {Object.entries(CONDITIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                      </select>
                    </div>
                  </div>
                </details>
              </li>
            ))}
          </ol>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setSection(si, { items: [...sec.items, { id: nouvelId(), libelle: "", type: sec.items.at(-1)?.type ?? "conformite", points: sec.items.at(-1)?.points }] })}
          >
            <Plus size={16} /> Ajouter un point
          </button>
        </fieldset>
      ))}
      {canEdit && (
        <button type="button" className="btn btn-ghost" style={{ marginBottom: 24 }} onClick={() => setSections((x) => [...x, { id: nouvelId("s"), titre: "", items: [{ id: nouvelId(), libelle: "", type: "conformite" }] }])}>
          <Plus size={18} /> Ajouter une section
        </button>
      )}

      <fieldset className="block" disabled={ro}>
        <legend>Notation</legend>
        <p className="muted">Pour les évaluations notées (points « note sur un barème »). Le résultat est le dernier seuil atteint en pourcentage.</p>
        <div className="fields">
          <div className="field full">
            <label htmlFor="g-elim">Motifs d’élimination <span className="hint">· un par ligne</span></label>
            <textarea id="g-elim" rows={3} value={s.eliminatoires.join("\n")} onChange={(e) => setS({ eliminatoires: e.target.value.split("\n").map((x) => x.trimStart()).filter((x, i, a) => x || i === a.length - 1) })} />
          </div>
        </div>
        {s.bareme.map((b, bi) => (
          <div key={bi} className="row-edit">
            <div className="field narrow">
              <label htmlFor={`b-${bi}`}>À partir de (%)</label>
              <input id={`b-${bi}`} type="number" min={0} max={100} value={b.min} onChange={(e) => setS({ bareme: s.bareme.map((x, k) => (k === bi ? { ...x, min: Number(e.target.value) } : x)) })} />
            </div>
            <div className="field grow">
              <label htmlFor={`bl-${bi}`}>Résultat</label>
              <input id={`bl-${bi}`} value={b.libelle} onChange={(e) => setS({ bareme: s.bareme.map((x, k) => (k === bi ? { ...x, libelle: e.target.value } : x)) })} />
            </div>
            <button type="button" className="iconbtn" aria-label="Retirer ce seuil" onClick={() => setS({ bareme: s.bareme.filter((_, k) => k !== bi) })}><Trash2 size={18} /></button>
          </div>
        ))}
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setS({ bareme: [...s.bareme, { min: 0, libelle: "" }] })}><Plus size={16} /> Ajouter un seuil</button>
      </fieldset>

      {canEdit && (
        <div className="savebar">
          <span className="muted">{dirty ? "Modifications non enregistrées" : "À jour"}</span>
          <span className="spacer" />
          {canDelete && <DeleteButtons id={id!} used={used} />}
          <button className="btn btn-primary" type="submit" disabled={pending}>{pending ? "Enregistrement…" : "Enregistrer la grille"}</button>
        </div>
      )}
    </form>
  );
}

function DeleteButtons({ id, used }: { id: string; used: number }) {
  const [armed, setArmed] = useState(false);
  const label = used ? "Archiver" : "Supprimer";
  return armed ? (
    <>
      <button className="btn btn-ghost btn-sm" type="button" onClick={() => setArmed(false)}>Annuler</button>
      <button className="btn btn-danger btn-sm" type="submit" formAction={supprimerGrille.bind(null, id)} formNoValidate>Confirmer : {label.toLowerCase()}</button>
    </>
  ) : (
    <button className="btn btn-danger btn-sm" type="button" onClick={() => setArmed(true)}><Trash2 size={16} /> {label}</button>
  );
}

