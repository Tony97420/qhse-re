"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";

/** Bouton de suppression en deux temps : envoie le formulaire qui le contient, ou appelle `onConfirm`. */
export function ConfirmSubmit({ label, confirm, onConfirm }: { label: string; confirm: string; onConfirm?: () => void }) {
  const [armed, setArmed] = useState(false);
  return armed ? (
    <>
      <button className="btn btn-ghost btn-sm" type="button" onClick={() => setArmed(false)}>Annuler</button>
      <button className="btn btn-danger btn-sm" type={onConfirm ? "button" : "submit"} onClick={onConfirm}>{confirm}</button>
    </>
  ) : (
    <button className="btn btn-danger btn-sm" type="button" onClick={() => setArmed(true)}><Trash2 size={16} /> {label}</button>
  );
}
