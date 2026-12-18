"use client";

import { useEffect, useRef } from "react";
import { Eraser } from "lucide-react";

/** Zone de signature au doigt ou à la souris. Renvoie une image PNG (data URL), ou null si vide. */
export function SignaturePad({ value, onChange, label = "Signature" }: { value: string | null; onChange: (v: string | null) => void; label?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const dirty = useRef(false);

  useEffect(() => {
    const c = ref.current!;
    const ratio = window.devicePixelRatio || 1;
    const { width, height } = c.getBoundingClientRect();
    c.width = Math.round(width * ratio);
    c.height = Math.round(height * ratio);
    const g = c.getContext("2d")!;
    g.scale(ratio, ratio);
    g.lineWidth = 2.2;
    g.lineCap = "round";
    g.lineJoin = "round";
    g.strokeStyle = "#14181d";
    if (value) {
      const img = new Image();
      img.onload = () => g.drawImage(img, 0, 0, width, height);
      img.src = value;
      dirty.current = true;
    }
    // La valeur initiale ne sert qu’au premier rendu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function pos(e: React.PointerEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top] as const;
  }

  return (
    <div className="sigpad">
      <div className="sigpad-head">
        <span className="label">{label}</span>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => {
            const c = ref.current!;
            c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
            dirty.current = false;
            onChange(null);
          }}
        >
          <Eraser size={16} /> Effacer
        </button>
      </div>
      <canvas
        ref={ref}
        aria-label={`${label} : signez dans le cadre`}
        role="img"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drawing.current = true;
          const g = e.currentTarget.getContext("2d")!;
          const [x, y] = pos(e);
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + 0.1, y + 0.1);
          g.stroke();
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          const g = e.currentTarget.getContext("2d")!;
          const [x, y] = pos(e);
          g.lineTo(x, y);
          g.stroke();
          dirty.current = true;
        }}
        onPointerUp={(e) => {
          drawing.current = false;
          if (dirty.current) onChange(e.currentTarget.toDataURL("image/png"));
        }}
        onPointerCancel={() => (drawing.current = false)}
      />
      {!value && <p className="hint">Signez dans le cadre avec le doigt ou la souris.</p>}
    </div>
  );
}
