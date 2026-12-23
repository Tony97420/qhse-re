import { Frown, Meh, Smile } from "lucide-react";
import type { Niveau } from "@/lib/depart";

export const VISAGES: { niveau: Niveau; label: string; Icone: typeof Smile }[] = [
  { niveau: "bien", label: "Tout va bien", Icone: Smile },
  { niveau: "moyen", label: "Moyen", Icone: Meh },
  { niveau: "mal", label: "Ça ne va pas", Icone: Frown },
];
