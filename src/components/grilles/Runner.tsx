"use client";

import { startTransition, useActionState, useEffect, useMemo, useRef, useState } from "react";
import { Camera, Check, ChevronLeft, ChevronRight, Clock, List, Minus, Plus, X } from "lucide-react";
import { soumettreReleve } from "@/app/(app)/controles/actions";
import {
  ECARTS, REPONSES, SANCTIONS, bilan, citerneRequise, cleBrouillon, erreurItem, sectionsVisibles, today,
  type Cible, type Item, type Ligne, type Reponse, type ReponseItem, type Reponses, type Sanction, type Structure,
} from "@/lib/grilles";
import { toneOf } from "@/lib/format";
import { SignaturePad } from "./SignaturePad";

type Vehicule = { id: string; immatriculation: string; type: string; flexibles: string | null; attelage: string | null };
type Site = { id: string; nom: string; type: string | null };

type Props = {
  grille: { id: string; titre: string; code: string | null; cible: Cible; version: number; structure: Structure };
  vehicules: Vehicule[];
  sites: Site[];
  /** Noms proposés pendant la saisie des champs « annuaire ». */
  noms?: string[];
  initial: { tracteurId?: string; citerneId?: string; siteId?: string };
  /** Contrôle ouvert depuis « Avant le départ » : brouillon propre à ce jour et à ce véhicule, puis retour au départ. */
  depart?: { cle: string; jour: string };
};

type Draft = {
  v: number;
  tracteurId: string;
  citerneId: string;
  siteId: string;
  evalue: string;
  entete: Record<string, string>;
  reponses: Reponses;
  eliminatoires: string[];
  commentaire: string;
  lu: boolean;
};

const ICONES: Record<Reponse, typeof Check> = { conforme: Check, non_conforme: X, a_reporter: Clock, sans_objet: Minus };
const TRACTEURS = ["Tracteur", "Porteur", "Véhicule léger"];
const CITERNES = ["Citerne", "Semi-remorque", "Porteur"];

async function reduire(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.size < 600_000) return file;
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) return file;
  const s = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * s);
  c.height = Math.round(bmp.height * s);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.82));
  return blob ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
}

