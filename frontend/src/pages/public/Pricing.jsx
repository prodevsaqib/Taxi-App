import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Spinner } from "../../components/kit";
import { SiteFooter, SiteNav } from "../../components/Site";
import { api } from "../../lib/api";

const FAQ = [
  ["Do I need a card to start?", "No. The 14-day trial is free and needs no card. Choose a plan before it ends to keep dispatching; your data stays put."],
  ["Is VAT included?", "UK prices exclude VAT, which is added at 20% on your FleetLine invoice."],
  ["Can I change plan later?", "Yes, upgrade or downgrade any time from Plan & billing. Changes apply straight away."],
  ["Does it work for TfL and council licensed operators?", "Yes. Booking records, driver and vehicle licence tracking and audit logs are built for PHV operator licence conditions."],
  ["Can I bring my existing data?", "Yes. Our team can import drivers, vehicles and account customers from a spreadsheet as part of onboarding."],
  ["What happens to my data if I leave?", "You can export everything as a file at any time. We delete it after you close your account."],
];

export default function Pricing() {
  const [country, setCountry] = useState("GB");
  const [data, setData] = useState(null);
  useEffect(() => {
    setData(null);
    api.plans(country).then(setData).catch(() => setData({ plans: [] }));
  }, [country]);

  return (
    <div className="k-public">
      <SiteNav />
      <section className="k-section k-section-alt">
        <div className="k-container">
          <div style={{ textAlign: "center" }}>
            <h1 style={{ fontSize: "clamp(28px,5vw,42px)" }}>Plans that grow with your fleet</h1>
            <p className="k-lead" style={{ margin: "10px auto 0" }}>
              Every plan has the dispatch console, driver app, fare engine and licence tracking. {data?.trialDays || 14}-day free trial, no card needed.
            </p>
            <div className="k-seg" style={{ marginTop: 18 }} role="group" aria-label="Country">
              {[
                ["GB", "United Kingdom"],
                ["US", "United States"],
                ["PK", "Pakistan"],
              ].map(([c, l]) => (
                <button key={c} aria-pressed={country === c} onClick={() => setCountry(c)}>
                  {l}
                </button>
              ))}
            </div>
          </div>
          {!data ? (
            <Spinner />
          ) : (
            <div className="k-plan-grid" style={{ marginTop: 30 }}>
              {data.plans.map((p) => (
                <div key={p.id} className={`k-plan${p.featured ? " k-plan-featured" : ""}`}>
                  {p.featured && <span className="k-plan-tag">Most popular</span>}
                  <div>
                    <h3 style={{ fontSize: 19 }}>{p.name}</h3>
                    <p className="k-muted k-small">{p.tagline}</p>
                  </div>
                  <div className="k-plan-price">
                    {p.formatted}
                    {p.amount != null && <small> / month {p.taxNote}</small>}
                  </div>
                  <ul>
                    {p.features.map((f) => (
                      <li key={f}>
                        <Check size={15} />
                        {f}
                      </li>
                    ))}
                  </ul>
                  <div style={{ marginTop: "auto" }}>
                    {p.contactSales ? (
                      <a className="k-btn k-btn-secondary k-btn-block" href="mailto:sales@fleetline.app?subject=FleetLine%20Enterprise">
                        Talk to sales
                      </a>
                    ) : (
                      <Link className={`k-btn k-btn-block ${p.featured ? "k-btn-primary" : "k-btn-secondary"}`} to={`/signup?plan=${p.id}&country=${country}`}>
                        Start free trial
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
      <section className="k-section">
        <div className="k-container" style={{ maxWidth: 820 }}>
          <h2>Questions</h2>
          <div className="k-stack" style={{ marginTop: 18 }}>
            {FAQ.map(([q, a]) => (
              <details key={q} className="k-card" style={{ padding: "14px 16px" }}>
                <summary style={{ fontWeight: 600, cursor: "pointer" }}>{q}</summary>
                <p className="k-muted" style={{ marginTop: 8 }}>
                  {a}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
