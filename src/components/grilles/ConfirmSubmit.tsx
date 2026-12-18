"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";

/** Bouton de suppression en deux temps, à placer dans un formulaire. */
export function ConfirmSubmit({ label, confirm }: { label: string; confirm: string }) {
  const [armed, setArmed] = useState(false);
  return armed ? (
    <>
      <button className="btn btn-ghost btn-sm" type="button" onClick={() => setArmed(false)}>Annuler</button>
      <button className="btn btn-danger btn-sm" type="submit">{confirm}</button>
    </>
  ) : (
    <button className="btn btn-danger btn-sm" type="button" onClick={() => setArmed(true)}><Trash2 size={16} /> {label}</button>
  );
}
