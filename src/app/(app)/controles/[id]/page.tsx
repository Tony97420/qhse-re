import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, FileDown } from "lucide-react";
import { ConfirmSubmit } from "@/components/grilles/ConfirmSubmit";
import { Badge } from "@/components/Cell";
import { toneOf } from "@/lib/format";
import { SuiteDepart } from "@/components/depart/SuiteDepart";
import { SignerFiche } from "@/components/grilles/SignerFiche";
import { PrintButton } from "@/components/grilles/PrintButton";
import { getCtx } from "@/lib/context";
import { prisma } from "@/lib/db";
import { frDate } from "@/lib/format";
import { CIBLES, ECARTS, REPONSES, sectionsVisibles, SANCTIONS, type Cible, type Reponses } from "@/lib/grilles";
import { can, ownOnly } from "@/lib/permissions";
import { estPetrolier, lireStructure, logoReleve } from "@/lib/releves";
import { signerReleve, supprimerReleve } from "../actions";

export const metadata: Metadata = { title: "Contrôle" };

export default async function ReleveePage({ params, searchParams }: PageProps<"/controles/[id]">) {
  const { id } = await params;
  const ctx = await getCtx();
  if (!can(ctx.role, "read", "releves")) notFound();
  const r = await prisma.releve.findFirst({ where: { id, organizationId: ctx.orgId } });
  if (!r || (ownOnly(ctx.role, "releves") && r.createdById !== ctx.userId)) notFound();
  const sp = await searchParams;

  const s = lireStructure(r.structure);
  const petrolier = estPetrolier(s) && !ownOnly(ctx.role, "releves");
  const reps = (r.reponses ?? {}) as Reponses;
  const entete = (r.entete ?? {}) as Record<string, string>;
  const ids = [r.tracteurId, r.citerneId].filter((x): x is string => !!x);
  const [vehicules, site, actions, grille, signatures] = await Promise.all([
    prisma.vehicule.findMany({ where: { id: { in: ids }, organizationId: ctx.orgId } }),
    r.siteId ? prisma.site.findFirst({ where: { id: r.siteId, organizationId: ctx.orgId }, select: { nom: true } }) : null,
    can(ctx.role, "read", "actions") ? prisma.action.findMany({ where: { organizationId: ctx.orgId, sourceModule: "releves", sourceId: r.id }, select: { id: true, titre: true, statut: true } }) : [],
    prisma.grille.findFirst({ where: { id: r.grilleId, organizationId: ctx.orgId }, select: { cible: true } }),
    prisma.releveSignature.findMany({ where: { releveId: r.id, organizationId: ctx.orgId }, orderBy: { createdAt: "asc" } }),
  ]);
  const sections = sectionsVisibles(s, vehicules, entete);
  const aSigner = can(ctx.role, "update", "releves") ? (s.signataires ?? []).filter((x) => x.moment === "apres" && !signatures.some((y) => y.signataire === x.id)) : [];
  // Logo du rapport : celui de la société du véhicule, sinon celui du groupe.
  const societe = await logoReleve(ctx.orgId, r.tracteurId, vehicules);
  const pct = r.scoreMax ? Math.round(((r.score ?? 0) / r.scoreMax) * 1000) / 10 : null;
  const objet = [vehicules.find((v) => v.id === r.tracteurId), vehicules.find((v) => v.id === r.citerneId)].filter(Boolean).map((v) => `${v!.immatriculation} (${v!.type})`);
  const heure = r.createdAt.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Indian/Reunion" });

  return (
    <div className="report">
      <Link href={petrolier ? "/petrole" : "/controles"} className="crumb noprint"><ChevronLeft size={16} /> {petrolier ? "Contrôles pétroliers" : "Contrôles"}</Link>
      {sp.ok && <div className="alert success noprint" role="status">Contrôle enregistré{r.nbEcarts ? ` : ${r.nbEcarts} écart${r.nbEcarts > 1 ? "s" : ""} ajouté${r.nbEcarts > 1 ? "s" : ""} au plan d’actions` : ""}.</div>}
      {sp.ok && r.categorie === "Contrôle véhicule" && r.createdById === ctx.userId && <SuiteDepart ctx={ctx} releve={r} />}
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
          {r.recuLe && <p className="muted">Rempli sans réseau, reçu le {r.recuLe.toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Indian/Reunion" })}.</p>}
        </div>
        <div className="noprint" style={{ display: "flex", gap: 10 }}>
          {s.fiche && <a className="btn btn-primary" href={`/api/controles/${r.id}/pdf`} target="_blank" rel="noreferrer"><FileDown size={18} /> Fiche {r.code ?? ""} en PDF</a>}
          <PrintButton />
        </div>
      </div>

      <div className="recap">
        <div className={r.elimine || ["critical", "high"].includes(toneOf(r.resultat ?? "")) ? "bad" : "good"}><b className="small">{r.resultat}</b><span>résultat</span></div>
        <div className={r.nbEcarts ? "bad" : "good"}><b>{r.nbEcarts}</b><span>écart{r.nbEcarts > 1 ? "s" : ""}</span></div>
        {pct !== null && <div><b>{pct} %</b><span>{r.score} / {r.scoreMax} points</span></div>}
      </div>

      <dl className="meta">
        {grille && <><dt>Objet</dt><dd>{CIBLES[grille.cible as Cible] ?? ""}</dd></>}
        {objet.length > 0 && <><dt>Véhicules</dt><dd>{objet.join(" + ")}</dd></>}
        {r.evalue && !entete.chauffeur && <><dt>Personne évaluée</dt><dd>{r.evalue}</dd></>}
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
                      <td data-label="Point">{it.repere && <span className="repere">{it.repere}</span>}{it.libelle}</td>
                      <td data-label="Réponse">
                        {it.type === "conformite" && rep.r && <Badge value={REPONSES[rep.r]} />}
                        {it.type === "note" && <b>{rep.note ?? "–"} / {it.points}</b>}
                        {(it.type === "texte" || it.type === "nombre") && rep.texte}
                        {it.type === "liste" && `${(rep.lignes ?? []).length} ligne${(rep.lignes ?? []).length > 1 ? "s" : ""}`}
                      </td>
                      <td data-label="Précisions">
                        {rep.date && <div>Validité : {rep.date.split("-").reverse().join("/")}</div>}
                        {ecart && rep.sanction && <div>{SANCTIONS[rep.sanction]}</div>}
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
          <h2>{s.signatureLibelle ?? "Signature"}</h2>
          <img className="signature" src={r.signature} alt={`Signature de ${r.auteurNom}`} />
          <p className="muted">{r.auteurNom}, le {frDate(r.date)} à {heure}</p>
        </section>
      )}

      {signatures.map((x) => (
        <section key={x.id} className="run-section">
          <h2>{x.libelle}</h2>
          {x.image ? <img className="signature" src={x.image} alt={`${x.libelle} : ${x.nom}`} /> : <p>Non signé : {x.motif}</p>}
          <p className="muted">{x.nom}, le {x.createdAt.toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Indian/Reunion" })}</p>
        </section>
      ))}
      {aSigner.map((x) => <SignerFiche key={x.id} libelle={x.libelle} action={signerReleve.bind(null, r.id, x.id)} />)}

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
