import {
  ArrowRight,
  BarChart3,
  Building2,
  Car,
  Check,
  CircleDot,
  Navigation,
  Radio,
  Shield,
  Truck,
  UserPlus,
  Zap,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { CurrencyPicker } from "../components/CurrencyPicker";
import { RouteLine } from "../components/RouteLine";
import { ErrorNote, Loading } from "../components/ui";
import { useCurrency } from "../context/CurrencyContext";
import { api } from "../lib/api";
import { useAsync } from "../lib/useAsync";
import { C } from "../theme";

const FEATURES = [
  {
    icon: Navigation,
    title: "Auto-assign dispatch",
    body: "New bookings route instantly to the nearest waiting driver — or hand-pick one yourself.",
  },
  {
    icon: BarChart3,
    title: "Reporting that filters",
    body: "Slice bookings by status, date range, or driver in seconds. Export what your ops team needs.",
  },
  {
    icon: UserPlus,
    title: "Driver onboarding",
    body: "A guided flow for adding drivers, vehicles, and documents — ready to accept rides same day.",
  },
  {
    icon: Shield,
    title: "Fleet-wide visibility",
    body: "See every driver's status — waiting, on a trip, or offline — from a single live board.",
  },
];

const STEPS = [
  {
    n: "Take the booking",
    body: "A dispatcher enters pickup, drop-off and customer details from the dashboard.",
  },
  {
    n: "Match a driver",
    body: "Auto-assign finds the nearest waiting driver, or your team assigns one manually.",
  },
  {
    n: "Track it through",
    body: "Status updates from assigned to in-progress to completed, logged for reporting.",
  },
];

export default function Landing() {
  const navigate = useNavigate();
  const { currency } = useCurrency();
  const { data: plans, loading, error, reload } = useAsync(() => api.plans(currency), [currency]);

  return (
    <div className="landing">
      <header className="l-nav">
        <div className="l-nav-inner">
          <Link to="/" className="brand">
            <Car size={20} /> FleetLine
          </Link>
          <nav className="l-nav-links">
            <a href="#features">Features</a>
            <a href="#how">How it works</a>
            <a href="#pricing">Pricing</a>
          </nav>
          <div className="l-nav-actions">
            <CurrencyPicker dark />
            <Link className="btn btn-ghost-dark" to="/driver/login">
              Driver sign in
            </Link>
            <Link className="btn btn-ghost-dark" to="/login">
              Log in
            </Link>
            <Link className="btn btn-primary" to="/pricing">
              Start free trial
            </Link>
          </div>
        </div>
      </header>

      <section className="hero">
        <div className="hero-grid">
          <div className="hero-copy">
            <div className="eyebrow">
              <Radio size={13} /> Live dispatch, built for city fleets
            </div>
            <h1>
              Every ride,
              <br />
              routed the moment
              <br />
              it&apos;s booked.
            </h1>
            <p>
              FleetLine gives taxi and car-hire companies one dashboard to take bookings, assign
              drivers automatically, and see the whole fleet moving in real time — priced and
              reported in any currency you operate in.
            </p>
            <div className="hero-actions">
              <Link className="btn btn-primary btn-lg" to="/pricing">
                Start free trial <ArrowRight size={16} />
              </Link>
              <Link className="btn btn-outline-dark btn-lg" to="/login">
                See a live dashboard
              </Link>
            </div>
            <div className="hero-proof">
              Trusted by dispatch teams in Lahore, Karachi &amp; Islamabad
            </div>
          </div>
          <div className="hero-visual">
            <RouteLine w={640} h={420} />
            <div className="hero-chip hero-chip-1">
              <CircleDot size={9} color={C.cyan} /> Pickup logged — DHA Phase 5
            </div>
            <div className="hero-chip hero-chip-2">
              <Car size={13} color={C.amber} /> Bilal Khan assigned · 2 min away
            </div>
          </div>
        </div>
      </section>

      <section className="l-stats">
        <div className="l-stats-inner">
          <div>
            <div className="l-stat-num">1,200+</div>
            <div className="l-stat-label">Drivers dispatched daily</div>
          </div>
          <div>
            <div className="l-stat-num">40 sec</div>
            <div className="l-stat-label">Average auto-assign time</div>
          </div>
          <div>
            <div className="l-stat-num">98.4%</div>
            <div className="l-stat-label">Bookings matched on first try</div>
          </div>
          <div>
            <div className="l-stat-num">30+</div>
            <div className="l-stat-label">Fleet operators onboard</div>
          </div>
        </div>
      </section>

      <section className="section" id="features">
        <div className="section-head">
          <div className="eyebrow eyebrow-light">
            <Zap size={13} /> Built for dispatch
          </div>
          <h2>Everything a control room needs, none of the clutter.</h2>
        </div>
        <div className="feature-grid">
          {FEATURES.map((f) => (
            <div className="feature-card" key={f.title}>
              <div className="feature-icon">
                <f.icon size={18} />
              </div>
              <h3>{f.title}</h3>
              <p>{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="section section-alt" id="how">
        <div className="section-head">
          <div className="eyebrow eyebrow-light">
            <Truck size={13} /> How it works
          </div>
          <h2>From booking to drop-off, in three moves.</h2>
        </div>
        <div className="how-grid">
          {STEPS.map((s, i) => (
            <div className="how-card" key={s.n}>
              <div className="how-index">{String(i + 1).padStart(2, "0")}</div>
              <h3>{s.n}</h3>
              <p>{s.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="section" id="pricing">
        <div className="section-head">
          <div className="eyebrow eyebrow-light">
            <Building2 size={13} /> Pricing
          </div>
          <h2>Plans that scale with your fleet.</h2>
          <p className="muted small" style={{ marginTop: 10 }}>
            Shown in {currency}. Switch currency from the top bar — billing is converted at the
            current rate.
          </p>
        </div>

        <ErrorNote error={error} onRetry={reload} />
        {loading && <Loading label="Loading plans…" />}

        {plans && (
          <div className="pricing-grid">
            {plans.map((p) => (
              <div
                className={"pricing-card" + (p.featured ? " pricing-card-featured" : "")}
                key={p.id}
              >
                {p.featured && <div className="pricing-badge">Most popular</div>}
                <h3>{p.name}</h3>
                <p className="pricing-tagline">{p.tagline}</p>
                <div className="pricing-price">
                  {p.price.formatted}
                  <span>/month</span>
                </div>
                <ul className="pricing-features">
                  {p.features.map((f) => (
                    <li key={f}>
                      <Check size={14} /> {f}
                    </li>
                  ))}
                </ul>
                <button
                  className={"btn btn-lg " + (p.featured ? "btn-primary" : "btn-outline-dark")}
                  style={{ width: "100%" }}
                  onClick={() => navigate(`/pricing?plan=${p.id}`)}
                >
                  Choose {p.name}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="cta-band">
        <h2>Put your fleet on one screen.</h2>
        <p>Start a free 14-day trial. No card required.</p>
        <Link className="btn btn-primary btn-lg" to="/pricing">
          Start free trial <ArrowRight size={16} />
        </Link>
      </section>

      <footer className="l-footer">
        <div className="brand brand-on-ink">
          <Car size={18} /> FleetLine
        </div>
        <div className="l-footer-copy">
          © 2026 FleetLine. Dispatch software for taxi &amp; car-hire fleets.
        </div>
      </footer>
    </div>
  );
}
