import { COMMUNES } from "@/lib/communes";

/** Sites de l’entreprise puis communes, pour choisir un départ ou une destination. */
export function OptionsLieux({ sites }: { sites: { id: string; nom: string }[] }) {
  return (
    <>
      {sites.length > 0 && <optgroup label="Sites">{sites.map((s) => <option key={s.id} value={`site:${s.id}`}>{s.nom}</option>)}</optgroup>}
      <optgroup label="Communes">{COMMUNES.map((c) => <option key={c.nom} value={`commune:${c.nom}`}>{c.nom}</option>)}</optgroup>
    </>
  );
}