export function Runner({ grille, vehicules, sites, noms = [], initial, depart }: Props) {
  const s = grille.structure;
  const key = cleBrouillon(grille.id, grille.version, depart);
  const vide: Draft = {
    v: 1, tracteurId: initial.tracteurId ?? "", citerneId: initial.citerneId ?? "", siteId: initial.siteId ?? "",
    evalue: "", entete: {}, reponses: {}, eliminatoires: [], commentaire: "", lu: !s.consigne,
  };
  const [d, setD] = useState<Draft>(vide);
  const [restaure, setRestaure] = useState(false);
  // -1 : préparation ; 0..n-1 : un point par écran ; n : récapitulatif et signature.
  const [pas, setPas] = useState(-1);
  const [vue, setVue] = useState<"pas" | "liste">("pas");
  const [signature, setSignature] = useState<string | null>(null);
  // Signatures sur place en plus de celle de l’auteur (chauffeur contrôlé), ou motif d’absence.
  const [autres, setAutres] = useState<Record<string, { image?: string | null; absent?: boolean; motif?: string }>>({});
  const [commentaires, setCommentaires] = useState<Record<string, boolean>>({});
  const [tentative, setTentative] = useState(false);
  const photos = useRef(new Map<string, File>());
  const [apercus, setApercus] = useState<Record<string, string>>({});
  const [state, action, pending] = useActionState(soumettreReleve, undefined);
  const titre = useRef<HTMLHeadingElement>(null);

  // Brouillon gardé sur l’appareil : un contrôle interrompu (appel, perte de réseau) reprend où il en était.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const saved = JSON.parse(raw) as Draft;
        if (saved.v === 1 && Object.keys(saved.reponses).length) {
          setD({ ...vide, ...saved }); // eslint-disable-line react-hooks/set-state-in-effect
          setRestaure(true);
        }
      }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(d));
    } catch {}
  }, [d, key]);

  const choisis = useMemo(
    () => [d.tracteurId, d.citerneId].map((id) => vehicules.find((v) => v.id === id)).filter((v): v is Vehicule => !!v),
    [vehicules, d.tracteurId, d.citerneId],
  );
  const sections = useMemo(() => sectionsVisibles(s, choisis, d.entete), [s, choisis, d.entete]);
  const items = useMemo(() => sections.flatMap((sec) => sec.items.map((it) => ({ sec: sec.titre, it }))), [sections]);
  const n = items.length;

  useEffect(() => {
    titre.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [pas, vue]);

  const set = (patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch }));
  const setRep = (id: string, patch: Partial<ReponseItem>) => setD((x) => ({ ...x, reponses: { ...x.reponses, [id]: { ...x.reponses[id], ...patch } } }));

  // ---------- Préparation ----------
  const prepErreurs: string[] = [];
  const citerne = citerneRequise(grille.cible, vehicules.find((v) => v.id === d.tracteurId)?.type);
  if (grille.cible === "tracteur_citerne" && (!d.tracteurId || (citerne && !d.citerneId))) prepErreurs.push("Choisissez le tracteur et la citerne.");
  if (grille.cible === "vehicule" && !d.tracteurId) prepErreurs.push("Choisissez le véhicule.");
  if (grille.cible === "site" && !d.siteId) prepErreurs.push("Choisissez le site.");
  if (grille.cible === "personne" && !d.evalue.trim()) prepErreurs.push("Indiquez la personne évaluée.");
  for (const c of s.entete) if (c.obligatoire && !d.entete[c.id]?.trim()) prepErreurs.push(`« ${c.libelle} » est obligatoire.`);
  if (!d.lu) prepErreurs.push("Lisez et acceptez la consigne.");

  const repondus = items.filter(({ it }) => !erreurItem(it, d.reponses[it.id])).length;
  const premierManquant = items.findIndex(({ it }) => erreurItem(it, d.reponses[it.id]));

  const surPlace = (s.signataires ?? []).filter((x) => x.moment === "sur_place");
  const signe = (id: string) => (autres[id]?.absent ? !!autres[id]?.motif?.trim() : !!autres[id]?.image);

  function suivant() {
    setPas((p) => Math.min(n, p + 1));
  }

  function envoyer() {
    setTentative(true);
    if (premierManquant >= 0 || (s.signature && !signature) || surPlace.some((x) => !signe(x.id))) return;
    const fd = new FormData();
    fd.set(
      "payload",
      JSON.stringify({
        grilleId: grille.id,
        siteId: d.siteId || undefined,
        tracteurId: d.tracteurId || undefined,
        citerneId: d.citerneId || undefined,
        evalue: d.evalue || undefined,
        entete: d.entete,
        reponses: Object.fromEntries(items.map(({ it }) => [it.id, d.reponses[it.id] ?? {}])),
        eliminatoires: d.eliminatoires,
        commentaire: d.commentaire,
        signature: signature ?? undefined,
        signatures: surPlace.map((x) => (autres[x.id]?.absent ? { id: x.id, motif: autres[x.id]?.motif } : { id: x.id, image: autres[x.id]?.image ?? undefined })),
      }),
    );
    if (depart) fd.set("depart", depart.cle);
    for (const { it } of items) {
      const f = photos.current.get(it.id);
      if (f && d.reponses[it.id]?.r && ECARTS.includes(d.reponses[it.id].r!)) fd.set(`photo_${it.id}`, f);
    }
    // Le brouillon reste sur l’appareil jusqu’à la confirmation du serveur (effacé sur la page du rapport).
    startTransition(() => action(fd));
  }

  const head = (
    <div className="run-head">
      <div>
        <p className="run-kicker">{grille.code ? `${grille.code} · ` : ""}{grille.titre}</p>
        {choisis.length > 0 && <p className="muted run-objet">{choisis.map((v) => v.immatriculation).join(" + ")}</p>}
        {d.evalue && <p className="muted run-objet">{d.evalue}</p>}
      </div>
      {pas >= 0 && (
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setVue(vue === "pas" ? "liste" : "pas")} aria-pressed={vue === "liste"}>
          <List size={16} /> {vue === "liste" ? "Un point par écran" : "Tous les points"}
        </button>
      )}
    </div>
  );

  if (pas === -1) {
    const tracteurs = vehicules.filter((v) => TRACTEURS.includes(v.type));
    const concernes = s.typesVehicule?.length ? vehicules.filter((v) => s.typesVehicule!.includes(v.type)) : vehicules;
    const citernes = vehicules.filter((v) => CITERNES.includes(v.type));
    return (
      <div className="run">
        {head}
        <h1 ref={titre} tabIndex={-1}>Avant de commencer</h1>
        {restaure && (
          <div className="alert info" role="status">
            Contrôle repris là où vous l’aviez laissé.{" "}
            <button type="button" className="linkbtn" onClick={() => { setD(vide); setRestaure(false); }}>Tout recommencer</button>
          </div>
        )}
        <div className="fields">
          {(grille.cible === "tracteur_citerne" || grille.cible === "vehicule") && (
            <div className="field">
              <label htmlFor="r-tracteur">{grille.cible === "vehicule" ? "Véhicule" : "Tracteur"} *</label>
              <select id="r-tracteur" value={d.tracteurId} onChange={(e) => set({ tracteurId: e.target.value })}>
                <option value="">Choisir…</option>
                {(grille.cible === "vehicule" ? concernes : tracteurs).map((v) => <option key={v.id} value={v.id}>{v.immatriculation} · {v.type}</option>)}
              </select>
            </div>
          )}
          {grille.cible === "tracteur_citerne" && (
            <div className="field">
              <label htmlFor="r-citerne">Citerne{citerne ? " *" : ""}</label>
              <select id="r-citerne" value={d.citerneId} onChange={(e) => set({ citerneId: e.target.value })}>
                <option value="">Choisir…</option>
                {citernes.map((v) => <option key={v.id} value={v.id}>{v.immatriculation} · {v.type}</option>)}
              </select>
            </div>
          )}
          {grille.cible === "personne" && (
            <>
              <div className="field">
                <label htmlFor="r-evalue">Personne évaluée *</label>
                <input id="r-evalue" value={d.evalue} onChange={(e) => set({ evalue: e.target.value })} autoComplete="off" />
              </div>
              <div className="field">
                <label htmlFor="r-vehicule">Véhicule utilisé</label>
                <select id="r-vehicule" value={d.tracteurId} onChange={(e) => set({ tracteurId: e.target.value })}>
                  <option value="">—</option>
                  {vehicules.map((v) => <option key={v.id} value={v.id}>{v.immatriculation} · {v.type}</option>)}
                </select>
              </div>
            </>
          )}
          {(grille.cible === "site" || sites.length > 0) && (
            <div className="field">
              <label htmlFor="r-site">Site{grille.cible === "site" ? " *" : ""}</label>
              <select id="r-site" value={d.siteId} onChange={(e) => set({ siteId: e.target.value })}>
                <option value="">{grille.cible === "site" ? "Choisir…" : "—"}</option>
                {sites.map((x) => <option key={x.id} value={x.id}>{x.nom}{x.type ? ` · ${x.type}` : ""}</option>)}
              </select>
            </div>
          )}
          {s.entete.map((c) => (
            <div className="field" key={c.id}>
              <label htmlFor={`e-${c.id}`}>{c.libelle}{c.obligatoire ? " *" : ""}</label>
              {c.type === "choix" ? (
                <select id={`e-${c.id}`} value={d.entete[c.id] ?? ""} onChange={(e) => set({ entete: { ...d.entete, [c.id]: e.target.value } })}>
                  <option value="">—</option>
                  {(c.options ?? []).map((o) => <option key={o}>{o}</option>)}
                </select>
              ) : (
                <input
                  id={`e-${c.id}`}
                  list={c.annuaire ? "r-annuaire" : undefined}
                  autoComplete="off"
                  aria-describedby={c.aide ? `ea-${c.id}` : undefined}
                  type={c.type === "date" ? "date" : "text"}
                  inputMode={c.type === "nombre" ? "decimal" : undefined}
                  value={d.entete[c.id] ?? ""}
                  onChange={(e) => set({ entete: { ...d.entete, [c.id]: e.target.value } })}
                />
              )}
              {c.aide && <span className="hint" id={`ea-${c.id}`}>{c.aide}</span>}
            </div>
          ))}
          {s.entete.some((c) => c.annuaire) && <datalist id="r-annuaire">{noms.map((x) => <option key={x} value={x} />)}</datalist>}
        </div>
        {(grille.cible === "tracteur_citerne" || grille.cible === "vehicule") && vehicules.length === 0 && (
          <p className="alert error">Aucun véhicule n’est enregistré. Demandez à votre responsable de compléter la flotte.</p>
        )}
        {s.consigne && (
          <div className="consigne">
            <p>{s.consigne}</p>
            <label className="check">
              <input type="checkbox" checked={d.lu} onChange={(e) => set({ lu: e.target.checked })} /> Lu et approuvé
            </label>
          </div>
        )}
        <div className="run-bar">
          <span className="muted">{n} point{n > 1 ? "s" : ""} à vérifier</span>
          <button type="button" className="btn btn-primary btn-lg" disabled={prepErreurs.length > 0} onClick={() => setPas(premierManquant >= 0 ? premierManquant : 0)}>
            Commencer <ChevronRight size={18} />
          </button>
        </div>
        {prepErreurs.length > 0 && <p className="muted" style={{ fontSize: "0.875rem" }}>{prepErreurs[0]}</p>}
      </div>
    );
  }

  function champsItem(it: Item, compact = false) {
    const rep = d.reponses[it.id] ?? {};
    const err = erreurItem(it, rep);
    const ecart = !!rep.r && ECARTS.includes(rep.r);
    const montrer = tentative || !compact;
    return (
      <>
        {it.type === "conformite" && (
          <div className={`choices${compact ? " compact" : ""}`} role="radiogroup" aria-label={it.libelle}>
            {s.reponses.map((r) => {
              const Icon = ICONES[r];
              return (
                <button
                  key={r}
                  type="button"
                  role="radio"
                  aria-checked={rep.r === r}
                  className={`choice c-${r}`}
                  onClick={() => {
                    setRep(it.id, { r });
                    // Conforme sans autre champ demandé : on passe au point suivant.
                    if (!compact && (r === "conforme" || r === "sans_objet") && !it.date && it.commentaire !== "toujours" && !commentaires[it.id]) setTimeout(suivant, 160);
                  }}
                >
                  <Icon size={compact ? 16 : 22} strokeWidth={2.25} /> {REPONSES[r]}
                </button>
              );
            })}
          </div>
        )}
        {it.type === "note" && (
          <div className={`notes${compact ? " compact" : ""}`} role="radiogroup" aria-label={`${it.libelle}, sur ${it.points}`}>
            {Array.from({ length: (it.points ?? 1) + 1 }, (_, k) => k).map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={rep.note === k}
                className="note"
                onClick={() => {
                  setRep(it.id, { note: k });
                  if (!compact) setTimeout(suivant, 160);
                }}
              >
                {k}
              </button>
            ))}
            <span className="muted">sur {it.points}</span>
          </div>
        )}
        {(it.type === "texte" || it.type === "nombre") && (
          <div className="field">
            <input
              aria-label={it.libelle}
              inputMode={it.type === "nombre" ? "decimal" : undefined}
              value={rep.texte ?? ""}
              onChange={(e) => setRep(it.id, { texte: e.target.value })}
            />
          </div>
        )}
        {it.type === "liste" && <Lignes lignes={rep.lignes ?? []} onChange={(lignes) => setRep(it.id, { lignes })} />}
        {it.type === "conformite" && it.date && rep.r && rep.r !== "sans_objet" && (
          <div className="field">
            <label htmlFor={`d-${it.id}`}>Date de validité *</label>
            <input id={`d-${it.id}`} type="date" value={rep.date ?? ""} min={rep.r === "conforme" ? today() : undefined} onChange={(e) => setRep(it.id, { date: e.target.value })} />
          </div>
        )}
        {it.type === "conformite" && it.sanction && ecart && (
          <div className="field">
            <span className="label" id={`s-${it.id}`}>Suite donnée *</span>
            <div className="choices compact" role="radiogroup" aria-labelledby={`s-${it.id}`}>
              {(Object.keys(SANCTIONS) as Sanction[]).map((k) => (
                <button key={k} type="button" role="radio" aria-checked={rep.sanction === k} className={`choice c-${k === "refuse" ? "non_conforme" : "a_reporter"}`} onClick={() => setRep(it.id, { sanction: k })}>
                  {SANCTIONS[k]}
                </button>
              ))}
            </div>
          </div>
        )}
        {it.commentaire === "libre" && !ecart && !rep.commentaire && !commentaires[it.id] && (
          <button type="button" className="linkbtn" style={{ justifySelf: "start", minHeight: 44 }} onClick={() => setCommentaires((x) => ({ ...x, [it.id]: true }))}>Ajouter un commentaire</button>
        )}
        {it.type === "conformite" && ((rep.r && (ecart || it.commentaire === "toujours")) || (it.commentaire === "libre" && (rep.commentaire || commentaires[it.id]))) && (
          <div className="field">
            <label htmlFor={`c-${it.id}`}>Commentaire{ecart || it.commentaire === "toujours" ? " *" : ""}{ecart ? <span className="hint"> · décrivez le problème</span> : null}</label>
            <textarea id={`c-${it.id}`} value={rep.commentaire ?? ""} onChange={(e) => setRep(it.id, { commentaire: e.target.value })} rows={3} />
          </div>
        )}
        {it.type === "conformite" && ecart && (
          <div className="field">
            <label htmlFor={`p-${it.id}`} className="photobtn">
              <Camera size={18} /> {apercus[it.id] ? "Changer la photo" : "Ajouter une photo"}
            </label>
            <input
              id={`p-${it.id}`}
              className="visually-hidden"
              type="file"
              accept="image/*"
              capture="environment"
              onChange={async (e) => {
                const f = e.currentTarget.files?.[0];
                if (!f) return;
                const small = await reduire(f);
                photos.current.set(it.id, small);
                setApercus((x) => ({ ...x, [it.id]: URL.createObjectURL(small) }));
              }}
            />
            {apercus[it.id] && <img className="photo" src={apercus[it.id]} alt="Photo de l’écart" />}
          </div>
        )}
        {err && montrer && rep && Object.keys(rep).length > 0 && <p className="field-err">{err}</p>}
      </>
    );
  }

  // ---------- Vue d’ensemble (tous les points) ----------
  if (vue === "liste" && pas < n) {
    return (
      <div className="run">
        {head}
        <h1 ref={titre} tabIndex={-1}>Tous les points</h1>
        <p className="muted">{repondus} sur {n} renseignés</p>
        {sections.map((sec) => (
          <section key={sec.id} className="run-section">
            <h2>{sec.titre}</h2>
            <ol className="run-list">
              {sec.items.map((it) => {
                const idx = items.findIndex((x) => x.it.id === it.id);
                return (
                  <li key={it.id} className={erreurItem(it, d.reponses[it.id]) ? "todo" : "done"}>
                    <button type="button" className="linkbtn run-label" onClick={() => { setPas(idx); setVue("pas"); }}>{it.repere && <span className="repere">{it.repere}</span>}{it.libelle}</button>
                    {champsItem(it, true)}
                  </li>
                );
              })}
            </ol>
          </section>
        ))}
        <div className="run-bar">
          <span />
          <button type="button" className="btn btn-primary btn-lg" onClick={() => { setPas(n); setVue("pas"); }}>Terminer <ChevronRight size={18} /></button>
        </div>
      </div>
    );
  }

  // ---------- Récapitulatif, signature, envoi ----------
  if (pas >= n) {
    const b = bilan(s, sections, d.reponses, d.eliminatoires);
    const manque = premierManquant >= 0;
    return (
      <div className="run">
        {head}
        <h1 ref={titre} tabIndex={-1}>Récapitulatif</h1>
        <div className="recap">
          <div><b>{repondus}/{n}</b><span>points renseignés</span></div>
          <div className={b.ecarts.length ? "bad" : "good"}><b>{b.ecarts.length}</b><span>écart{b.ecarts.length > 1 ? "s" : ""}</span></div>
          {b.scoreMax !== null && <div><b>{b.pourcentage} %</b><span>{b.score} / {b.scoreMax} points</span></div>}
          <div className={b.elimine || ["critical", "high"].includes(toneOf(b.resultat)) ? "bad" : "good"}><b className="small">{b.resultat}</b><span>résultat</span></div>
        </div>
        {manque && (
          <div className="alert error" role="alert">
            Il reste des points à renseigner.{" "}
            <button type="button" className="linkbtn" onClick={() => setPas(premierManquant)}>Aller au premier : {items[premierManquant].it.libelle}</button>
          </div>
        )}
        {b.ecarts.length > 0 && (
          <section className="run-section">
            <h2>Écarts constatés</h2>
            <p className="muted">Chaque écart sera ajouté au plan d’actions.</p>
            <ul className="ecarts">
              {b.ecarts.map((e) => (
                <li key={e.item.id}>
                  <b>{e.item.repere && <span className="repere">{e.item.repere}</span>}{e.item.libelle}</b>
                  <span>{e.rep.r ? REPONSES[e.rep.r] : "Non conforme"}{e.rep.commentaire ? ` · ${e.rep.commentaire}` : ""}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {s.eliminatoires.length > 0 && (
          <section className="run-section">
            <h2>Motifs d’élimination</h2>
            <p className="muted">Cochez s’il y a lieu : l’évaluation est alors un échec.</p>
            {s.eliminatoires.map((e) => (
              <label key={e} className="check">
                <input
                  type="checkbox"
                  checked={d.eliminatoires.includes(e)}
                  onChange={(ev) => set({ eliminatoires: ev.target.checked ? [...d.eliminatoires, e] : d.eliminatoires.filter((x) => x !== e) })}
                />
                {e}
              </label>
            ))}
          </section>
        )}
        <div className="field" style={{ marginTop: 20 }}>
          <label htmlFor="r-com">Commentaire général</label>
          <textarea id="r-com" value={d.commentaire} onChange={(e) => set({ commentaire: e.target.value })} rows={3} />
        </div>
        {s.signature && (
          <div style={{ marginTop: 20 }}>
            <SignaturePad value={signature} onChange={setSignature} label={s.signatureLibelle ?? (grille.cible === "personne" ? "Signature de l’examinateur" : "Signature")} />
            {tentative && !signature && <p className="field-err">La signature est obligatoire.</p>}
          </div>
        )}
        {surPlace.map((x) => {
          const a = autres[x.id] ?? {};
          const maj = (patch: typeof a) => setAutres((y) => ({ ...y, [x.id]: { ...y[x.id], ...patch } }));
          return (
            <div key={x.id} style={{ marginTop: 20 }}>
              {!a.absent && <SignaturePad value={a.image ?? null} onChange={(image) => maj({ image })} label={x.libelle} />}
              <label className="check">
                <input type="checkbox" checked={!!a.absent} onChange={(e) => maj({ absent: e.target.checked, image: null })} /> {x.libelle} : absente ou refusée
              </label>
              {a.absent && (
                <div className="field">
                  <label htmlFor={`m-${x.id}`}>Motif *</label>
                  <input id={`m-${x.id}`} value={a.motif ?? ""} onChange={(e) => maj({ motif: e.target.value })} />
                </div>
              )}
              {tentative && !signe(x.id) && <p className="field-err">{a.absent ? "Indiquez le motif." : `${x.libelle} : signez, ou indiquez pourquoi elle manque.`}</p>}
            </div>
          );
        })}
        {state?.error && <div className="alert error" role="alert" style={{ marginTop: 16 }}>{state.error}</div>}
        <div className="run-bar">
          <button type="button" className="btn btn-ghost" onClick={() => setPas(n - 1)}><ChevronLeft size={18} /> Retour</button>
          <button type="button" className="btn btn-primary btn-lg" disabled={pending} onClick={envoyer}>
            {pending ? "Envoi…" : "Valider et envoyer"}
          </button>
        </div>
      </div>
    );
  }

  // ---------- Un point par écran ----------
  const { sec, it } = items[pas];
  const err = erreurItem(it, d.reponses[it.id]);
  return (
    <div className="run">
      {head}
      <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={n} aria-valuenow={pas + 1} aria-label="Avancement">
        <i style={{ transform: `scaleX(${(pas + 1) / n})` }} />
      </div>
      <p className="run-count"><span>{sec}{it.repere ? ` · ${/^\d+$/.test(it.repere) ? `n° ${it.repere}` : it.repere}` : ""}</span><span>{pas + 1} / {n}</span></p>
      <h1 ref={titre} tabIndex={-1} className="run-item" key={it.id}>{it.libelle}</h1>
      {it.aide && <p className="muted run-aide">{it.aide}</p>}
      {it.precision && <p className="muted run-aide">{it.precision}</p>}
      <div className="run-body" key={`b-${it.id}`}>{champsItem(it)}</div>
      <div className="run-bar">
        <button type="button" className="btn btn-ghost" onClick={() => setPas(pas - 1)}><ChevronLeft size={18} /> {pas === 0 ? "Préparation" : "Précédent"}</button>
        <button type="button" className="btn btn-primary btn-lg" disabled={!!err} onClick={suivant}>
          {pas === n - 1 ? "Terminer" : "Suivant"} <ChevronRight size={18} />
        </button>
      </div>
    </div>
  );
}

function Lignes({ lignes, onChange }: { lignes: Ligne[]; onChange: (l: Ligne[]) => void }) {
  const maj = (i: number, patch: Partial<Ligne>) => onChange(lignes.map((l, k) => (k === i ? { ...l, ...patch } : l)));
  return (
    <div className="lignes">
      {lignes.length === 0 && <p className="muted">Aucune ligne pour le moment.</p>}
      {lignes.map((l, i) => (
        <fieldset key={i} className="ligne">
          <legend>Ligne {i + 1}</legend>
          <div className="fields">
            <div className="field">
              <label htmlFor={`l${i}-n`}>Numéro</label>
              <input id={`l${i}-n`} value={l.numero} onChange={(e) => maj(i, { numero: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor={`l${i}-d`}>Date de validité</label>
              <input id={`l${i}-d`} type="date" value={l.date} onChange={(e) => maj(i, { date: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor={`l${i}-e`}>État</label>
              <select id={`l${i}-e`} value={l.etat} onChange={(e) => maj(i, { etat: e.target.value as Ligne["etat"] })}>
                <option value="">Choisir…</option>
                <option value="conforme">Conforme</option>
                <option value="non_conforme">Non conforme</option>
              </select>
            </div>
            {l.etat === "non_conforme" && (
              <div className="field full">
                <label htmlFor={`l${i}-c`}>Commentaire *</label>
                <textarea id={`l${i}-c`} rows={2} value={l.commentaire} onChange={(e) => maj(i, { commentaire: e.target.value })} />
              </div>
            )}
          </div>
          <button type="button" className="btn btn-danger btn-sm" onClick={() => onChange(lignes.filter((_, k) => k !== i))}>Retirer</button>
        </fieldset>
      ))}
      <button type="button" className="btn btn-ghost" onClick={() => onChange([...lignes, { numero: "", date: "", etat: "", commentaire: "" }])}>
        <Plus size={18} /> Ajouter une ligne
      </button>
    </div>
  );
}
