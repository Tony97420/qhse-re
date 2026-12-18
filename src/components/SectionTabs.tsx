"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { rubriqueDe, type Rubrique } from "@/lib/navigation";

/** Onglets de la rubrique courante (ex. Suivre : plan d’actions, constats, contrôles…). */
export function SectionTabs({ rubriques }: { rubriques: Rubrique[] }) {
  const path = usePathname();
  const r = rubriqueDe(rubriques, path);
  if (!r || r.onglets.length < 2) return null;
  const seg = "/" + (path.split("/")[1] ?? "");
  return (
    <nav className="sectiontabs" aria-label={`Rubrique ${r.label}`}>
      {r.onglets.map((o) => (
        <Link key={o.href} href={o.href} aria-current={o.href === seg ? "page" : undefined}>
          {o.label}
          {!!o.count && <span className={o.hot ? "n hot" : "n"}>{o.count}</span>}
        </Link>
      ))}
    </nav>
  );
}
