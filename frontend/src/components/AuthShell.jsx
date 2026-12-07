import { Car, CheckCircle2 } from "lucide-react";
import { Link } from "react-router-dom";

/** Two-column sign-in layout shared by the operator, verification and driver screens. */
export function AuthShell({ children, side, tagline = "Booking and dispatch for taxi and private hire operators." }) {
  return (
    <div className="k-public k-auth">
      <div className="k-auth-side">
        <Link to="/" className="k-brand" style={{ padding: 0 }}>
          <span className="k-brand-mark">
            <Car size={17} />
          </span>
          FleetLine
        </Link>
        {side}
        <p className="k-small" style={{ color: "#7b8aa5" }}>
          {tagline}
        </p>
      </div>
      <div className="k-auth-main">{children}</div>
    </div>
  );
}

const OPERATOR_POINTS = [
  "Live dispatch console with map and driver board",
  "PHV licence and document expiry tracking",
  "Your tariff, booking page and passenger texts",
  "Account customers and VAT invoices",
];

export function SidePoints({ title, points = OPERATOR_POINTS }) {
  return (
    <div>
      <h2 style={{ color: "#fff", fontSize: 30, lineHeight: 1.15 }}>{title}</h2>
      <ul style={{ listStyle: "none", padding: 0, marginTop: 22, display: "flex", flexDirection: "column", gap: 12 }}>
        {points.map((p) => (
          <li key={p} className="k-row">
            <CheckCircle2 size={18} color="#4ade80" /> {p}
          </li>
        ))}
      </ul>
    </div>
  );
}
