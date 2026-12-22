import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { Cell } from "@/components/Cell";
import { RiskMatrix } from "@/components/RiskMatrix";
import { getCtx } from "@/lib/context";
import { MODULES, columnLabel, isModuleKey, riskScore } from "@/lib/modules";
import { accesTerrain, can, ownOnly } from "@/lib/permissions";
import { listRecords, refsFor } from "@/lib/records";

export async function generateMetadata({ params }: PageProps<"/[module]">): Promise<Metadata> {
  const { module } = await params;
  return { title: isModuleKey(module) ? MODULES[module].title : "Introuvable" };
}

export default async function ListPage({ params, searchParams }: PageProps<"/[module]">) {
  const { module } = await params;
  if (!isModuleKey(module)) notFound();
  const ctx = await getCtx();
  if (!can(ctx.role, "read", module)) notFound();
  const def = MODULES[module];
  const sp = await searchParams;
  const q = String(sp.q ?? "").trim().toLowerCase();
  const filtre = String(sp.filtre ?? "");
  const societe = String(sp.societe ?? "");
  const parSociete = def.fields.some((f) => f.key === "societeId");

  // Le salarié ne voit que les documents diffusés et ses propres signalements.
  const where: Record<string, unknown> = {};
  if (accesTerrain(ctx.role) && module === "documents") where.statut = "Diffusé";
  if (ownOnly(ctx.role, module)) where.createdById = ctx.userId;

  const all = await listRecords(ctx, module, where);
  const refs = await refsFor(ctx, def, all);
  const labels = Object.fromEntries(Object.entries(refs).map(([m, opts]) => [m, Object.fromEntries(opts.map((o) => [o.id, o.label]))]));
  const statusKey = def.statusField ?? (module === "stock" ? "categorie" : module === "expositions" ? "famille" : undefined);
  const statuses = statusKey ? [...new Set(all.map((r) => r[statusKey]).filter(Boolean).map(String))] : [];
  let rows = all.filter((r) => {
    if (filtre && statusKey && r[statusKey] !== filtre) return false;
    if (societe && r.societeId !== societe) return false;
    if (!q) return true;
    return def.fields.some((f) => String(r[f.key] ?? "").toLowerCase().includes(q));
  });
  if (module === "risques") rows = [...rows].sort((a, b) => riskScore(b as never) - riskScore(a as never));

  const canCreate = can(ctx.role, "create", module);
  const newLabel = `${def.feminine ? "Nouvelle" : "Nouveau"} ${def.one}`;

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>{def.title}</h1>
          <p>{def.intro}</p>
        </div>
        {canCreate && (
          <Link className="btn btn-primary" href={`/${module}/nouveau`}>
            <Plus size={18} /> {module === "signalements" ? "Signaler une situation" : module === "stopwork" ? "Déclarer un arrêt" : newLabel}
          </Link>
        )}
      </div>

      {sp.ok && accesTerrain(ctx.role) && def.reporterThanks && <div className="alert success" role="status">{def.reporterThanks}</div>}

      {module === "risques" && all.length > 0 && (
        <section style={{ marginBottom: 28 }} aria-label="Matrice des risques">
          <RiskMatrix rows={all} />
        </section>
      )}

      {all.length === 0 ? (
        <div className="empty">
          <b>{def.feminine ? "Aucune" : "Aucun"} {def.one} pour le moment</b>
          {def.intro}
          {canCreate && (
            <div>
              <Link className="btn btn-primary" href={`/${module}/nouveau`}><Plus size={18} /> {newLabel}</Link>
            </div>
          )}
        </div>
      ) : (
        <>
          <form className="toolbar" role="search">
            <input type="search" name="q" defaultValue={q} placeholder="Rechercher" aria-label="Rechercher" />
            {statuses.length > 0 && (
              <select name="filtre" defaultValue={filtre} aria-label="Filtrer">
                <option value="">Tous</option>
                {statuses.map((s) => <option key={s}>{s}</option>)}
              </select>
            )}
            {parSociete && (refs.societes?.length ?? 0) > 1 && (
              <select name="societe" defaultValue={societe} aria-label="Société">
                <option value="">Toutes sociétés</option>
                {refs.societes!.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
            )}
            <button className="btn btn-ghost" type="submit">Filtrer</button>
          </form>
          {rows.length === 0 ? (
            <div className="empty"><b>Aucun résultat</b>Modifiez la recherche ou le filtre.</div>
          ) : (
            <div className="tablewrap">
              <table className="stack">
                <thead>
                  <tr>{def.columns.map((c) => <th key={c} scope="col">{columnLabel(def, c)}</th>)}</tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      {def.columns.map((c, i) => (
                        <td key={c} data-label={columnLabel(def, c)} className={c === "description" || c === "titre" ? "clip" : undefined}>
                          {i === 0 ? (
                            <Link className="rowlink" href={`/${module}/${r.id}`}>
                              <Cell def={def} row={r} k={c} labels={labels} />
                              {!r[c] && c !== "score" ? "Sans titre" : null}
                            </Link>
                          ) : (
                            <Cell def={def} row={r} k={c} labels={labels} />
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="muted" style={{ fontSize: "0.875rem", marginTop: 10 }}>
            {rows.length} sur {all.length}
          </p>
        </>
      )}
    </>
  );
}
