import Link from "next/link";
import { AlertTriangle, ClipboardCheck, CloudSun, Hammer, OctagonX, Siren } from "lucide-react";
import { can, type Role } from "@/lib/permissions";

/** Les gestes du terrain, du plus urgent au plus courant. */
export function DeclarerTiles({ role, className = "terrain" }: { role: Role; className?: string }) {
  const tuiles = [
    { href: "/stopwork/nouveau", label: "Stop work", sub: "Arrêter un travail dangereux", Icon: OctagonX, tone: "stop", ok: can(role, "create", "stopwork") },
    { href: "/controles", label: "Faire un contrôle", sub: "Véhicule, site, évaluation", Icon: ClipboardCheck, tone: "", ok: can(role, "create", "releves") },
    { href: "/evenements/nouveau", label: "Fiche d’incident", sub: "Accident, presqu’accident, déversement", Icon: Siren, tone: "", ok: can(role, "create", "evenements") },
    { href: "/signalements/nouveau", label: "Situation dangereuse", sub: "Une photo, un lieu", Icon: AlertTriangle, tone: "", ok: can(role, "create", "signalements") },
    { href: "/interventions/nouveau", label: "Demande d’intervention", sub: "Problème technique", Icon: Hammer, tone: "", ok: can(role, "create", "interventions") },
    { href: "/trajet", label: "Itinéraire et météo", sub: "À vérifier avant de partir", Icon: CloudSun, tone: "", ok: can(role, "create", "releves") },
  ].filter((t) => t.ok);
  return (
    <nav className={className} aria-label="Actions terrain">
      {tuiles.map(({ href, label, sub, Icon, tone }) => (
        <Link key={href} href={href} className={`terrain-tile ${tone}`}>
          <Icon size={26} strokeWidth={2} />
          <b>{label}</b>
          <span>{sub}</span>
        </Link>
      ))}
    </nav>
  );
}
