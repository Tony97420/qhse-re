import type { Metadata } from "next";
import { HorsConnexion } from "@/components/hors-connexion/HorsConnexion";

export const metadata: Metadata = { title: "Sur cet appareil" };
// Page identique pour tout le monde et sans aucune donnée : c’est elle que l’appareil garde pour s’ouvrir sans réseau.
export const dynamic = "force-static";

export default function HorsConnexionPage() {
  return <div data-hors-connexion><HorsConnexion /></div>;
}
