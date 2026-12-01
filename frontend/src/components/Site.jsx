import { Car, Menu, X } from "lucide-react";
import { useState } from "react";
import { Link, NavLink } from "react-router-dom";

/** Marketing-site header and footer shared by public pages. */
export function SiteNav() {
  const [open, setOpen] = useState(false);
  const links = [
    ["/#features", "Features"],
    ["/pricing", "Pricing"],
    ["/help", "Help"],
    ["/driver/login", "Driver app"],
  ];
  return (
    <header className="k-site-nav">
      <div className="k-site-nav-inner">
        <Link to="/" className="k-brand" style={{ padding: 0 }}>
          <span className="k-brand-mark">
            <Car size={17} />
          </span>
          FleetLine
        </Link>
        <nav className="k-site-links">
          {links.map(([to, label]) => (
            <NavLink key={to} to={to}>
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="k-site-cta">
          <Link to="/login" className="k-btn k-btn-ghost k-btn-sm" style={{ color: "#e2e8f0" }}>
            Sign in
          </Link>
          <Link to="/signup" className="k-btn k-btn-accent k-btn-sm">
            Start free trial
          </Link>
          <button className="k-icon-btn k-only-mobile" style={{ color: "#fff" }} aria-label="Menu" onClick={() => setOpen((o) => !o)}>
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>
      {open && (
        <nav className="k-container" style={{ display: "flex", flexDirection: "column", paddingBottom: 12 }}>
          {links.map(([to, label]) => (
            <Link key={to} to={to} onClick={() => setOpen(false)} style={{ color: "#e2e8f0", padding: "10px 4px", textDecoration: "none", fontWeight: 500 }}>
              {label}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="k-footer">
      <div className="k-container k-footer-grid">
        <div>
          <div className="k-brand" style={{ padding: 0, marginBottom: 8 }}>
            <span className="k-brand-mark">
              <Car size={17} />
            </span>
            FleetLine
          </div>
          <p>Booking and dispatch software for UK taxi and private hire operators.</p>
        </div>
        <div className="k-stack" style={{ gap: 6 }}>
          <strong style={{ color: "#fff" }}>Product</strong>
          <Link to="/#features">Features</Link>
          <Link to="/pricing">Pricing</Link>
          <Link to="/driver/login">Driver app</Link>
        </div>
        <div className="k-stack" style={{ gap: 6 }}>
          <strong style={{ color: "#fff" }}>Support</strong>
          <Link to="/help">Help centre</Link>
          <a href="mailto:support@fleetline.app">support@fleetline.app</a>
        </div>
        <div className="k-stack" style={{ gap: 6 }}>
          <strong style={{ color: "#fff" }}>Legal</strong>
          <Link to="/legal/terms">Terms</Link>
          <Link to="/legal/privacy">Privacy</Link>
          <Link to="/legal/dpa">Data processing</Link>
          <Link to="/legal/cookies">Cookies</Link>
        </div>
      </div>
      <div className="k-container" style={{ marginTop: 20 }}>© {new Date().getFullYear()} FleetLine</div>
    </footer>
  );
}
