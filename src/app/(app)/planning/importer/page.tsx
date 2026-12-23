import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { ImportPlanning } from "@/components/planning/ImportPlanning";
import { getCtx } from "@/lib/context";
import { can } from "@/lib/permissions";
import { contexteNoms } from "@/lib/planning";

export const metadata: Metadata = { title: "Importer un planning" };

export default async function ImporterPage() {
  const ctx = await getCtx();
  if (!can(ctx.role, "create", "planning")) notFound();
  return (
    <>
      <Link href="/planning" className="crumb"><ChevronLeft size={16} /> Planning</Link>
      <div className="pagehead">
        <div>
          <h1>Importer un planning</h1>
          <p>Choisissez votre fichier Excel habituel, vérifiez ce qui a été lu, puis enregistrez. Les congés et arrêts de travail ne sont pas repris.</p>
        </div>
      </div>
      <ImportPlanning {...await contexteNoms(ctx)} />
    </>
  );
}
