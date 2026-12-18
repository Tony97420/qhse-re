"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCtx } from "@/lib/context";
import { DOC_PROCESS_PREFIX, DOC_TYPE_PREFIX, MODULES, isModuleKey, nextVersion, type ModuleKey } from "@/lib/modules";
import { can, ownOnly } from "@/lib/permissions";
import { formToData, getRecord, log, repo } from "@/lib/records";

export type FormState = { error?: string } | undefined;

function check(mod: string): ModuleKey {
  if (!isModuleKey(mod)) throw new Error("Module inconnu");
  return mod;
}

function nowTime() {
  return new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: process.env.TZ_AFFICHAGE || "Indian/Reunion" });
}

function today() {
  const d = new Date();
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
}

export async function saveRecord(modRaw: string, id: string | null, _prev: FormState, fd: FormData): Promise<FormState> {
  const mod = check(modRaw);
  const ctx = await getCtx();
  const def = MODULES[mod];
  if (!can(ctx.role, id ? "update" : "create", mod)) return { error: "Vous n’avez pas les droits pour cette opération." };

  // Le salarié ne remplit que les champs de déclaration (pas le statut ni l’analyse).
  const allowed = ctx.role === "salarie" ? new Set(def.reporterFields ?? []) : undefined;

  let parsed;
  try {
    parsed = await formToData(ctx, def, fd, allowed);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Erreur à l’enregistrement du fichier." };
  }
  const { data, errors } = parsed;
  if (errors.length) return { error: errors.join(" ") };

  let recordId = id;
  if (id) {
    const existing = await getRecord(ctx, mod, id);
    if (!existing) return { error: "Fiche introuvable." };
    if (ownOnly(ctx.role, mod)) return { error: "Vous n’avez pas les droits pour cette opération." };
    await repo(mod).update({ where: { id }, data });
    await log(ctx, mod, id, "modification", String(data[def.titleField] ?? existing[def.titleField] ?? ""));
  } else {
    if (def.authorField) data[def.authorField] = ctx.userName;
    if (def.defaultStatus && def.statusField) data[def.statusField] ??= def.defaultStatus;
    // Date et heure posées par le serveur pour les déclarations qui ne les demandent pas.
    if (mod === "stopwork" || mod === "interventions") {
      data.date = today();
      if (mod === "stopwork") data.heure = nowTime();
    }
    if (mod === "documents") {
      const prefix = `${DOC_TYPE_PREFIX[String(data.type)]}-${DOC_PROCESS_PREFIX[String(data.processus)]}-`;
      const n = await repo("documents").count({ where: { organizationId: ctx.orgId, code: { startsWith: prefix } } });
      data.code = prefix + String(n + 1).padStart(3, "0");
      data.version = "A";
      data.statut ??= "Rédaction";
    }
    const created = await repo(mod).create({ data: { ...data, organizationId: ctx.orgId, createdById: ctx.userId } });
    recordId = created.id;
    await log(ctx, mod, created.id, "création", String(data[def.titleField] ?? ""));
  }
  revalidatePath("/", "layout");
  redirect(ctx.role === "salarie" && !id ? `/${mod}?ok=1` : `/${mod}/${recordId}?ok=1`);
}

export async function deleteRecord(modRaw: string, id: string) {
  const mod = check(modRaw);
  const ctx = await getCtx();
  if (!can(ctx.role, "delete", mod)) throw new Error("Droits insuffisants");
  const existing = await getRecord(ctx, mod, id);
  if (!existing) return;
  await repo(mod).deleteMany({ where: { id, organizationId: ctx.orgId } });
  await log(ctx, mod, id, "suppression", String(existing[MODULES[mod].titleField] ?? ""));
  revalidatePath("/", "layout");
  redirect(`/${mod}`);
}

/** Crée une action déjà renseignée à partir d’un signalement, accident, risque ou plan de prévention. */
export async function createLinkedAction(modRaw: string, id: string) {
  const mod = check(modRaw);
  const ctx = await getCtx();
  if (!can(ctx.role, "create", "actions")) throw new Error("Droits insuffisants");
  const src = await getRecord(ctx, mod, id);
  if (!src) throw new Error("Fiche introuvable");
  const def = MODULES[mod];
  const echeance = today();
  echeance.setUTCDate(echeance.getUTCDate() + 30);
  const created = await repo("actions").create({
    data: {
      organizationId: ctx.orgId,
      createdById: ctx.userId,
      titre: `Action suite à : ${String(src[def.titleField] ?? def.one)}`,
      origine: def.actionOrigin ?? "Autre",
      reference: `${def.one} ${String(src[def.titleField] ?? "")}`.trim(),
      sourceModule: mod,
      sourceId: id,
      statut: "À faire",
      priorite: "Normale",
      echeance,
    },
  });
  await log(ctx, "actions", created.id, "création", `Depuis ${def.one}`);
  revalidatePath("/", "layout");
  redirect(`/actions/${created.id}`);
}

export async function newDocumentVersion(id: string) {
  const ctx = await getCtx();
  if (!can(ctx.role, "update", "documents")) throw new Error("Droits insuffisants");
  const doc = await getRecord(ctx, "documents", id);
  if (!doc) throw new Error("Document introuvable");
  const v = String(doc.version ?? "A");
  const date = today().toISOString().slice(0, 10).split("-").reverse().join("/");
  const line = `Version ${v} remplacée le ${date} par ${ctx.userName}`;
  await repo("documents").update({
    where: { id },
    data: { version: nextVersion(v), statut: "Rédaction", historique: doc.historique ? `${doc.historique}\n${line}` : line },
  });
  await log(ctx, "documents", id, "nouvelle version", `${String(doc.code)} ${nextVersion(v)}`);
  revalidatePath("/", "layout");
  redirect(`/documents/${id}?ok=1`);
}
