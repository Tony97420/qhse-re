import Link from "next/link";
import { BookOpenCheck, ChevronRight } from "lucide-react";
import { enRetard, type Recu } from "@/lib/diffusions";
import { frDate } from "@/lib/format";

/** Documents reçus et pas encore confirmés, en tête de l’accueil et de la page « Documents à lire ». */
export function ALire({ items }: { items: Recu[] }) {
  if (items.length === 0) return null;
  return (
    <section className="alire" aria-labelledby="t-alire">
      <h2 id="t-alire"><BookOpenCheck size={20} /> {items.length > 1 ? `${items.length} documents à lire` : "Un document à lire"}</h2>
      <ul>
        {items.map((x) => (
          <li key={x.id}>
            <Link href={`/diffusions/${x.id}`}>
              <span>
                <b>{x.titre}</b>
                <span className="muted">
                  {x.categorie}
                  {x.dateLimite && (enRetard(x) ? <span className="retard"> · à lire avant le {frDate(x.dateLimite)}, en retard</span> : ` · à lire avant le ${frDate(x.dateLimite)}`)}
                </span>
              </span>
              <ChevronRight size={20} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
