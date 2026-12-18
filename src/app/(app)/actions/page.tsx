import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, Plus } from "lucide-react";
import { Badge, DueDate } from "@/components/Cell";
import { getCtx } from "@/lib/context";
import { FAMILLES_CATEGORIE, MODULES } from "@/lib/modules";
import { can } from "@/lib/permissions";
import { VUES, chargerPlan, filtresEnQuery, indicateurs, lireFiltres, type Vue } from "@/lib/plan-actions";

export const metadata: Metadata = { title: "Plan d’actions" };

const MAX_LIGNES = 200;

function Barres({ titre, data }: { titre: string; data: [string, { total: number; closes: number }][] }) {
  const max = Math.max(1, ...data.map(([, v]) => v.total));
  return (
    <section className="panel" aria-label={titre}>
      <h2>{titre}</h2>
      {data.length === 0 ? (
        <p className="muted">Aucune action.</p>
      ) : (
        <ul className="bars">
          {data.slice(0, 8).map(([k, v]) => (
            <li key={k}>
              <span className="clip" title={k}>{k}</span>
              <span className="track" aria-hidden="true">
                <span className="done" style={{ width: `${(v.closes / max) * 100}%` }} />
                <span className="open" style={{ width: `${((v.total - v.closes) / max) * 100}%` }} />
              </span>
              <span className="n">{v.closes} / {v.total} clôturées</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default async function PlanActionsPage({ searchParams }: PageProps<"/actions">) {
  const ctx = await getCtx();
  if (!can(ctx.role, "read", "actions")) notFound();
  const f = lireFiltres(await searchParams);
  const plan = await chargerPlan(ctx, f);
  const lignes = plan.parVue[f.vue];
  const k = indicateurs(plan.lignes, plan.nomClient);
  const canCreate = can(ctx.role, "create", "actions");
  const filtre = !!(f.q || f.famille || f.categorie || f.client || f.responsable || f.annee || f.societe);

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>Plan d’actions</h1>
          <p>{MODULES.actions.intro}</p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <a className="btn btn-ghost" href={`/api/plan-actions/export${filtresEnQuery(f)}`} download>
            <Download size={18} /> Exporter EN-QUA 011
          </a>
          {can(ctx.role, "create", "constats") && (
            <Link className="btn btn-ghost" href="/constats/nouveau"><Plus size={18} /> Nouveau constat</Link>
          )}
          {canCreate && <Link className="btn btn-primary" href="/actions/nouveau"><Plus size={18} /> Nouvelle action</Link>}
        </div>
      </div>

      <div className="stats four">
        <Link className="stat" href={`/actions${filtresEnQuery(f, { vue: "ouvertes" })}`}>
          <span className="l">Actions ouvertes</span>
          <span className="v">{plan.parVue.ouvertes.length}</span>
        </Link>
        <Link className="stat" href={`/actions${filtresEnQuery(f, { vue: "retard" })}`}>
          <span className="l">En retard</span>
          <span className="v" style={plan.parVue.retard.length ? { color: "var(--critical)" } : undefined}>{plan.parVue.retard.length}</span>
        </Link>
        <Link className="stat" href={`/actions${filtresEnQuery(f, { vue: "efficacite" })}`}>
          <span className="l">Efficacité à vérifier</span>
          <span className="v">{plan.parVue.efficacite.length}</span>
        </Link>
        <div className="stat">
          <span className="l">Délai moyen de clôture</span>
          <span className="v">{k.delaiMoyen === null ? "–" : `${k.delaiMoyen} j`}</span>
          <span className="l">
            {k.tauxCloture === null ? "Aucune action" : `${k.tauxCloture} % clôturées`}
            {k.tauxDansLesDelais !== null && ` · ${k.tauxDansLesDelais} % dans les délais`}
          </span>
        </div>
      </div>

      <form className="toolbar" role="search">
        <input type="hidden" name="vue" value={f.vue} />
        <input type="search" name="q" defaultValue={f.q} placeholder="Rechercher une action, un constat, un lieu" aria-label="Rechercher" />
        <select name="famille" defaultValue={f.famille} aria-label="Famille">
          <option value="">Toutes familles</option>
          {Object.keys(FAMILLES_CATEGORIE).map((x) => <option key={x}>{x}</option>)}
        </select>
        <select name="categorie" defaultValue={f.categorie} aria-label="Catégorie">
          <option value="">Toutes catégories</option>
          {Object.entries(FAMILLES_CATEGORIE).map(([fam, cats]) => (
            <optgroup key={fam} label={fam}>
              {cats.map((c) => <option key={c}>{c}</option>)}
            </optgroup>
          ))}
        </select>
        {plan.societes.length > 1 && (
          <select name="societe" defaultValue={f.societe} aria-label="Société">
            <option value="">Toutes sociétés</option>
            {plan.societes.map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}
          </select>
        )}
        <select name="client" defaultValue={f.client} aria-label="Client">
          <option value="">Tous clients</option>
          {plan.clients.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
        </select>
        <select name="responsable" defaultValue={f.responsable} aria-label="Responsable">
          <option value="">Tous responsables</option>
          {plan.responsables.map((r) => <option key={r}>{r}</option>)}
        </select>
        <select name="annee" defaultValue={f.annee} aria-label="Année">
          <option value="">Toutes années</option>
          {plan.annees.map((a) => <option key={a}>{a}</option>)}
        </select>
        <button className="btn btn-ghost" type="submit">Filtrer</button>
        {filtre && <Link className="btn btn-ghost" href={`/actions${filtresEnQuery({ ...f, q: "", famille: "", categorie: "", client: "", responsable: "", annee: "", societe: "" })}`}>Effacer</Link>}
      </form>

      <nav className="views" aria-label="Vues du plan d’actions">
        {(Object.keys(VUES) as Vue[]).map((v) => (
          <Link key={v} href={`/actions${filtresEnQuery(f, { vue: v })}`} aria-current={f.vue === v ? "page" : undefined}>
            {VUES[v]}<span className="n">{plan.parVue[v].length}</span>
          </Link>
        ))}
      </nav>

      {lignes.length === 0 ? (
        <div className="empty">
          <b>{f.vue === "retard" ? "Aucune action en retard" : f.vue === "efficacite" ? "Aucune efficacité à vérifier" : "Aucune action"}</b>
          {filtre ? "Modifiez la recherche ou les filtres." : "Les écarts de contrôle, incidents et stop work créent leurs constats ; ajoutez-y des actions."}
        </div>
      ) : (
        <div className="tablewrap">
          <table className="stack">
            <thead>
              <tr>
                <th scope="col">Action</th>
                <th scope="col">Constat</th>
                <th scope="col">Responsable</th>
                <th scope="col">{f.vue === "efficacite" ? "Vérification prévue" : "Échéance"}</th>
                <th scope="col">État</th>
              </tr>
            </thead>
            <tbody>
              {lignes.slice(0, MAX_LIGNES).map(({ a, c }) => (
                <tr key={a.id}>
                  <td data-label="Action" className="clip">
                    <Link className="rowlink" href={`/actions/${a.id}`}>{a.titre}</Link>
                  </td>
                  <td data-label="Constat">
                    {c ? (
                      <>
                        <Link href={`/constats/${c.id}`} style={{ whiteSpace: "nowrap" }}>{c.numero}</Link>
                        <span className="muted" style={{ display: "block", fontSize: "0.8125rem" }}>{c.categorie}</span>
                      </>
                    ) : (
                      <span className="muted">{a.origine ?? "—"}</span>
                    )}
                  </td>
                  <td data-label="Responsable">{a.responsable}</td>
                  <td data-label="Échéance">
                    {f.vue === "efficacite" ? <DueDate value={a.dateVerification} /> : <DueDate value={a.echeance} done={a.statut === "Clôturée"} />}
                  </td>
                  <td data-label="État"><Badge value={a.statut ?? ""} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="muted" style={{ fontSize: "0.875rem", marginTop: 10 }}>
        {lignes.length > MAX_LIGNES ? `${MAX_LIGNES} premières sur ${lignes.length} : affinez avec les filtres, ou exportez.` : `${lignes.length} action${lignes.length > 1 ? "s" : ""}`}
        {f.vue === "toutes" && plan.constatsSansAction.length > 0 && (
          <> · {plan.constatsSansAction.length} constat{plan.constatsSansAction.length > 1 ? "s" : ""} sans action (<Link href="/constats">voir les constats</Link>)</>
        )}
      </p>

      <div className="cols2" style={{ marginTop: 32 }}>
        <Barres titre="Par catégorie" data={k.parCategorie} />
        <Barres titre="Par client" data={k.parClient} />
      </div>
      <p className="muted" style={{ fontSize: "0.875rem" }}>
        Indicateurs calculés sur les filtres en cours ({k.total} action{k.total > 1 ? "s" : ""}).
      </p>
    </>
  );
}
