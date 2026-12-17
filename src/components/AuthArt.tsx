import { Logo } from "./Logo";

export function AuthArt() {
  return (
    <aside className="auth-art">
      <div style={{ display: "flex", alignItems: "center", gap: 12, fontWeight: 800, fontSize: "1.25rem" }}>
        <Logo size={34} /> QHSE.RE
      </div>
      <div>
        <p className="headline">La prévention, au même endroit.</p>
        <p>Risques, signalements, accidents, actions et documents qualité, partagés avec toute l’équipe, du bureau à l’atelier.</p>
      </div>
      <p className="tall" style={{ fontSize: "0.875rem" }}>Données hébergées en France.</p>
    </aside>
  );
}
