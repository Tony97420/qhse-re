import {
  AlertTriangle, Boxes, ClipboardCheck, FileText, Gauge, HardHat, ListChecks, Monitor, ScrollText, ShieldAlert, Siren, Users, Wrench, FlaskConical,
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
};

export { Gauge, Monitor, Users, ScrollText, ClipboardCheck };
