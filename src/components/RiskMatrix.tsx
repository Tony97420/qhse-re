import { riskLevel } from "@/lib/modules";
import type { Row } from "@/lib/records";

/** Matrice gravité (lignes) × probabilité (colonnes) avec le nombre de risques par case. */
export function RiskMatrix({ rows }: { rows: Row[] }) {
  const cells = [];
  for (let g = 4; g >= 1; g--) {
    cells.push(<div key={`g${g}`} className="ax">G{g}</div>);
    for (let p = 1; p <= 4; p++) {
      const n = rows.filter((r) => r.gravite === g && r.probabilite === p).length;
      const tone = riskLevel(g * p).tone;
      cells.push(
        <div key={`${g}-${p}`} className={`score t-${tone}`} style={{ width: "auto", height: "auto", opacity: n ? 1 : 0.4 }} title={`Gravité ${g}, probabilité ${p} : ${n} risque${n > 1 ? "s" : ""}`}>
          {n || ""}
        </div>,
      );
    }
  }
  cells.push(<div key="corner" className="ax" />);
  for (let p = 1; p <= 4; p++) cells.push(<div key={`p${p}`} className="ax">P{p}</div>);
  return <div className="matrix" role="img" aria-label="Matrice gravité par probabilité">{cells}</div>;
}
