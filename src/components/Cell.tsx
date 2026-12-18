import { daysFrom, frDate, stockAlert, toneOf } from "@/lib/format";
import { criticite, estClose, familleDe, riskLevel, riskScore, type ModuleDef } from "@/lib/modules";
import type { Row } from "@/lib/records";

export function Badge({ value }: { value: string }) {
  if (!value) return null;
  return <span className={`badge t-${toneOf(value)}`}>{value}</span>;
}

export function DueDate({ value, done }: { value: unknown; done?: boolean }) {
  const d = daysFrom(value);
  if (d === null) return null;
  const txt = frDate(value);
  if (done) return <>{txt}</>;
  if (d < 0) return <span className="badge t-critical" title={`En retard de ${-d} jour${d < -1 ? "s" : ""}`}>{txt}</span>;
  if (d <= 30) return <span className="badge t-high" title={`Dans ${d} jour${d > 1 ? "s" : ""}`}>{txt}</span>;
  return <>{txt}</>;
}

export function RiskScore({ row }: { row: { gravite?: unknown; probabilite?: unknown } }) {
  const s = riskScore({ gravite: row.gravite as number | null, probabilite: row.probabilite as number | null });
  const lvl = riskLevel(s);
  return <span className={`score t-${lvl.tone}`} title={lvl.label}>{s || "–"}</span>;
}

const DUE_FIELDS = new Set(["echeance", "revision", "prochaineMaintenance", "prochaineMetrologie", "finGarantie", "peremption", "prochaineEvaluation", "dateVerification", "dateLimite", "dateCT"]);

export function Criticite({ row }: { row: Record<string, unknown> }) {
  const s = criticite(row);
  const lvl = riskLevel(s);
  return <span className={`score t-${lvl.tone}`} title={lvl.label}>{s || "–"}</span>;
}

export function Cell({ def, row, k, labels }: { def: ModuleDef; row: Row; k: string; labels?: Record<string, Record<string, string>> }) {
  const field = def.fields.find((f) => f.key === k);
  if (field?.type === "ref") return <>{labels?.[field.ref!]?.[String(row[k] ?? "")] ?? ""}</>;
  if (k === "urgence") return <Badge value={String(row[k] ?? "")} />;
  if (k === "criticite") return <Criticite row={row} />;
  if (k === "famille") return <>{familleDe(row.categorie)}</>;
  if (k === "score") return <RiskScore row={row as { gravite?: unknown; probabilite?: unknown }} />;
  if (k === "alerte") return <Badge value={stockAlert(row as { quantite?: unknown; seuil?: unknown; peremption?: unknown })} />;
  const v = row[k];
  if (DUE_FIELDS.has(k)) return <DueDate value={v} done={k === "dateVerification" ? !!row.verdict : estClose(row.statut) || row.statut === "Clôturé" || row.statut === "Fait"} />;
  if (v instanceof Date) return <>{frDate(v)}</>;
  if (k === def.statusField || k === "gravite" || k === "applicable" || k === "verdict" || (def.key === "evenements" && k === "type")) return <Badge value={String(v ?? "")} />;
  if (v === null || v === undefined) return null;
  return <>{String(v)}</>;
}
