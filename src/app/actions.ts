"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCtx } from "@/lib/context";
import { prisma } from "@/lib/db";
import { DOC_PROCESS_PREFIX, DOC_TYPE_PREFIX, MODULES, isModuleKey, nextVersion, type ModuleKey } from "@/lib/modules";
import { accesTerrain, can, ownOnly } from "@/lib/permissions";
import { formToData, getRecord, log, repo } from "@/lib/records";
import { apresAction, constatPour, creerConstat, origineDe, societeDeduite, statutConstat } from "@/lib/plan";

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
  const allowed = accesTerrain(ctx.role) ? new Set(def.reporterFields ?? []) : undefined;

  let parsed;
  try {
    parsed = await formToData(ctx, def, fd, allowed);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Erreur à l’enregistrement du fichier." };
  }
  const { data, errors, virtuels } = parsed;
  if (errors.length) return { error: errors.join(" ") };

  // Action : la catégorie est celle de son constat. Sans constat choisi, on en crée un de cette catégorie.
  if (mod === "actions") {
    const categorie = virtuels.categorie;
    if (!data.constatId) {
      if (!categorie) return { error: "Choisissez une catégorie (ou un constat existant)." };
      const constat = await creerConstat(ctx.orgId, {
        date: today(),
        categorie,
        description: String(data.titre ?? ""),
        declarant: ctx.userName,
        statut: "Ouvert",
        createdById: ctx.userId,
      });
      data.constatId = constat.id;
      await log(ctx, "constats", constat.id, "création", `${categorie} ${constat.numero} (depuis une action)`);
    } else if (categorie && can(ctx.role, "update", "constats")) {
      await prisma.constat.updateMany({ where: { id: String(data.constatId), organizationId: ctx.orgId, NOT: { categorie } }, data: { categorie } });
    }
  }

  // Société : celle choisie, sinon celle du véhicule ou du site.
  if (def.fields.some((f) => f.key === "societeId") && !data.societeId && (data.vehiculeId || data.siteId)) {
    const soc = await societeDeduite(ctx.orgId, data);
    if (soc) data.societeId = soc;
  }

  let recordId = id;
  if (id) {
    const existing = await getRecord(ctx, mod, id);
    if (!existing) return { error: "Fiche introuvable." };
    if (ownOnly(ctx.role, mod)) return { error: "Vous n’avez pas les droits pour cette opération." };
    await repo(mod).update({ where: { id }, data });
    await log(ctx, mod, id, "modification", String(data[def.titleField] ?? existing[def.titleField] ?? ""));
    if (mod === "actions") await apresAction(ctx, id, existing);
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
    const created =
      mod === "constats"
        ? await creerConstat(ctx.orgId, { ...(data as Parameters<typeof creerConstat>[1]), createdById: ctx.userId })
        : await repo(mod).create({ data: { ...data, organizationId: ctx.orgId, createdById: ctx.userId } });
    recordId = created.id;
    await log(ctx, mod, created.id, "création", String((created as Record<string, unknown>)[def.titleField] ?? ""));
    // Les remontées du terrain entrent seules dans le registre des constats.
    if (mod === "evenements" || mod === "stopwork" || mod === "signalements") await constatPour(ctx, mod, created);
    if (mod === "actions") await apresAction(ctx, created.id);
  }
  revalidatePath("/", "layout");
  redirect(accesTerrain(ctx.role) && !id ? `/${mod}?ok=1` : `/${mod}/${recordId}?ok=1`);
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

/**
 * Crée une action déjà renseignée à partir d’une fiche (constat, signalement, accident, risque…).
 * L’action est rattachée au constat de la fiche, créé au besoin.
 */
export async function createLinkedAction(modRaw: string, id: string) {
  const mod = check(modRaw);
  const ctx = await getCtx();
  if (!can(ctx.role, "create", "actions")) throw new Error("Droits insuffisants");
  const src = await getRecord(ctx, mod, id);
  if (!src) throw new Error("Fiche introuvable");
  const def = MODULES[mod];
  const constat = await constatPour(ctx, mod, src);
  const echeance = today();
  echeance.setUTCDate(echeance.getUTCDate() + 30);
  const sujet = mod === "constats" ? `${String(src.categorie)} ${String(src.numero)}` : String(src[def.titleField] ?? def.one);
  const created = await repo("actions").create({
    data: {
      organizationId: ctx.orgId,
      createdById: ctx.userId,
      titre: `Action suite à : ${sujet}`,
      origine: mod === "constats" ? origineDe(String(src.categorie)) : (def.actionOrigin ?? "Autre"),
      type: "Corrective",
      reference: mod === "constats" ? `Constat ${String(src.numero)}` : `${def.one} ${String(src[def.titleField] ?? "")}`.trim(),
      constatId: constat?.id ?? null,
      sourceModule: mod === "constats" ? constat?.sourceModule ?? null : mod,
      sourceId: mod === "constats" ? constat?.sourceId ?? null : id,
      statut: "À faire",
      priorite: "Normale",
      echeance,
    },
  });
  await log(ctx, "actions", created.id, "création", `Depuis ${def.one}`);
  if (constat) await statutConstat(ctx.orgId, constat.id);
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
