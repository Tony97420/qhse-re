import type { Metadata } from "next";
import { DeclarerTiles } from "@/components/DeclarerTiles";
import { getCtx } from "@/lib/context";

export const metadata: Metadata = { title: "Déclarer" };

export default async function DeclarerPage() {
  const ctx = await getCtx();
  return (
    <>
      <div className="pagehead">
        <div>
          <h1>Déclarer</h1>
          <p>Que voulez-vous faire ? En cas de danger immédiat, arrêtez le travail.</p>
        </div>
      </div>
      <DeclarerTiles role={ctx.role} className="declare-grid" />
    </>
  );
}
