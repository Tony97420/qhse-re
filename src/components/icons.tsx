import {
  AlertTriangle, Boxes, Building2, ClipboardCheck, FileText, FlaskConical, Gauge, Handshake, HardHat, LayoutList, ListChecks, Monitor,
  OctagonX, ScrollText, ClipboardList, Scale, ShieldAlert, Siren, Truck, Users, Wrench, Hammer,
} from "lucide-react";
import type { ModuleKey } from "@/lib/modules";

export const MODULE_ICONS: Record<ModuleKey, typeof Gauge> = {
  risques: ShieldAlert,
  signalements: AlertTriangle,
  evenements: Siren,
  prevention: HardHat,
  expositions: FlaskConical,
  actions: ListChecks,
  documents: FileText,
  equipements: Wrench,
  stock: Boxes,
  stopwork: OctagonX,
  interventions: Hammer,
  sites: Building2,
  vehicules: Truck,
  prestataires: Handshake,
  constats: ClipboardList,
  exigences: Scale,
};

export { Gauge, Monitor, Users, ScrollText, ClipboardCheck, LayoutList };
