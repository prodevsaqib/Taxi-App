import {
  BarChart3,
  Building2,
  Car,
  ClipboardList,
  CreditCard,
  FileBadge2,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Map,
  Menu,
  Plus,
  Radio,
  Settings,
  ShieldCheck,
  Users2,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { ToastProvider } from "../components/kit";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import { initials, marketOf, time } from "../lib/format";
import { setMapsRegion } from "../lib/googleMaps";

const NAV = [
  {
    group: "Operations",
    items: [
      { to: "/app", label: "Dispatch", icon: Radio, end: true },
      { to: "/app/bookings/new", label: "New booking", icon: Plus },
      { to: "/app/bookings", label: "Bookings", icon: ClipboardList, end: true },
      { to: "/app/overview", label: "Dashboard", icon: LayoutDashboard },
    ],
  },
  {
    group: "Fleet",
    items: [
      { to: "/app/drivers", label: "Drivers & vehicles", icon: Users2 },
      { to: "/app/compliance", label: "Licensing", icon: FileBadge2, badge: "blocked" },
    ],
  },
  {
    group: "Business",
    items: [
      { to: "/app/accounts", label: "Accounts & invoices", icon: Building2 },
      { to: "/app/reports", label: "Reports", icon: BarChart3 },
    ],
  },
  {
    group: "Admin",
    items: [
      { to: "/app/settings", label: "Settings", icon: Settings },
      { to: "/app/billing", label: "Plan & billing", icon: CreditCard, roles: ["owner"] },
      { to: "/app/privacy", label: "Privacy & audit", icon: ShieldCheck, roles: ["owner", "admin"] },
    ],
  },
];

const TITLES = [
  ["/app/bookings/new", "New booking"],
  ["/app/bookings", "Bookings"],
  ["/app/overview", "Dashboard"],
  ["/app/drivers/new", "Add driver"],
  ["/app/drivers", "Drivers & vehicles"],
  ["/app/compliance", "Licensing & compliance"],
  ["/app/accounts", "Accounts & invoices"],
  ["/app/reports", "Reports"],
  ["/app/settings", "Settings"],
  ["/app/billing", "Plan & billing"],
  ["/app/privacy", "Privacy & audit"],
  ["/app", "Dispatch"],
];

function Clock({ market }) {
  const [now, setNow] = useState(() => new Date().toISOString());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date().toISOString()), 15_000);
    return () => clearInterval(t);
  }, []);
  return <span className="k-top-clock">{time(now, market)} {market.timezone.split("/")[1]?.replace("_", " ")}</span>;
}

function bannerKind(company) {
  const sub = company?.subscription;
  if (!sub) return null;
  const expired = sub.status === "trialing" && sub.trialEndsAt && new Date(sub.trialEndsAt) < new Date();
  if (sub.status === "trialing" && !expired) return "trial";
  if (expired || ["canceled", "past_due"].includes(sub.status)) return "lapsed";
  return null;
}

function TrialBanner({ company, role }) {
  const sub = company?.subscription;
  const kind = bannerKind(company);
  const expired = kind === "lapsed" && sub.status === "trialing";
  if (kind === "trial") {
    const days = Math.max(0, Math.ceil((new Date(sub.trialEndsAt) - Date.now()) / 86_400_000));
    return (
      <div className="k-banner">
        {days} day{days === 1 ? "" : "s"} left in your free trial.
        {role === "owner" && (
          <Link className="k-link" to="/app/billing">
            Choose a plan
          </Link>
        )}
      </div>
    );
  }
  if (kind === "lapsed") {
    return (
      <div className="k-banner k-banner-red">
        {expired ? "Your free trial has ended." : sub.status === "past_due" ? "Your last payment failed." : "Your subscription is cancelled."} Bookings are read-only until a plan is active.
        {role === "owner" && (
          <Link className="k-link" to="/app/billing">
            Go to billing
          </Link>
        )}
      </div>
    );
  }
  return null;
}

