"use client";

import Link from "next/link";
import { useActionState, useState, type ReactNode } from "react";
import { Copy, ListPlus, Trash2 } from "lucide-react";
import { createLinkedAction, deleteRecord, newDocumentVersion, saveRecord } from "@/app/actions";
import { MODULES, criticite, riskLevel, type Field, type ModuleKey } from "@/lib/modules";
import { frDate } from "@/lib/format";
import { Badge } from "./Cell";
import type { RefOption } from "@/lib/records";

export type Initial = Record<string, string>;

const AUTRE = "__autre__";

type Props = {
  module: ModuleKey;
  id: string | null;
  initial: Initial;
  files: { id: string; nom: string; typeMime: string }[];
  canEdit: boolean;
  canDelete: boolean;
  canCreateAction: boolean;
  canNewVersion: boolean;
  restrictToReporter: boolean;
  saved: boolean;
  linkedActions: { id: string; titre: string; statut: string; responsable?: string; echeance?: Date | null }[];
  refs: Partial<Record<ModuleKey, RefOption[]>>;
  /** Contenu affiché entre le formulaire et les actions liées (lien vers le constat, la fiche d’origine…). */
  aside?: ReactNode;
  /** Noms de l’annuaire proposés dans les champs « responsable », « déclarant »… */
  personnes?: string[];
};

