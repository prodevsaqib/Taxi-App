import { useState } from "react";
import {
  BarChart3,
  Bell,
  Car,
  Coins,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  UserPlus,
  Users2,
} from "lucide-react";
import { NavLink, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { CurrencyPicker } from "../components/CurrencyPicker";
import { useAuth } from "../context/AuthContext";
import { useCurrency } from "../context/CurrencyContext";

export const NAV_ITEMS = [
  { to: "/app/overview", label: "Overview", icon: LayoutDashboard },
  { to: "/app/bookings/new", label: "New booking", icon: Plus },
  { to: "/app/bookings", label: "Bookings", icon: FileText, end: true },
  { to: "/app/drivers", label: "Drivers", icon: Users2 },
  { to: "/app/reports", label: "Reports", icon: BarChart3 },
  { to: "/app/onboarding", label: "Driver onboarding", icon: UserPlus },
  { to: "/app/currencies", label: "Currencies", icon: Coins },
];

export default function DashboardLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { company, logout, updateCompany } = useAuth();
  const { currency } = useCurrency();
  const navigate = useNavigate();
  const location = useLocation();

  // Everything under /app needs a signed-in operator.
  if (!company) return <Navigate to="/login" replace state={{ from: location.pathname }} />;

  const title = NAV_ITEMS.find((n) =>
    n.end ? location.pathname === n.to : location.pathname.startsWith(n.to),
  )?.label;

  function handleLogout() {
    logout();
    navigate("/");
  }

  /** Remember the operator's currency choice on their company record. */
  function handleCurrencyChange(code) {
    if (code !== company.displayCurrency) {
      updateCompany({ displayCurrency: code }).catch(() => {
        /* display still switches locally; persistence is best-effort */
      });
    }
  }

  return (
    <div className="app-shell">
      <aside className={"sidebar" + (mobileOpen ? " sidebar-open" : "")}>
        <div className="brand brand-on-ink" style={{ padding: "22px 20px 18px" }}>
          <Car size={20} /> FleetLine
        </div>
        <nav className="side-nav">
          {NAV_ITEMS.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) => "side-item" + (isActive ? " side-item-active" : "")}
              onClick={() => setMobileOpen(false)}
            >
              <n.icon size={16} /> {n.label}
            </NavLink>
          ))}
        </nav>
        <button className="side-item side-logout" onClick={handleLogout}>
          <LogOut size={16} /> Log out
        </button>
      </aside>

      {mobileOpen && <div className="sidebar-scrim" onClick={() => setMobileOpen(false)} />}

      <div className="app-main">
        <div className="topbar">
          <button className="icon-btn mobile-only" onClick={() => setMobileOpen(true)}>
            <Menu size={18} />
          </button>
          <div className="topbar-title">{title ?? "Dashboard"}</div>
          <div className="topbar-right">
            <CurrencyPicker onChange={handleCurrencyChange} />
            <button className="icon-btn" aria-label="Notifications">
              <Bell size={17} />
            </button>
            <div className="avatar-chip">
              <span>{company.name.slice(0, 1)}</span> {company.name}
            </div>
          </div>
        </div>
        <div className="app-content">
          <Outlet context={{ companyId: company.id, company, currency }} />
        </div>
      </div>
    </div>
  );
}
