"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { LogOut, Menu, X } from "lucide-react";
import { Logo } from "./Logo";
import { ClipboardCheck, Gauge, LayoutList, MODULE_ICONS, Monitor, ScrollText, Users } from "./icons";
import { MODULES, type ModuleKey } from "@/lib/modules";
import { authClient } from "@/lib/auth-client";

type Props = {
  modules: { key: ModuleKey; count: number }[];
  showUsers: boolean;
  showGrilles: boolean;
  showJournal: boolean;
  userName: string;
  roleLabel: string;
  orgName: string;
};

export function Sidebar({ modules, showUsers, showGrilles, showJournal, userName, roleLabel, orgName }: Props) {
  const path = usePathname();
  const [open, setOpen] = useState(false);

  const is = (href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));
  const link = (href: string, label: string, Icon: typeof Gauge, count?: number, hot = false) => (
    <Link key={href} href={href} onClick={() => setOpen(false)} className="navlink" aria-current={is(href) ? "page" : undefined}>
      <Icon size={18} strokeWidth={1.75} />
      {label}
      {count !== undefined && <span className={hot ? "count hot" : "count"}>{count}</span>}
    </Link>
  );

  const items = modules.flatMap(({ key, count }, i) => {
    const def = MODULES[key];
    const first = i === 0 || MODULES[modules[i - 1].key].group !== def.group;
    return [
      first ? <h6 key={`g-${def.group}`}>{def.group}</h6> : null,
      // Les contrôles ouvrent la section Terrain : c’est le geste quotidien.
      first && def.group === "Terrain" ? link("/controles", "Contrôles", ClipboardCheck) : null,
      link(`/${key}`, def.title, MODULE_ICONS[key], count, key === "stopwork" && count > 0),
    ];
  });

  async function signOut() {
    await authClient.signOut();
    window.location.href = "/connexion";
  }

  return (
    <>
      <header className="topbar">
        <button className="iconbtn" type="button" aria-label="Ouvrir le menu" aria-expanded={open} onClick={() => setOpen(true)}>
          <Menu size={22} />
        </button>
        <Link href="/" className="brand" onClick={() => setOpen(false)}><Logo size={26} /> QHSE.RE</Link>
      </header>
      {open && <div className="scrim" onClick={() => setOpen(false)} />}
      <nav className="side" data-open={open} aria-label="Navigation principale">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <Link href="/" className="brand"><Logo /> QHSE.RE</Link>
          {open && (
            <button className="iconbtn" type="button" aria-label="Fermer le menu" onClick={() => setOpen(false)} style={{ marginTop: -14 }}>
              <X size={20} />
            </button>
          )}
        </div>
        {link("/", "Tableau de bord", Gauge)}
        {link("/affichage", "Écran d’affichage", Monitor)}
        {items}
        {(showUsers || showJournal || showGrilles) && <h6>Administration</h6>}
        {showGrilles && link("/grilles", "Grilles", LayoutList)}
        {showUsers && link("/utilisateurs", "Utilisateurs", Users)}
        {showJournal && link("/journal", "Journal d’activité", ScrollText)}
        <div className="side-foot">
          <b>{userName}</b>
          <span>{roleLabel} · {orgName}</span>
          <button type="button" className="navlink" onClick={signOut} style={{ background: "none", border: 0, width: "100%", marginTop: 8, cursor: "pointer", font: "inherit" }}>
            <LogOut size={18} strokeWidth={1.75} /> Se déconnecter
          </button>
        </div>
      </nav>
    </>
  );
}
