import { frDate } from "@/lib/format";
import { Badge } from "./Cell";

type Item = { id: string; date: Date | null; lieu: string; description: string | null; gravite: string | null; photoId: string | null };

export function SignalementFeed({ items }: { items: Item[] }) {
  if (items.length === 0) return <p className="muted">Aucun signalement pour le moment.</p>;
  return (
    <ul className="feed">
      {items.map((s) => (
        <li key={s.id}>
          {s.photoId ? <img src={`/api/fichiers/${s.photoId}`} alt="" /> : <div className="ph" />}
          <div>
            <b>{s.lieu}</b> {s.gravite && <Badge value={s.gravite} />}
            <div className="muted" style={{ fontSize: "0.875rem" }}>{frDate(s.date)}</div>
            <div>{(s.description ?? "").slice(0, 140)}</div>
          </div>
        </li>
      ))}
    </ul>
  );
}
