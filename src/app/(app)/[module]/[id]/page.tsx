import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Send } from "lucide-react";
import { RecordForm, type Initial } from "@/components/RecordForm";
import { Badge, DueDate } from "@/components/Cell";
import { getCtx } from "@/lib/context";
import { frDate, isoDate } from "@/lib/format";
import { MODULES, isModuleKey, type ModuleKey } from "@/lib/modules";
import { accesTerrain, can, ownOnly } from "@/lib/permissions";
import { getRecord, refsFor } from "@/lib/records";
import { prisma } from "@/lib/db";

export async function generateMetadata({ params }: PageProps<"/[module]/[id]">): Promise<Metadata> {
  const { module, id } = await params;
  if (!isModuleKey(module)) return { title: "Introuvable" };
  return { title: id === "nouveau" ? `Nouveau · ${MODULES[module].title}` : MODULES[module].title };
}

export default async function RecordPage({ params, searchParams }: PageProps<"/[module]/[id]">) {
  const { module, id } = await params;
  if (!isModuleKey(module)) notFound();
  const ctx = await getCtx();
  const def = MODULES[module];
  const isNew = id === "nouveau";
  if (!can(ctx.role, isNew ? "create" : "read", module)) notFound();

  const row = isNew ? null : await getRecord(ctx, module, id);
  if (!isNew && !row) notFound();
  if (row && ownOnly(ctx.role, module) && row.createdById !== ctx.userId) notFound();
  if (row && accesTerrain(ctx.role) && module === "documents" && row.statut !== "Diffusé") notFound();

  const initial: Initial = {};
  for (const f of def.fields) {
    const v = row?.[f.key];
    initial[f.key] = v instanceof Date ? (f.type === "readonly" ? frDate(v) : isoDate(v)) : v === null || v === undefined ? "" : String(v);
  }
  if (isNew && (module === "signalements" || module === "evenements" || module === "constats")) {
    const n = new Date();
    initial.date = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
  }
  if (isNew && def.authorField) initial[def.authorField] = ctx.userName;
  const sp0 = await searchParams;
  // Préremplissage depuis un lien (ex. stop work depuis un véhicule).
  if (isNew) for (const f of def.fields) if (f.type === "ref" && typeof sp0[f.key] === "string") initial[f.key] = String(sp0[f.key]);
  // Action : la catégorie affichée est celle de son constat.
  if (module === "actions" && initial.constatId) {
    const c = await prisma.constat.findFirst({ where: { id: initial.constatId, organizationId: ctx.orgId }, select: { categorie: true } });
    initial.categorie = c?.categorie ?? "";
  }
  const refs = await refsFor(ctx, def, row ? [row] : [initial]);

  const fileIds = def.fields.filter((f) => f.type === "photo" || f.type === "file").map((f) => initial[f.key]).filter(Boolean);
  const files = fileIds.length
    ? await prisma.fichier.findMany({ where: { id: { in: fileIds }, organizationId: ctx.orgId }, select: { id: true, nom: true, typeMime: true } })
    : [];

  // Actions du constat, ou de la fiche et de son constat.
  const constatSource =
    row && def.actionOrigin && module !== "constats"
      ? await prisma.constat.findFirst({ where: { organizationId: ctx.orgId, sourceModule: module, sourceId: row.id }, select: { id: true, numero: true, categorie: true } })
      : null;
  const linkedActions =
    row && def.actionOrigin
      ? await prisma.action.findMany({
          where: {
            organizationId: ctx.orgId,
            OR: [
              ...(module === "constats" ? [{ constatId: row.id }] : [{ sourceModule: module, sourceId: row.id }]),
              ...(constatSource ? [{ constatId: constatSource.id }] : []),
            ],
          },
          orderBy: [{ echeance: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
          select: { id: true, titre: true, statut: true, responsable: true, echeance: true },
        })
      : [];

  // Liens de contexte : le constat d’une fiche ou d’une action, la fiche d’origine d’un constat.
  const constatId = module === "actions" ? String(row?.constatId ?? "") : constatSource?.id;
  const constat =
    constatId && module === "actions"
      ? await prisma.constat.findFirst({ where: { id: constatId, organizationId: ctx.orgId }, select: { id: true, numero: true, categorie: true } })
      : constatSource;
  const origine =
    module === "constats" && row?.sourceModule && row.sourceId && isModuleKey(String(row.sourceModule)) && can(ctx.role, "read", String(row.sourceModule) as ModuleKey)
      ? { href: `/${String(row.sourceModule)}/${String(row.sourceId)}`, label: MODULES[String(row.sourceModule) as ModuleKey].one }
      : module === "constats" && row?.sourceModule === "releves" && row.sourceId
        ? { href: `/controles/${String(row.sourceId)}`, label: "contrôle" }
        : null;
  const aside =
    constat || origine ? (
      <p className="muted" style={{ marginTop: 20 }}>
        {constat && (
          <>
            Constat <Link href={`/constats/${constat.id}`}>{constat.numero} · {constat.categorie}</Link>
          </>
        )}
        {origine && (
          <>
            Origine : <Link href={origine.href}>{origine.label}</Link>
          </>
        )}
      </p>
    ) : null;

  // Annuaire proposé dans les champs de noms.
  // Annuaire + comptes de l’entreprise, sans doublon.
  const personnes = def.fields.some((f) => f.suggest)
    ? [
        ...new Set([
          ...(await prisma.personne.findMany({ where: { organizationId: ctx.orgId, OR: [{ statut: null }, { statut: { not: "Parti" } }] }, select: { nom: true } })).map((x) => x.nom),
          ...(await prisma.member.findMany({ where: { organizationId: ctx.orgId }, select: { user: { select: { name: true } } } })).map((m) => m.user.name),
        ]),
      ]
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b, "fr"))
    : [];
  // Échéances d’un véhicule.
  const echeances =
    module === "vehicules" && row
      ? await prisma.echeance.findMany({ where: { organizationId: ctx.orgId, vehiculeId: row.id }, orderBy: { dateLimite: { sort: "asc", nulls: "last" } } })
      : [];

  const title = isNew ? `${def.feminine ? "Nouvelle" : "Nouveau"} ${def.one}` : String(row?.[def.titleField] ?? def.one);
  const sp = await searchParams;

  return (
    <div className="form">
      <Link href={`/${module}`} className="crumb"><ChevronLeft size={16} /> {def.title}</Link>
      <div className="pagehead">
        <div>
          <h1>{module === "documents" && row ? `${String(row.code)} · ${title}` : module === "constats" && row ? `Constat ${title} · ${String(row.categorie)}` : title}</h1>
          {row && <p>Modifié le {row.updatedAt.toLocaleDateString("fr-FR")}</p>}
        </div>
      </div>
      <RecordForm
        module={module}
        id={isNew ? null : id}
        initial={initial}
        files={files}
        canEdit={can(ctx.role, isNew ? "create" : "update", module)}
        canDelete={!isNew && can(ctx.role, "delete", module)}
        canCreateAction={!isNew && !!def.actionOrigin && can(ctx.role, "create", "actions")}
        canNewVersion={!isNew && module === "documents" && can(ctx.role, "update", module)}
        restrictToReporter={accesTerrain(ctx.role) && !!def.reporterFields}
        refs={refs}
        saved={!!sp.ok}
        linkedActions={linkedActions.map((a) => ({ id: a.id, titre: a.titre, statut: a.statut ?? "", responsable: a.responsable ?? "", echeance: a.echeance }))}
        aside={
          <>
            {aside}
            {module === "documents" && row?.statut === "Diffusé" && row.fichierId && can(ctx.role, "create", "diffusions") ? (
              <p style={{ marginTop: 24 }}>
                <Link className="btn btn-ghost" href={`/diffusions/nouveau?document=${row.id}`}><Send size={18} /> Envoyer aux salariés</Link>
              </p>
            ) : null}
            {module === "vehicules" && row && (
              <section style={{ marginTop: 32 }}>
                <h2>Échéances</h2>
                {echeances.length === 0 ? (
                  <p className="muted">Aucune échéance enregistrée.</p>
                ) : (
                  <ul className="feed">
                    {echeances.map((e) => (
                      <li key={e.id} style={{ justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                        <Link href={`/echeances/${e.id}`}>{e.nature}</Link>
                        <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
                          <DueDate value={e.dateLimite} done={e.statut === "Fait"} />
                          <Badge value={e.statut ?? ""} />
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {can(ctx.role, "create", "echeances") && (
                  <Link className="btn btn-ghost btn-sm" href={`/echeances/nouveau?vehiculeId=${row.id}`} style={{ marginTop: 12 }}>Ajouter une échéance</Link>
                )}
              </section>
            )}
          </>
        }
        personnes={personnes}
      />
    </div>
  );
}
