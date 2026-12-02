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
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { HeroStage, PhoneTrio, ScreenCarousel, TiltShot } from "../../components/Showcase";
import { SiteFooter, SiteNav } from "../../components/Site";
import { api } from "../../lib/api";
import { detectGeo } from "../../lib/geo";
import "../../showcase.css";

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

function Ticks({ items }) {
  return (
    <ul className="l-list">
      {items.map((t) => (
        <li key={t}>
          <CheckCircle2 size={18} /> {t}
        </li>
      ))}
    </ul>
  );
}

export default function Landing() {
  // Prices follow the visitor's country, like the pricing page.
  const [plans, setPlans] = useState(null);
  useEffect(() => {
    detectGeo()
      .then((g) => api.plans(g.country))
      .then((d) => setPlans(d.plans.filter((p) => p.amount != null)))
      .catch(() => {});
  }, []);

  return (
    <div className="k-public">
      <SiteNav />
      <section className="l-hero">
        <div className="k-container">
          <div className="l-hero-copy">
            <span className="k-pill k-tone-amber" style={{ background: "rgba(245,158,11,.15)", color: "#fcd34d" }}>
              Taxi & private hire dispatch software
            </span>
            <h1>
              Dispatch every job. <em>Stay licensed.</em> Grow your fleet.
            </h1>
            <p className="k-lead">
              One system for bookings, live dispatch, driver licensing, invoicing and a driver app. Set up in an afternoon and run it from the office or your phone.
            </p>
            <div className="k-row-wrap l-center" style={{ marginTop: 26 }}>
              <Link to="/signup" className="k-btn k-btn-accent k-btn-lg">
                Start your 14-day free trial <ArrowRight size={17} />
              </Link>
              <a href="#screens" className="k-btn k-btn-lg l-btn-glass">
                See it in action
              </a>
            </div>
            <div className="k-hero-badges">
              {["No card needed", plans?.[0] ? `From ${plans[0].formatted} a month` : "Simple monthly plans", "TfL & council ready", "UK GDPR tools"].map((t) => (
                <span key={t}>
                  <CheckCircle2 size={13} color="#4ade80" /> {t}
                </span>
              ))}
            </div>
          </div>
        </div>
        <HeroStage />
      </section>

      <section className="k-section l-section k-section-alt l-clip" id="screens" style={{ scrollMarginTop: 56 }}>
        <div className="k-container">
          <div style={{ textAlign: "center" }}>
            <h2>See FleetLine at work</h2>
            <p className="k-lead" style={{ margin: "8px auto 0" }}>
              Screens from the product itself, not mock-ups.
            </p>
          </div>
          <ScreenCarousel />
          <p className="l-note">Screens from FleetLine with sample data. Map © OpenStreetMap contributors.</p>
        </div>
      </section>

      <section className="k-section l-section l-clip">
        <div className="k-container l-split">
          <div>
            <h2>Licensing officers ask. You have the answer.</h2>
            <p className="k-lead">
              Every booking records who took it, when, the pick-up and destination, the driver's badge, the vehicle and plate, and the fare quoted.
            </p>
            <Ticks
              items={[
                "30-day warnings before a badge, DBS, MOT, plate or insurance expires",
                "Drivers with lapsed documents cannot be allocated",
                "Badge and plate must match your licensing authority",
                "Full audit log of who changed what",
              ]}
            />
          </div>
          <TiltShot name="licensing" alt="Licensing screen listing expiring and blocked drivers" />
        </div>
      </section>

      <section className="k-section l-section l-dark l-clip">
        <div className="k-container l-split l-split-flip">
          <div>
            <h2>Passenger, dispatcher and driver, all on a phone</h2>
            <p className="k-lead">Nothing to install. Every screen fits the phone in your hand.</p>
            <Ticks
              items={[
                "A booking page in your own colours and logo",
                "The full dispatch console on the move",
                "Drivers see, navigate to, call and complete jobs",
              ]}
            />
          </div>
          <PhoneTrio />
        </div>
      </section>

      <section className="k-section l-section" id="features">
        <div className="k-container">
          <h2>Everything an operator runs on, in one place</h2>
          <p className="k-lead">Dispatch, licensing, fares, accounts and reports, with simple monthly pricing and no lock-in.</p>
          <div className="k-features">
            {FEATURES.map((f) => (
              <div className="k-feature l-feature" key={f.title}>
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

      <section className="k-section l-section k-section-alt l-clip">
        <div className="k-container l-split l-split-flip">
          <div>
            <h2>Know what you took, and who earned it</h2>
            <p className="k-lead">Takings by cash, card and account, driver earnings, and one-click monthly invoices for business customers.</p>
            <Ticks items={["Filter by date, driver and status", "Export every booking to a spreadsheet", "Tax invoices for account customers"]} />
          </div>
          <TiltShot flip name="reports" alt="Reports screen with takings and driver earnings" />
        </div>
      </section>

      <section className="k-section l-section">
        <div className="k-container">
          <div className="l-cta">
            <h2>Simple pricing. Start free.</h2>
            <p className="k-lead" style={{ margin: "10px auto 0" }}>
              {plans?.length ? `${plans.map((p) => `${p.name} ${p.formatted}`).join(", ")} a month. ` : ""}
              Every plan includes the dispatch console, driver app and licence tracking.
            </p>
            <div className="k-row-wrap l-center" style={{ marginTop: 24 }}>
              <Link to="/signup" className="k-btn k-btn-accent k-btn-lg">
                Start free trial
              </Link>
              <Link to="/pricing" className="k-btn k-btn-lg l-btn-glass">
                Compare plans
              </Link>
            </div>
          </div>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
