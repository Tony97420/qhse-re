import "server-only";
import { prisma } from "./db";
import type { Prisma } from "@/generated/prisma/client";
import { MODULES, type ModuleDef, type ModuleKey } from "./modules";
import type { Ctx } from "./context";

export type Row = Record<string, unknown> & { id: string; organizationId: string; createdAt: Date; updatedAt: Date };

// Les délégués Prisma ont tous la même forme pour nos modèles de domaine.
type Delegate = {
  findMany(args: unknown): Promise<Row[]>;
  findFirst(args: unknown): Promise<Row | null>;
  create(args: unknown): Promise<Row>;
  update(args: unknown): Promise<Row>;
  deleteMany(args: unknown): Promise<{ count: number }>;
  count(args: unknown): Promise<number>;
};

export function repo(mod: ModuleKey): Delegate {
  return (prisma as unknown as Record<string, Delegate>)[MODULES[mod].model];
}

export async function listRecords(ctx: Ctx, mod: ModuleKey, where: Record<string, unknown> = {}) {
  const def = MODULES[mod];
  const { key, dir } = def.defaultSort;
  // « nulls » n'est accepté par Prisma que sur les colonnes facultatives.
  const required = def.fields.find((f) => f.key === key)?.required || key === "code";
  return repo(mod).findMany({
    where: { organizationId: ctx.orgId, ...where },
    orderBy: [{ [key]: required ? dir : { sort: dir, nulls: "last" } }, { createdAt: "desc" }],
  });
}

export async function getRecord(ctx: Ctx, mod: ModuleKey, id: string) {
  return repo(mod).findFirst({ where: { id, organizationId: ctx.orgId } });
}

export async function log(ctx: Ctx, module: string, recordId: string, operation: string, resume?: string, db: Prisma.TransactionClient = prisma) {
  await db.journal.create({
    data: { organizationId: ctx.orgId, userId: ctx.userId, userName: ctx.userName, module, recordId, operation, resume },
  });
}