export default function AppLayout() {
  const { company, user, role, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [blocked, setBlocked] = useState(0);
  const location = useLocation();
  const navigate = useNavigate();
  const market = marketOf(company);

  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    if (company) setMapsRegion(market.mapsRegion);
  }, [company, market.mapsRegion]);
  useEffect(() => {
    if (!company) return;
    api
      .compliance()
      .then((c) => setBlocked(c.summary.blocked))
      .catch(() => {});
  }, [company, location.pathname]);

  if (!company) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (user?.emailVerified === false) return <Navigate to="/verify-email" replace />;

  const title = TITLES.find(([p]) => location.pathname.startsWith(p))?.[1] || "FleetLine";
  const hasBanner = Boolean(bannerKind(company));

  return (
    <ToastProvider>
      <div className={`k-app k-shell${hasBanner ? " k-has-banner" : ""}`}>
        <aside className={`k-side${open ? " k-side-open" : ""}`} aria-label="Main navigation">
          <Link to="/app" className="k-brand">
            <span className="k-brand-mark">
              <Car size={17} />
            </span>
            FleetLine
          </Link>
          <div className="k-side-company">
            <span className="k-avatar">
              {company.branding?.logoUrl ? <img src={company.branding.logoUrl} alt="" /> : initials(company.name)}
            </span>
            <div className="k-ellipsis">
              <strong className="k-ellipsis">{company.name}</strong>
              <span>
                {company.licensing?.operatorLicenceNumber ? `Operator ${company.licensing.operatorLicenceNumber}` : market.country === "GB" ? "Add your operator licence" : market.currency}
              </span>
            </div>
          </div>
          <nav className="k-nav">
            {NAV.map((g) => {
              const items = g.items.filter((i) => !i.roles || i.roles.includes(role));
              if (!items.length) return null;
              return (
                <div key={g.group}>
                  <div className="k-nav-group">{g.group}</div>
                  {items.map((i) => (
                    <NavLink key={i.to} to={i.to} end={i.end} className="k-nav-item">
                      <i.icon size={17} />
                      {i.label}
                      {i.badge === "blocked" && blocked > 0 && <span className="k-nav-badge">{blocked}</span>}
                    </NavLink>
                  ))}
                </div>
              );
            })}
          </nav>
          <div className="k-side-foot">
            <Link to="/help" className="k-nav-item">
              <HelpCircle size={17} /> Help centre
            </Link>
            <button
              className="k-nav-item"
              onClick={() => {
                logout();
                navigate("/");
              }}
            >
              <LogOut size={17} /> Sign out
            </button>
          </div>
        </aside>
        {open && <div className="k-side-scrim" onClick={() => setOpen(false)} />}

        <div className="k-main">
          <header className="k-top">
            <button className="k-icon-btn k-only-mobile" onClick={() => setOpen(true)} aria-label="Open menu">
              <Menu size={20} />
            </button>
            <div className="k-top-title">{title}</div>
            <div className="k-top-right">
              <span className="k-currency-chip" title={`All amounts are in ${market.currency}, set by your country at signup`}>
                {market.currency}
              </span>
              <Clock market={market} />
              <Link to="/app/bookings/new" className="k-btn k-btn-accent k-btn-sm k-hide-mobile" style={{ display: "inline-flex" }}>
                <Plus size={15} /> New booking
              </Link>
              <div className="k-user-chip">
                <span className="k-avatar k-avatar-round" style={{ width: 30, height: 30, fontSize: 11.5 }}>
                  {initials(user?.name || company.name)}
                </span>
                <span className="k-ellipsis" style={{ maxWidth: 140 }}>
                  {user?.name || company.name}
                  <span className="k-muted k-small" style={{ display: "block", fontWeight: 500, textTransform: "capitalize" }}>
                    {role}
                  </span>
                </span>
              </div>
            </div>
          </header>
          <TrialBanner company={company} role={role} />
          <main>
            <Outlet context={{ company, market, role, user }} />
          </main>
        </div>

        <nav className="k-bottom-nav" aria-label="Quick navigation">
          <NavLink to="/app" end>
            <Map size={20} />
            Dispatch
          </NavLink>
          <NavLink to="/app/bookings" end>
            <ClipboardList size={20} />
            Bookings
          </NavLink>
          <Link to="/app/bookings/new" className="k-fab" aria-label="New booking">
            <span>
              <Plus size={22} />
            </span>
          </Link>
          <NavLink to="/app/drivers">
            <Users2 size={20} />
            Drivers
          </NavLink>
          <button onClick={() => setOpen(true)}>
            <Menu size={20} />
            More
          </button>
        </nav>
      </div>
    </ToastProvider>
  );
}
