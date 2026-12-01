import {
  ArrowRight,
  BadgeCheck,
  BarChart3,
  Building2,
  CalendarClock,
  CheckCircle2,
  Globe2,
  Map,
  MessageSquareText,
  PlaneLanding,
  PoundSterling,
  Radio,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { Link } from "react-router-dom";
import { SiteFooter, SiteNav } from "../../components/Site";

const FEATURES = [
  { icon: Radio, title: "Live dispatch console", text: "Job queue, live map and driver board on one screen. Auto-allocate to the nearest licensed driver or pick one yourself." },
  { icon: ShieldCheck, title: "PHV licensing built in", text: "Track badges, DBS, MOT, plates and hire & reward insurance. Expired or cross-licensed drivers are never sent a job." },
  { icon: PoundSterling, title: "Your tariff, priced right", text: "Per-mile meter, minimum fares, night and bank holiday rates, airport charges, fixed prices and waiting time." },
  { icon: CalendarClock, title: "Pre-bookings that release themselves", text: "Take bookings days ahead. FleetLine releases them to dispatch before pick-up and allocates a driver automatically." },
  { icon: PlaneLanding, title: "Airport runs", text: "Flight numbers on bookings, live landing times, meet & greet and terminal fees." },
  { icon: Building2, title: "Account customers and VAT invoices", text: "Hotels and offices book on account. One click bills the month with a proper VAT invoice." },
  { icon: Globe2, title: "Your own booking page", text: "A booking page in your colours and logo. Passengers get a price, book and track their car live." },
  { icon: MessageSquareText, title: "Passenger texts", text: "Confirmation, driver on the way and driver arrived messages sent automatically." },
  { icon: Smartphone, title: "Driver app", text: "Drivers go online, receive jobs, mark arrived, POB and complete from their phone." },
  { icon: BarChart3, title: "Reports and records", text: "Takings by cash, card and account, driver earnings, and a 12-month booking record ready for a licensing audit." },
  { icon: BadgeCheck, title: "UK GDPR ready", text: "Audit log, subject access, erasure that respects licensing retention, and full data export." },
  { icon: Map, title: "Works on any device", text: "Dispatch from a desktop in the office or a phone in the car. No installs, no servers to run." },
];

function ConsoleMock() {
  const jobs = [
    ["ASAP", "King's Cross N1C", "Heathrow T5", "Needs driver", "#dc2626", "£72.00"],
    ["14:30", "Canary Wharf E14", "City Airport", "Pre-booked", "#7c3aed", "£22.00"],
    ["13:58", "Victoria SW1V", "Gatwick North", "En route", "#d97706", "£58.40"],
    ["13:41", "Paddington W2", "Camden NW1", "On board", "#0d9488", "£14.90"],
  ];
  return (
    <div className="k-hero-shot" aria-hidden="true">
      <div style={{ display: "flex", gap: 6, padding: "8px 10px", background: "#0b1323" }}>
        {["#ef4444", "#f59e0b", "#22c55e"].map((c) => (
          <span key={c} style={{ width: 10, height: 10, borderRadius: 10, background: c }} />
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1.1fr 1fr", minHeight: 300, background: "#f3f5f8" }}>
        <div style={{ padding: 10, display: "flex", flexDirection: "column", gap: 6 }}>
          {jobs.map(([t, a, b, s, c, f]) => (
            <div key={t + a} style={{ background: "#fff", borderRadius: 8, borderLeft: `3px solid ${c}`, padding: "7px 9px", fontSize: 11.5, color: "#0f172a" }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700 }}>
                <span>{t}</span>
                <span style={{ color: c, fontSize: 10.5 }}>{s}</span>
              </div>
              <div style={{ color: "#334155" }}>
                {a} → {b}
              </div>
              <div style={{ textAlign: "right", fontWeight: 700 }}>{f}</div>
            </div>
          ))}
        </div>
        <div
          style={{
            margin: 10,
            borderRadius: 10,
            position: "relative",
            background: "repeating-linear-gradient(45deg,#e2e8f0 0 2px,#eef2f7 2px 22px), #eef2f7",
          }}
        >
          {[
            ["101", "22%", "30%", "#16a34a"],
            ["104", "58%", "22%", "#16a34a"],
            ["102", "40%", "60%", "#d97706"],
            ["106", "70%", "70%", "#d97706"],
            ["107", "18%", "75%", "#16a34a"],
          ].map(([cs, x, y, c]) => (
            <span key={cs} style={{ position: "absolute", left: x, top: y, background: c, color: "#fff", font: "700 10px monospace", padding: "2px 5px", borderRadius: 5, border: "2px solid #fff" }}>
              {cs}
            </span>
          ))}
          <span style={{ position: "absolute", left: "48%", top: "42%", width: 12, height: 12, background: "#dc2626", borderRadius: "50% 50% 50% 0", transform: "rotate(-45deg)", border: "2px solid #fff" }} />
        </div>
      </div>
    </div>
  );
}

export default function Landing() {
  return (
    <div className="k-public">
      <SiteNav />
      <section className="k-hero">
        <div className="k-container k-hero-grid">
          <div>
            <span className="k-pill k-tone-amber" style={{ background: "rgba(245,158,11,.15)", color: "#fcd34d" }}>
              Built for UK private hire & taxi operators
            </span>
            <h1 style={{ marginTop: 16 }}>
              Dispatch every job. <em>Stay licensed.</em> Grow your fleet.
            </h1>
            <p className="k-lead">
              FleetLine is the booking and dispatch system for UK operators: a live dispatch console, PHV licence tracking, your own tariff and booking page, account invoicing and a driver app. Set up in an afternoon.
            </p>
            <div className="k-row-wrap" style={{ marginTop: 24 }}>
              <Link to="/signup" className="k-btn k-btn-accent k-btn-lg">
                Start your 14-day free trial <ArrowRight size={17} />
              </Link>
              <Link to="/login?demo=1" className="k-btn k-btn-lg" style={{ color: "#fff", border: "1px solid rgba(255,255,255,.25)" }}>
                Try the live demo
              </Link>
            </div>
            <div className="k-hero-badges">
              {["No card needed", "From £49 a month", "TfL & council ready", "UK GDPR"].map((t) => (
                <span key={t}>
                  <CheckCircle2 size={13} color="#4ade80" /> {t}
                </span>
              ))}
            </div>
          </div>
          <ConsoleMock />
        </div>
      </section>

      <section className="k-section" id="features">
        <div className="k-container">
          <h2>Everything an operator runs on, in one place</h2>
          <p className="k-lead">The features UK operators expect from the big dispatch systems, with simple monthly pricing and no lock-in.</p>
          <div className="k-features">
            {FEATURES.map((f) => (
              <div className="k-feature" key={f.title}>
                <div className="k-feature-icon">
                  <f.icon size={19} />
                </div>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="k-section k-section-alt">
        <div className="k-container k-hero-grid">
          <div>
            <h2>Licensing officers ask. You have the answer.</h2>
            <p className="k-lead">
              Every booking records who took it, when, the pick-up and destination, the driver's badge, the vehicle registration and plate, and the fare quoted, and keeps it for as long as your licence requires. Export it in seconds.
            </p>
            <ul style={{ marginTop: 18, paddingLeft: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 10 }}>
              {[
                "30-day warnings before any badge, DBS, MOT, plate or insurance expires",
                "Drivers with lapsed documents cannot go online or be allocated",
                "Badge and plate must match your licensing authority",
                "Full audit log of who changed what",
              ].map((t) => (
                <li key={t} className="k-row" style={{ alignItems: "flex-start" }}>
                  <CheckCircle2 size={17} color="#16a34a" style={{ flexShrink: 0, marginTop: 2 }} /> {t}
                </li>
              ))}
            </ul>
          </div>
          <div className="k-card" style={{ padding: 18 }}>
            {[
              ["James Carter", "PHV badge valid to Jan 2028", "Licensed", "green"],
              ["Priya Sharma", "MOT expires in 18 days", "Expiring", "amber"],
              ["Aisha Begum", "Insurance expires in 11 days", "Expiring", "amber"],
              ["Daniel Okafor", "PHV badge expired 24 Nov", "Blocked", "red"],
            ].map(([n, t, s, tone]) => (
              <div key={n} className="k-between" style={{ padding: "10px 0", borderBottom: "1px solid #e2e8f0" }}>
                <div>
                  <strong>{n}</strong>
                  <div className="k-muted k-small">{t}</div>
                </div>
                <span className={`k-pill k-tone-${tone}`}>
                  <span className="k-dot" />
                  {s}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="k-section">
        <div className="k-container" style={{ textAlign: "center" }}>
          <h2>Simple pricing. Start free.</h2>
          <p className="k-lead" style={{ margin: "8px auto 0" }}>
            Starter £49, Growth £149, Pro £349 a month. Every plan includes the dispatch console, driver app and licence tracking.
          </p>
          <div className="k-row-wrap" style={{ justifyContent: "center", marginTop: 22 }}>
            <Link to="/pricing" className="k-btn k-btn-secondary k-btn-lg">
              Compare plans
            </Link>
            <Link to="/signup" className="k-btn k-btn-primary k-btn-lg">
              Start free trial
            </Link>
          </div>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
