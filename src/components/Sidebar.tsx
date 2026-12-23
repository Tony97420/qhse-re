"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { BookOpenCheck, CalendarDays, FileText, Gauge, Inbox, ListChecks, LogOut, Menu, Plus, Route, Scale, Settings, Truck, X } from "lucide-react";
import { Logo } from "./Logo";
import { rubriqueDe, type Rubrique, type RubriqueKey } from "@/lib/navigation";
import { authClient } from "@/lib/auth-client";
import { desinscrireAppareil } from "./depart/NotificationsDepart";

type Props = {
  rubriques: Rubrique[];
  salarie: boolean;
  /** Le logisticien gère le planning ; le salarié n’y voit que ses tournées. */
  gerePlanning: boolean;
  peutDeclarer: boolean;
  voitDocuments: boolean;
  /** Documents reçus, pas encore confirmés. */
  aLire: number;
  /** Départs du jour qui demandent une suite. */
  alertesDepart: number;
  userName: string;
  roleLabel: string;
  orgName: string;
  logo?: { src: string; alt: string } | null;
};

const ICONES: Record<RubriqueKey, typeof Gauge> = { suivre: ListChecks, conformite: Scale, ressources: Truck, reglages: Settings };

export function Sidebar({ rubriques, salarie, gerePlanning, peutDeclarer, voitDocuments, aLire, alertesDepart, userName, roleLabel, orgName, logo }: Props) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const courante = rubriqueDe(rubriques, path);
  const segs = path.split("/").filter(Boolean);

  const link = (href: string, label: string, Icon: typeof Gauge, actif: boolean, count?: number, hot = false) => (
    <Link key={href} href={href} onClick={() => setOpen(false)} className="navlink" aria-current={actif ? "page" : undefined}>
      <Icon size={20} strokeWidth={1.75} />
      {label}
      {!!count && <span className={hot ? "count hot" : "count"}>{count}</span>}
    </Link>
  );
  const rub = (r: Rubrique) => link(r.href, r.label, ICONES[r.key], courante?.key === r.key, r.count, r.hot);
  const reglages = rubriques.find((r) => r.key === "reglages");
  // Le bouton flottant « Déclarer » sur téléphone, sauf dans un formulaire ou une grille en cours.
  const fab = peutDeclarer && segs.length <= 1 && !["declarer", "depart", "departs"].includes(segs[0]);

  async function signOut() {
    // Un téléphone partagé ne doit plus recevoir les alertes de la personne qui se déconnecte.
    await desinscrireAppareil().catch(() => {});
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
        {logo && (
          <div className="orglogo">
            {/* eslint-disable-next-line @next/next/no-img-element -- logo servi par l’API fichiers, taille libre */}
            <img src={logo.src} alt={logo.alt} />
          </div>
        )}
        {peutDeclarer && (
          <Link href="/declarer" onClick={() => setOpen(false)} className="declare" aria-current={segs[0] === "declarer" ? "page" : undefined}>
            <Plus size={20} strokeWidth={2.5} /> Déclarer
          </Link>
        )}
        {link("/", "Accueil", Gauge, path === "/")}
        {salarie ? (
          <>
            {gerePlanning && link("/departs", "Départs", Route, segs[0] === "departs", alertesDepart, true)}
            {link("/planning", gerePlanning ? "Planning" : "Mon planning", CalendarDays, segs[0] === "planning")}
            {peutDeclarer && !gerePlanning && link("/depart", "Avant le départ", Route, segs[0] === "depart" || segs[0] === "trajet")}
            {link("/mes-declarations", "Mes déclarations", Inbox, segs[0] === "mes-declarations")}
            {link("/diffusions", "Documents à lire", BookOpenCheck, segs[0] === "diffusions", aLire, true)}
            {voitDocuments && link("/documents", "Documents qualité", FileText, segs[0] === "documents")}
          </>
        ) : (
          rubriques.filter((r) => r.key !== "reglages").map(rub)
        )}
        <div className="side-foot">
          {reglages && <div style={{ margin: "0 -10px 12px" }}>{rub(reglages)}</div>}
          <b>{userName}</b>
          <span>{roleLabel} · {orgName}</span>
          <button type="button" className="navlink" onClick={signOut} style={{ background: "none", border: 0, width: "100%", marginTop: 8, cursor: "pointer", font: "inherit" }}>
            <LogOut size={18} strokeWidth={1.75} /> Se déconnecter
          </button>
        </div>
      </nav>
      {fab && (
        <Link href="/declarer" className="fab" aria-label="Déclarer">
          <Plus size={22} strokeWidth={2.5} /> Déclarer
        </Link>
      )}
    </>
  );
}
