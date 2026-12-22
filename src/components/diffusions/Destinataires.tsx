"use client";

import { useState } from "react";
import type { Candidat } from "@/lib/diffusions";

/** Choix des personnes : recherche, filtre par service, tout cocher. */
export function Destinataires({ candidats }: { candidats: Candidat[] }) {
  const [choisis, setChoisis] = useState<ReadonlySet<string>>(new Set());
  const [q, setQ] = useState("");
  const [service, setService] = useState("");
  const services = [...new Set(candidats.map((c) => c.service).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr"));
  const mots = q.trim().toLowerCase();
  const visibles = candidats.filter((c) => (!service || c.service === service) && (!mots || `${c.nom} ${c.detail} ${c.service}`.toLowerCase().includes(mots)));
  const tous = visibles.length > 0 && visibles.every((c) => choisis.has(c.userId));

  function cocher(ids: string[], oui: boolean) {
    const s = new Set(choisis);
    for (const id of ids) if (oui) s.add(id); else s.delete(id);
    setChoisis(s);
  }

  return (
    <fieldset className="dest">
      <legend>Destinataires <span className="muted" aria-live="polite">{choisis.size} sur {candidats.length}</span></legend>
      {/* Les personnes choisies restent envoyées même quand la recherche les masque. */}
      {[...choisis].map((id) => <input key={id} type="hidden" name="dest" value={id} />)}
      <div className="toolbar">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} placeholder="Nom, fonction, société" aria-label="Rechercher une personne" />
        {services.length > 1 && (
          <select value={service} onChange={(e) => setService(e.target.value)} aria-label="Service">
            <option value="">Tous les services</option>
            {services.map((s) => <option key={s}>{s}</option>)}
          </select>
        )}
      </div>
      <label className="check dest-tous">
        <input type="checkbox" checked={tous} disabled={visibles.length === 0} onChange={(e) => cocher(visibles.map((c) => c.userId), e.target.checked)} />
        {mots || service ? `Tout cocher dans ce résultat (${visibles.length})` : `Tout le monde (${candidats.length})`}
      </label>
      <ul>
        {visibles.map((c) => (
          <li key={c.userId}>
            <label className="check">
              <input type="checkbox" checked={choisis.has(c.userId)} onChange={(e) => cocher([c.userId], e.target.checked)} />
              <span><b>{c.nom}</b><span className="muted">{c.detail}</span></span>
            </label>
          </li>
        ))}
        {visibles.length === 0 && <li className="muted">Personne ne correspond.</li>}
      </ul>
    </fieldset>
  );
}
