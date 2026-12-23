import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Mail } from "lucide-react";
import { Badge } from "@/components/Cell";
import { AjoutDestinataires } from "@/components/diffusions/AjoutDestinataires";
import { Lecture } from "@/components/diffusions/Lecture";
import { ConfirmSubmit } from "@/components/grilles/ConfirmSubmit";
import { PrintButton } from "@/components/grilles/PrintButton";
import { getCtx } from "@/lib/context";
import { prisma } from "@/lib/db";
import { EN_COURS, candidats, dateHeure, enRetard, etatLecture, tailleLisible } from "@/lib/diffusions";
import { frDate } from "@/lib/format";
import { accesTerrain, can } from "@/lib/permissions";
import { emailConfigure } from "@/lib/email";
import { renvoyerEmails, retirerDiffusion } from "../actions";

export const metadata: Metadata = { title: "Document envoyé" };

export default async function DiffusionPage({ params, searchParams }: PageProps<"/diffusions/[id]">) {
  const { id } = await params;
  const { ok } = await searchParams;
  const ctx = await getCtx();
  const d = await prisma.diffusion.findFirst({
    where: { id, organizationId: ctx.orgId },
    include: { fichiers: { orderBy: { ordre: "asc" } }, destinataires: { orderBy: { nom: "asc" } } },
  });
  if (!d) notFound();
  const moi = d.destinataires.find((x) => x.userId === ctx.userId);
  const active = d.statut === EN_COURS;
  const suivi = !accesTerrain(ctx.role);
  if (!suivi && (!moi || !active)) notFound();

  const peutModifier = active && can(ctx.role, "update", "diffusions");
  const dejaLa = new Set(d.destinataires.map((x) => x.userId));
  const autres = peutModifier ? (await candidats(ctx)).filter((c) => !dejaLa.has(c.userId)) : [];
  const email = emailConfigure();
  const sansEmail = d.destinataires.filter((x) => !x.emailLe && !x.confirmeLe).length;
  const lus = d.destinataires.filter((x) => x.confirmeLe).length;

  return (
    <div className="form">
      <Link href="/diffusions" className="crumb noprint"><ChevronLeft size={16} /> {suivi ? "Diffusion de documents" : "Documents à lire"}</Link>
      <div className="pagehead">
        <div>
          <h1>{d.titre}</h1>
          <p>{d.categorie} · envoyé par {d.auteurNom} le {dateHeure(d.createdAt)}</p>
        </div>
      </div>
      {ok && suivi && <div className="alert success noprint" role="status">{ok === "ajout" ? "Destinataires ajoutés." : ok === "email" ? "Envoi des e-mails terminé." : `Document envoyé. ${email ? "Chaque destinataire est prévenu par e-mail." : "Les destinataires le voient dès leur page d’accueil."}`}</div>}
      {!active && <div className="alert info">Cet envoi est retiré : les salariés ne le voient plus. Les preuves de lecture sont conservées.</div>}
      {d.dateLimite && <p className={enRetard(d) && lus < d.destinataires.length ? "retard" : undefined}><b>À lire avant le {frDate(d.dateLimite)}</b></p>}
      {d.message && <p className="consigne msg">{d.message}</p>}

      <Lecture
        id={d.id}
        fichiers={d.fichiers.map((f) => ({ id: f.fichierId, nom: f.nom, taille: tailleLisible(f.taille), ouvert: !!moi?.ouverts.includes(f.fichierId) }))}
        destinataire={!!moi && active}
        aConfirmer={!!moi && active && !moi.confirmeLe}
        confirmeLe={moi?.confirmeLe ? dateHeure(moi.confirmeLe) : ""}
      />

      {suivi && (
        <section style={{ marginTop: 36 }}>
          <div className="pagehead" style={{ marginBottom: 14, alignItems: "center" }}>
            <h2 style={{ margin: 0 }}>Lecture confirmée : {lus} sur {d.destinataires.length}</h2>
            <span className="noprint"><PrintButton /></span>
          </div>
          <div className="tablewrap">
            <table className="stack">
              <thead><tr><th scope="col">Personne</th><th scope="col">État</th>{email && <th scope="col">E-mail</th>}<th scope="col">Ouvert le</th><th scope="col">Confirmé le</th></tr></thead>
              <tbody>
                {d.destinataires.map((x) => (
                  <tr key={x.id}>
                    <td data-label="Personne"><b>{x.nom}</b></td>
                    <td data-label="État"><Badge value={etatLecture(x)} /></td>
                    {email && <td data-label="E-mail">{x.emailLe ? dateHeure(x.emailLe) : x.emailErreur ? <span className="retard">{x.emailErreur}</span> : "Non envoyé"}</td>}
                    <td data-label="Ouvert le">{dateHeure(x.ouvertLe)}</td>
                    <td data-label="Confirmé le">{dateHeure(x.confirmeLe)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {email && peutModifier && sansEmail > 0 && (
            <form action={renvoyerEmails.bind(null, d.id)} className="noprint" style={{ marginTop: 16 }}>
              <button className="btn btn-ghost btn-sm" type="submit"><Mail size={16} /> Envoyer l’e-mail {sansEmail > 1 ? `aux ${sansEmail} personnes non prévenues` : "à la personne non prévenue"}</button>
            </form>
          )}
          {autres.length > 0 && <AjoutDestinataires key={d.destinataires.length} id={d.id} candidats={autres} />}
          {peutModifier && (
            <form className="formbar noprint" action={retirerDiffusion.bind(null, d.id)}>
              <span className="muted" style={{ fontSize: "0.875rem" }}>Mauvais document ou mission terminée ?</span>
              <span className="spacer" />
              <ConfirmSubmit label="Retirer l’envoi" confirm="Confirmer le retrait" />
            </form>
          )}
        </section>
      )}
    </div>
  );
}
