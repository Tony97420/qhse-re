import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { ConfirmSubmit } from "@/components/grilles/ConfirmSubmit";
import { Badge } from "@/components/Cell";
import { PrintButton } from "@/components/grilles/PrintButton";
import { getCtx } from "@/lib/context";
import { prisma } from "@/lib/db";
import { frDate } from "@/lib/format";
import { CIBLES, ECARTS, REPONSES, sectionsVisibles, type Cible, type Reponses } from "@/lib/grilles";
import { can, ownOnly } from "@/lib/permissions";
import { lireStructure } from "@/lib/releves";
import { supprimerReleve } from "../actions";

export const metadata: Metadata = { title: "Contrôle" };

export default async function ReleveePage({ params, searchParams }: PageProps<"/controles/[id]">) {
  const { id } = await params;
  const ctx = await getCtx();
  if (!can(ctx.role, "read", "releves")) notFound();
  const r = await prisma.releve.findFirst({ where: { id, organizationId: ctx.orgId } });
  if (!r || (ownOnly(ctx.role, "releves") && r.createdById !== ctx.userId)) notFound();
  const sp = await searchParams;

  const s = lireStructure(r.structure);
  const reps = (r.reponses ?? {}) as Reponses;
  const entete = (r.entete ?? {}) as Record<string, string>;
  const ids = [r.tracteurId, r.citerneId].filter((x): x is string => !!x);
  const [vehicules, site, actions, grille] = await Promise.all([
    prisma.vehicule.findMany({ where: { id: { in: ids }, organizationId: ctx.orgId } }),
    r.siteId ? prisma.site.findFirst({ where: { id: r.siteId, organizationId: ctx.orgId }, select: { nom: true } }) : null,
    can(ctx.role, "read", "actions") ? prisma.action.findMany({ where: { organizationId: ctx.orgId, sourceModule: "releves", sourceId: r.id }, select: { id: true, titre: true, statut: true } }) : [],
    prisma.grille.findFirst({ where: { id: r.grilleId, organizationId: ctx.orgId }, select: { cible: true } }),
  ]);
  const sections = sectionsVisibles(s, vehicules);
  // Logo du rapport : celui de la société du véhicule, sinon celui du groupe.
  const socId = vehicules.find((v) => v.id === r.tracteurId)?.societeId ?? vehicules[0]?.societeId ?? null;
  const societe =
    (socId ? await prisma.societe.findFirst({ where: { id: socId, organizationId: ctx.orgId }, select: { nom: true, logoId: true } }) : null) ??
    (await prisma.societe.findFirst({ where: { organizationId: ctx.orgId, type: "Groupe" }, select: { nom: true, logoId: true } }));
  const pct = r.scoreMax ? Math.round(((r.score ?? 0) / r.scoreMax) * 1000) / 10 : null;
  const objet = [vehicules.find((v) => v.id === r.tracteurId), vehicules.find((v) => v.id === r.citerneId)].filter(Boolean).map((v) => `${v!.immatriculation} (${v!.type})`);
  const heure = r.createdAt.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Indian/Reunion" });

  return (
    <div className="report">
      <Link href="/controles" className="crumb noprint"><ChevronLeft size={16} /> Contrôles</Link>
      {sp.ok && <div className="alert success noprint" role="status">Contrôle enregistré{r.nbEcarts ? ` : ${r.nbEcarts} écart${r.nbEcarts > 1 ? "s" : ""} ajouté${r.nbEcarts > 1 ? "s" : ""} au plan d’actions` : ""}.</div>}
      {societe?.logoId && (
        <div className="reportlogo">
          {/* eslint-disable-next-line @next/next/no-img-element -- logo servi par l’API fichiers */}
          <img src={`/api/fichiers/${societe.logoId}`} alt={societe.nom} />
          <span>{societe.nom}</span>
        </div>
      )}
      <div className="pagehead">
        <div>
          <p className="run-kicker">{r.code ? `${r.code} · ` : ""}{r.categorie}{r.version > 1 ? ` · version ${r.version}` : ""}</p>
          <h1>{r.titre}</h1>
          <p>Le {frDate(r.date)} à {heure}, par {r.auteurNom}</p>
        </div>
        <div className="noprint" style={{ display: "flex", gap: 10 }}>
          <PrintButton />
        </div>
      </div>

      <div className="recap">
        <div className={r.elimine || r.resultat === "Non conforme" || r.resultat === "Insuffisant" ? "bad" : "good"}><b className="small">{r.resultat}</b><span>résultat</span></div>
        <div className={r.nbEcarts ? "bad" : "good"}><b>{r.nbEcarts}</b><span>écart{r.nbEcarts > 1 ? "s" : ""}</span></div>
        {pct !== null && <div><b>{pct} %</b><span>{r.score} / {r.scoreMax} points</span></div>}
      </div>

      <dl className="meta">
        {grille && <><dt>Objet</dt><dd>{CIBLES[grille.cible as Cible] ?? ""}</dd></>}
        {objet.length > 0 && <><dt>Véhicules</dt><dd>{objet.join(" + ")}</dd></>}
        {r.evalue && <><dt>Personne évaluée</dt><dd>{r.evalue}</dd></>}
        {site && <><dt>Site</dt><dd>{site.nom}</dd></>}
        {s.entete.filter((c) => entete[c.id]).map((c) => (
          <div key={c.id} style={{ display: "contents" }}><dt>{c.libelle}</dt><dd>{c.type === "date" ? entete[c.id].split("-").reverse().join("/") : entete[c.id]}</dd></div>
        ))}
      </dl>

      {r.eliminatoires.length > 0 && (
        <div className="alert error"><b>Motif d’élimination :</b> {r.eliminatoires.join(" ; ")}</div>
      )}

      {sections.map((sec) => (
        <section key={sec.id} className="run-section">
          <h2>{sec.titre}</h2>
          <div className="tablewrap">
            <table className="stack">
              <thead><tr><th>Point</th><th>Réponse</th><th>Précisions</th></tr></thead>
              <tbody>
                {sec.items.map((it) => {
                  const rep = reps[it.id] ?? {};
                  const ecart = (rep.r && ECARTS.includes(rep.r)) || (rep.lignes ?? []).some((l) => l.etat === "non_conforme");
                  return (
                    <tr key={it.id} className={ecart ? "row-bad" : undefined}>
                      <td data-label="Point">{it.libelle}</td>
                      <td data-label="Réponse">
                        {it.type === "conformite" && rep.r && <Badge value={REPONSES[rep.r]} />}
                        {it.type === "note" && <b>{rep.note ?? "–"} / {it.points}</b>}
                        {(it.type === "texte" || it.type === "nombre") && rep.texte}
                        {it.type === "liste" && `${(rep.lignes ?? []).length} ligne${(rep.lignes ?? []).length > 1 ? "s" : ""}`}
                      </td>
                      <td data-label="Précisions">
                        {rep.date && <div>Validité : {rep.date.split("-").reverse().join("/")}</div>}
                        {rep.commentaire && <div>{rep.commentaire}</div>}
                        {(rep.lignes ?? []).map((l, i) => (
                          <div key={i}>N° {l.numero} · {l.date.split("-").reverse().join("/")} · {l.etat === "conforme" ? "Conforme" : "Non conforme"}{l.commentaire ? ` · ${l.commentaire}` : ""}</div>
                        ))}
                        {rep.photoId && <a href={`/api/fichiers/${rep.photoId}`} target="_blank" rel="noreferrer"><img className="thumb" src={`/api/fichiers/${rep.photoId}`} alt={`Photo : ${it.libelle}`} /></a>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ))}

      {r.commentaire && (
        <section className="run-section"><h2>Commentaire</h2><p style={{ whiteSpace: "pre-line" }}>{r.commentaire}</p></section>
      )}
      {r.signature && (
        <section className="run-section">
          <h2>Signature</h2>
          <img className="signature" src={r.signature} alt={`Signature de ${r.auteurNom}`} />
          <p className="muted">{r.auteurNom}, le {frDate(r.date)} à {heure}</p>
        </section>
      )}

      {actions.length > 0 && (
        <section className="run-section noprint">
          <h2>Actions créées</h2>
          <ul className="feed">
            {actions.map((a) => (
              <li key={a.id} style={{ justifyContent: "space-between", alignItems: "center" }}>
                <Link href={`/actions/${a.id}`}>{a.titre}</Link>
                <Badge value={a.statut ?? ""} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {can(ctx.role, "delete", "releves") && (
        <form className="formbar noprint" action={supprimerReleve.bind(null, r.id)}>
          <span className="spacer" />
          <ConfirmSubmit label="Supprimer ce contrôle" confirm="Confirmer la suppression" />
        </form>
      )}
    </div>
  );
}
