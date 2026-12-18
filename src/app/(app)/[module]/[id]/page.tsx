import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { RecordForm, type Initial } from "@/components/RecordForm";
import { getCtx } from "@/lib/context";
import { frDate, isoDate } from "@/lib/format";
import { MODULES, isModuleKey } from "@/lib/modules";
import { can, ownOnly } from "@/lib/permissions";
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
  if (row && ctx.role === "salarie" && module === "documents" && row.statut !== "Diffusé") notFound();

  const initial: Initial = {};
  for (const f of def.fields) {
    const v = row?.[f.key];
    initial[f.key] = v instanceof Date ? (f.type === "readonly" ? frDate(v) : isoDate(v)) : v === null || v === undefined ? "" : String(v);
  }
  if (isNew && (module === "signalements" || module === "evenements")) {
    const n = new Date();
    initial.date = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
  }
  if (isNew && def.authorField) initial[def.authorField] = ctx.userName;
  const sp0 = await searchParams;
  // Préremplissage depuis un lien (ex. stop work depuis un véhicule).
  if (isNew) for (const f of def.fields) if (f.type === "ref" && typeof sp0[f.key] === "string") initial[f.key] = String(sp0[f.key]);
  const refs = await refsFor(ctx, def);

  const fileIds = def.fields.filter((f) => f.type === "photo" || f.type === "file").map((f) => initial[f.key]).filter(Boolean);
  const files = fileIds.length
    ? await prisma.fichier.findMany({ where: { id: { in: fileIds }, organizationId: ctx.orgId }, select: { id: true, nom: true, typeMime: true } })
    : [];

  const linkedActions =
    row && def.actionOrigin
      ? await prisma.action.findMany({ where: { organizationId: ctx.orgId, sourceModule: module, sourceId: row.id }, select: { id: true, titre: true, statut: true } })
      : [];

  const title = isNew ? `${def.feminine ? "Nouvelle" : "Nouveau"} ${def.one}` : String(row?.[def.titleField] ?? def.one);
  const sp = await searchParams;

  return (
    <div className="form">
      <Link href={`/${module}`} className="crumb"><ChevronLeft size={16} /> {def.title}</Link>
      <div className="pagehead">
        <div>
          <h1>{module === "documents" && row ? `${String(row.code)} · ${title}` : title}</h1>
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
        restrictToReporter={ctx.role === "salarie" && !!def.reporterFields}
        refs={refs}
        saved={!!sp.ok}
        linkedActions={linkedActions.map((a) => ({ id: a.id, titre: a.titre, statut: a.statut ?? "" }))}
      />
    </div>
  );
}
