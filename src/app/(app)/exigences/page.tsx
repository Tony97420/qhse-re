import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { Badge, DueDate } from "@/components/Cell";
import { VeillePanel } from "@/components/veille/VeillePanel";
import { getCtx } from "@/lib/context";
import { daysFrom } from "@/lib/format";
import { MODULES, THEMES_VEILLE } from "@/lib/modules";
import { can } from "@/lib/permissions";
import { listRecords } from "@/lib/records";
import { configVeille, legifranceConfiguree } from "@/lib/veille";
import { installerExigencesBase } from "./actions";

export const metadata: Metadata = { title: "Veille réglementaire" };

const VUES = { evaluer: "À évaluer", nc: "Non conformes", echues: "Évaluations dues", toutes: "Toutes" } as const;
type Vue = keyof typeof VUES;

export default async function VeillePage({ searchParams }: PageProps<"/exigences">) {
  const ctx = await getCtx();
  if (!can(ctx.role, "read", "exigences")) notFound();
  const sp = await searchParams;
  const vue: Vue = String(sp.vue ?? "") in VUES ? (String(sp.vue) as Vue) : "toutes";
  const q = String(sp.q ?? "").trim().toLowerCase();
  const theme = String(sp.theme ?? "");
  const def = MODULES.exigences;

  const [all, cfg] = await Promise.all([listRecords(ctx, "exigences"), configVeille(ctx.orgId)]);
  const filtres = all.filter((e) => (!theme || e.theme === theme) && (!q || [e.titre, e.reference, e.resume, e.preuve].join(" ").toLowerCase().includes(q)));
  const par: Record<Vue, typeof all> = {
    evaluer: filtres.filter((e) => e.applicable === "À évaluer" || (e.applicable === "Applicable" && (!e.conformite || e.conformite === "À évaluer"))),
    nc: filtres.filter((e) => e.applicable !== "Non applicable" && (e.conformite === "Non conforme" || e.conformite === "Partiellement conforme")),
    echues: filtres.filter((e) => e.applicable !== "Non applicable" && (daysFrom(e.prochaineEvaluation) ?? 1) < 0),
    toutes: filtres,
  };
  const rows = par[vue];
  const peutModifier = can(ctx.role, "update", "exigences");
  const lien = (v: Vue) => {
    const p = new URLSearchParams();
    if (v !== "toutes") p.set("vue", v);
    if (q) p.set("q", q);
    if (theme) p.set("theme", theme);
    const s = p.toString();
    return `/exigences${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>{def.title}</h1>
          <p>{def.intro}</p>
        </div>
        {can(ctx.role, "create", "exigences") && (
          <Link className="btn btn-primary" href="/exigences/nouveau"><Plus size={18} /> Nouvelle exigence</Link>
        )}
      </div>

      <div className="stats four">
        <Link className="stat" href={lien("toutes")}><span className="l">Textes suivis</span><span className="v">{all.length}</span></Link>
        <Link className="stat" href={lien("evaluer")}><span className="l">À évaluer</span><span className="v">{par.evaluer.length}</span></Link>
        <Link className="stat" href={lien("nc")}>
          <span className="l">Non conformes</span>
          <span className="v" style={par.nc.length ? { color: "var(--critical)" } : undefined}>{par.nc.length}</span>
        </Link>
        <Link className="stat" href={lien("echues")}><span className="l">Évaluations dues</span><span className="v">{par.echues.length}</span></Link>
      </div>

      <div style={{ marginBottom: 28 }}>
        <VeillePanel
          active={legifranceConfiguree()}
          peutModifier={peutModifier}
          motsCles={cfg.motsCles.map((m) => `${m.theme} : ${m.mot}`).join("\n")}
          derniere={cfg.derniereRecherche ? cfg.derniereRecherche.toLocaleDateString("fr-FR", { timeZone: "Indian/Reunion" }) : null}
          resultat={cfg.dernierResultat}
        />
      </div>

      {all.length === 0 ? (
        <div className="empty">
          <b>Aucune exigence pour le moment</b>
          Commencez par le registre de base (ADR, arrêté TMD, temps de conduite, DUER, protocole de sécurité, ICPE…), puis évaluez chaque texte.
          {peutModifier && (
            <form action={installerExigencesBase}>
              <button className="btn btn-primary" type="submit">Ajouter le registre de base</button>
            </form>
          )}
        </div>
      ) : (
        <>
          <form className="toolbar" role="search">
            {vue !== "toutes" && <input type="hidden" name="vue" value={vue} />}
            <input type="search" name="q" defaultValue={q} placeholder="Rechercher un texte" aria-label="Rechercher" />
            <select name="theme" defaultValue={theme} aria-label="Thème">
              <option value="">Tous thèmes</option>
              {THEMES_VEILLE.map((t) => <option key={t}>{t}</option>)}
            </select>
            <button className="btn btn-ghost" type="submit">Filtrer</button>
          </form>
          <nav className="views" aria-label="Vues de la veille">
            {(Object.keys(VUES) as Vue[]).map((v) => (
              <Link key={v} href={lien(v)} aria-current={vue === v ? "page" : undefined}>
                {VUES[v]}<span className="n">{par[v].length}</span>
              </Link>
            ))}
          </nav>
          {rows.length === 0 ? (
            <div className="empty"><b>Rien ici</b>Modifiez la recherche ou changez de vue.</div>
          ) : (
            <div className="tablewrap">
              <table className="stack">
                <thead>
                  <tr>
                    <th scope="col">Texte</th>
                    <th scope="col">Thème</th>
                    <th scope="col">Applicable</th>
                    <th scope="col">Conformité</th>
                    <th scope="col">Prochaine évaluation</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((e) => (
                    <tr key={e.id}>
                      <td data-label="Texte" className="clip"><Link className="rowlink" href={`/exigences/${e.id}`}>{String(e.titre)}</Link></td>
                      <td data-label="Thème">{String(e.theme ?? "")}</td>
                      <td data-label="Applicable"><Badge value={String(e.applicable ?? "")} /></td>
                      <td data-label="Conformité"><Badge value={String(e.conformite ?? "")} /></td>
                      <td data-label="Prochaine évaluation"><DueDate value={e.prochaineEvaluation} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {peutModifier && all.length < 30 && (
            <form action={installerExigencesBase} style={{ marginTop: 14 }}>
              <button className="btn btn-ghost btn-sm" type="submit">Compléter avec le registre de base</button>
            </form>
          )}
        </>
      )}
      <p className="muted" style={{ fontSize: "0.875rem", marginTop: 18 }}>
        La veille aide à repérer les textes ; elle ne remplace pas l’avis d’un juriste. L’ADR (ONU) et les règlements européens se suivent à part.
      </p>
    </>
  );
}