export function parseDate(v: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T00:00:00.000Z`) : null;
}

const MAX_PHOTO = 8 * 1024 * 1024;
const MAX_FILE = 25 * 1024 * 1024;

export async function storeFile(ctx: Ctx, file: File, max: number, imagesOnly: boolean) {
  if (file.size > max) throw new Error(`Fichier trop lourd (maximum ${Math.round(max / 1024 / 1024)} Mo).`);
  if (imagesOnly && !file.type.startsWith("image/")) throw new Error("La photo doit être une image.");
  const f = await prisma.fichier.create({
    data: {
      organizationId: ctx.orgId,
      nom: file.name.slice(0, 200),
      typeMime: /\.pdf$/i.test(file.name) ? "application/pdf" : file.type || "application/octet-stream",
      taille: file.size,
      contenu: new Uint8Array(await file.arrayBuffer()),
      createdById: ctx.userId,
    },
    select: { id: true },
  });
  return f.id;
}

/** Transforme le formulaire en données Prisma selon la description du module. */
export async function formToData(ctx: Ctx, def: ModuleDef, fd: FormData, allowed?: Set<string>) {
  const data: Record<string, unknown> = {};
  const virtuels: Record<string, string> = {};
  const errors: string[] = [];
  for (const f of def.fields) {
    if (allowed && !allowed.has(f.key)) continue;
    if (f.virtual) {
      const raw = String(fd.get(f.key) ?? "").trim();
      if (raw && f.options && !f.options.includes(raw)) errors.push(`Valeur invalide pour « ${f.label} ».`);
      else if (raw) virtuels[f.key] = raw;
      continue;
    }
    if (f.type === "readonly") continue;
    if (f.type === "photo" || f.type === "file") {
      const file = fd.get(f.key);
      if (file instanceof File && file.size > 0) data[f.key] = await storeFile(ctx, file, f.type === "photo" ? MAX_PHOTO : MAX_FILE, f.type === "photo");
      if (fd.get(`${f.key}__remove`) === "1") data[f.key] = null;
      continue;
    }
    if (f.type === "multi") {
      const vals = fd.getAll(f.key).map(String).filter((v) => f.options!.includes(v));
      data[f.key] = vals.length ? vals.join(", ") : null;
      continue;
    }
    const raw = String(fd.get(f.key) ?? "").trim();
    if (f.required && !raw) errors.push(`« ${f.label} » est obligatoire.`);
    if (f.type === "ref") {
      // Une référence doit désigner une fiche de la même entreprise.
      if (raw && !(await getRecord(ctx, f.ref!, raw))) errors.push(`« ${f.label} » est introuvable.`);
      data[f.key] = raw || null;
      continue;
    }
    if (f.type === "time") {
      if (raw && !/^\d{2}:\d{2}$/.test(raw)) errors.push(`« ${f.label} » doit être une heure.`);
      data[f.key] = raw || null;
      continue;
    }
    if (f.type === "date") data[f.key] = raw ? parseDate(raw) : null;
    else if (f.type === "int" || f.numeric || (def.key === "risques" && (f.key === "gravite" || f.key === "probabilite"))) {
      if (f.type === "select" && raw && f.options && !f.options.includes(raw)) errors.push(`Valeur invalide pour « ${f.label} ».`);
      const n = raw === "" ? null : Number.parseInt(raw, 10);
      if (raw !== "" && Number.isNaN(n)) errors.push(`« ${f.label} » doit être un nombre.`);
      data[f.key] = Number.isNaN(n) ? null : n;
    } else {
      if (f.type === "select" && raw && f.options && !f.options.includes(raw)) errors.push(`Valeur invalide pour « ${f.label} ».`);
      data[f.key] = raw || (f.required ? "" : null);
    }
  }
  return { data, errors, virtuels };
}

export type RefOption = { id: string; label: string };

/** Libellé d’une fiche quand elle est proposée dans une liste de choix. */
export function refLabel(mod: ModuleKey, row: Row): string {
  const t = String(row[MODULES[mod].titleField] ?? "");
  if (mod === "vehicules" && row.type) return `${t} · ${String(row.type)}`;
  if (mod === "constats") return `${t} · ${String(row.categorie ?? "")}${row.description ? ` · ${String(row.description).slice(0, 60)}` : ""}`;
  return t;
}

/** Nombre maximum de constats proposés dans une liste de choix (les plus récents). */
const MAX_REF_CONSTATS = 300;

/** Fiches d’un module proposées dans une liste de choix, pour l’entreprise courante. */
export async function refOptions(ctx: Ctx, mod: ModuleKey, include: string[] = []): Promise<RefOption[]> {
  if (mod === "constats") {
    const rows = await repo(mod).findMany({
      where: { organizationId: ctx.orgId },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      take: MAX_REF_CONSTATS,
    });
    const missing = include.filter((id) => id && !rows.some((r) => r.id === id));
    if (missing.length) rows.unshift(...(await repo(mod).findMany({ where: { organizationId: ctx.orgId, id: { in: missing } } })));
    return rows.map((r) => ({ id: r.id, label: refLabel(mod, r) }));
  }
  const rows = await listRecords(ctx, mod);
  return rows.map((r) => ({ id: r.id, label: refLabel(mod, r) }));
}

/** Options de toutes les références d’un module, indexées par module référencé. */
export async function refsFor(ctx: Ctx, def: ModuleDef, rows: Record<string, unknown>[] = []): Promise<Partial<Record<ModuleKey, RefOption[]>>> {
  const refFields = def.fields.filter((f) => f.type === "ref");
  const mods = [...new Set(refFields.map((f) => f.ref!))];
  const lists = await Promise.all(
    mods.map((m) => {
      const ids = refFields.filter((f) => f.ref === m).flatMap((f) => rows.map((r) => String(r[f.key] ?? ""))).filter(Boolean);
      return refOptions(ctx, m, [...new Set(ids)]);
    }),
  );
  return Object.fromEntries(mods.map((m, i) => [m, lists[i]]));
}