/** Réduit une photo de téléphone avant l’envoi (1600 px, JPEG). */
async function shrink(file: File): Promise<File> {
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

export function RecordForm(p: Props) {
  const def = MODULES[p.module];
  const [state, action, pending] = useActionState(saveRecord.bind(null, p.module, p.id), undefined);
  const [values, setValues] = useState<Initial>(p.initial);
  const [preview, setPreview] = useState<Record<string, string>>({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = (k: string, v: string) => setValues((s) => ({ ...s, [k]: v }));
  const [libre, setLibre] = useState<Record<string, boolean>>({});

  const visible = def.fields.filter((f) => {
    if (p.restrictToReporter) return def.reporterFields!.includes(f.key) || (f.key === def.statusField && p.id);
    if (p.module === "documents" && !p.id && (f.key === "code" || f.key === "version" || f.key === "historique")) return false;
    if (f.type === "readonly" && !values[f.key]) return false;
    return true;
  });

  async function onFile(f: Field, input: HTMLInputElement) {
    const file = input.files?.[0];
    if (!file) return;
    if (f.type === "photo") {
      const small = await shrink(file);
      const dt = new DataTransfer();
      dt.items.add(small);
      input.files = dt.files;
      setPreview((s) => ({ ...s, [f.key]: URL.createObjectURL(small) }));
    }
  }

  function renderField(f: Field) {
    const id = `f-${f.key}`;
    const v = values[f.key] ?? "";
    const disabled = !p.canEdit || (p.restrictToReporter && !!p.id);
    const label = (
      <label htmlFor={f.type === "multi" ? undefined : id} id={`${id}-l`}>
        {f.label}
        {f.required && <span aria-hidden="true"> *</span>}
        {f.hint && <span className="hint"> · {f.hint}</span>}
      </label>
    );
    let control;
    if (f.type === "readonly") {
      control = <div className="readonly" id={id}>{v}</div>;
      if (f.key === "statut") control = <div><Badge value={v} /></div>;
    } else if (f.type === "select") {
      control = (
        <select id={id} name={f.key} value={v} onChange={(e) => set(f.key, e.target.value)} required={f.required} disabled={disabled}>
          <option value="">{f.required ? "Choisir…" : "—"}</option>
          {f.groups
            ? Object.entries(f.groups).map(([g, opts]) => (
                <optgroup key={g} label={g}>
                  {opts.map((o) => <option key={o} value={o}>{o}</option>)}
                </optgroup>
              ))
            : f.options!.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      );
      if (p.restrictToReporter && p.id && f.key === def.statusField) control = <div><Badge value={v} /></div>;
    } else if (f.type === "multi") {
      const chosen = new Set(v.split(", ").filter(Boolean));
      control = (
        <div className="checks" role="group" aria-labelledby={`${id}-l`}>
          {f.options!.map((o) => (
            <label key={o} className="checkopt">
              <input
                type="checkbox"
                name={f.key}
                value={o}
                checked={chosen.has(o)}
                disabled={disabled}
                onChange={(e) => {
                  const next = new Set(chosen);
                  if (e.target.checked) next.add(o);
                  else next.delete(o);
                  set(f.key, f.options!.filter((x) => next.has(x)).join(", "));
                }}
              />
              {o}
            </label>
          ))}
        </div>
      );
    } else if (f.type === "ref") {
      const opts = p.refs[f.ref!] ?? [];
      control = (
        <select id={id} name={f.key} value={v} onChange={(e) => set(f.key, e.target.value)} required={f.required} disabled={disabled}>
          <option value="">{opts.length ? "—" : "Aucune fiche enregistrée"}</option>
          {opts.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
      );
    } else if (f.type === "textarea") {
      control = <textarea id={id} name={f.key} value={v} onChange={(e) => set(f.key, e.target.value)} required={f.required} disabled={disabled} />;
    } else if (f.type === "photo" || f.type === "file") {
      const existing = p.files.find((x) => x.id === v);
      const src = preview[f.key] ?? (existing ? `/api/fichiers/${existing.id}` : "");
      control = (
        <>
          {f.type === "photo" && src && <img className="photo" src={src} alt="Photo jointe" />}
          {f.type === "file" && existing && (
            <a href={`/api/fichiers/${existing.id}`} target="_blank" rel="noreferrer">{existing.nom}</a>
          )}
          {!disabled && (
            <input
              id={id}
              name={f.key}
              type="file"
              accept={f.type === "photo" ? "image/*" : undefined}
              capture={f.type === "photo" && f.key !== "logoId" ? "environment" : undefined}
              onChange={(e) => onFile(f, e.currentTarget)}
            />
          )}
        </>
      );
    } else if (f.suggest && p.personnes?.length && !libre[f.key]) {
      // Choix dans l’annuaire ; « Autre nom… » passe en saisie libre.
      const noms = v && !p.personnes.includes(v) ? [v, ...p.personnes] : p.personnes;
      control = (
        <select
          id={id}
          name={f.key}
          value={v}
          onChange={(e) => {
            if (e.target.value === AUTRE) {
              setLibre((s) => ({ ...s, [f.key]: true }));
              set(f.key, "");
            } else set(f.key, e.target.value);
          }}
          required={f.required}
          disabled={disabled}
        >
          <option value="">{f.required ? "Choisir…" : "—"}</option>
          {noms.map((n) => <option key={n} value={n}>{n}</option>)}
          <option value={AUTRE}>Autre nom…</option>
        </select>
      );
    } else {
      control = (
        <input
          id={id}
          name={f.key}
          autoFocus={!!libre[f.key]}
          list={f.suggest && p.personnes?.length ? "dl-personnes" : undefined}
          autoComplete={f.suggest ? "off" : undefined}
          type={f.type === "int" ? "number" : f.type}
          inputMode={f.type === "int" ? "numeric" : undefined}
          value={v}
          onChange={(e) => set(f.key, e.target.value)}
          required={f.required}
          disabled={disabled}
        />
      );
    }
    const field = (
      <div key={f.key} className={`field${f.full ? " full" : ""}`}>
        {label}
        {control}
      </div>
    );
    return f.section ? [<h2 key={`s-${f.key}`} className="fieldsection">{f.section}</h2>, field] : field;
  }

  const score = p.module === "constats" ? criticite(values) : Number(values.gravite || 0) * Number(values.probabilite || 0);
  const lvl = riskLevel(score);
  const calc = (
    <div key="calc" className="riskcalc" aria-live="polite">
      <span className={`score t-${lvl.tone}`}>{score || "–"}</span>
      {score
        ? `${p.module === "constats" ? "Criticité : niveau" : "Risque"} ${lvl.label.toLowerCase()}`
        : p.module === "constats"
          ? "Criticité : gravité potentielle × probabilité."
          : "Choisissez la gravité et la probabilité pour coter le risque."}
    </div>
  );

  return (
    <>
      {p.saved && !state?.error && <div className="alert success" role="status">Enregistré.</div>}
      {state?.error && <div className="alert error" role="alert">{state.error}</div>}
      {!!p.personnes?.length && (
        <datalist id="dl-personnes">
          {p.personnes.map((n) => <option key={n} value={n} />)}
        </datalist>
      )}
      <form action={action}>
        <div className="fields">
          {visible.map((f) => (p.module === "constats" && f.key === "probabilite" ? [renderField(f), calc] : renderField(f)))}
          {p.module === "risques" && calc}
        </div>
        {(p.canEdit && !(p.restrictToReporter && p.id)) || p.canDelete || p.canCreateAction || p.canNewVersion ? (
          <div className="formbar">
            {p.canEdit && !(p.restrictToReporter && p.id) && (
              <button className="btn btn-primary" type="submit" disabled={pending}>
                {pending ? "Enregistrement…" : !p.id && def.reporterSubmit ? def.reporterSubmit : "Enregistrer"}
              </button>
            )}
            {p.canCreateAction && (
              <button className="btn btn-ghost" type="submit" formAction={createLinkedAction.bind(null, p.module, p.id!)} formNoValidate>
                <ListPlus size={18} /> {p.module === "constats" ? "Ajouter une action" : "Créer une action liée"}
              </button>
            )}
            {p.canNewVersion && (
              <button className="btn btn-ghost" type="submit" formAction={newDocumentVersion.bind(null, p.id!)} formNoValidate>
                <Copy size={18} /> Nouvelle version
              </button>
            )}
            <span className="spacer" />
            {p.canDelete &&
              (confirmDelete ? (
                <>
                  <button className="btn btn-ghost btn-sm" type="button" onClick={() => setConfirmDelete(false)}>Annuler</button>
                  <button className="btn btn-danger btn-sm" type="submit" formAction={deleteRecord.bind(null, p.module, p.id!)} formNoValidate>
                    Confirmer la suppression
                  </button>
                </>
              ) : (
                <button className="btn btn-danger btn-sm" type="button" onClick={() => setConfirmDelete(true)}>
                  <Trash2 size={16} /> Supprimer
                </button>
              ))}
          </div>
        ) : null}
      </form>
      {p.aside}
      {p.linkedActions.length > 0 && (
        <section style={{ marginTop: 32 }}>
          <h2>Actions liées</h2>
          <ul className="feed">
            {p.linkedActions.map((a) => (
              <li key={a.id} style={{ justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                <span>
                  <Link href={`/actions/${a.id}`}>{a.titre}</Link>
                  {(a.responsable || a.echeance) && (
                    <span className="muted" style={{ display: "block", fontSize: "0.875rem" }}>
                      {[a.responsable, a.echeance ? `échéance ${frDate(a.echeance)}` : ""].filter(Boolean).join(" · ")}
                    </span>
                  )}
                </span>
                <Badge value={a.statut} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
