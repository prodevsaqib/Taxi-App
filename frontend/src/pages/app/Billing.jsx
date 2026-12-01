import { Check, CreditCard, ExternalLink } from "lucide-react";
import { useEffect, useState } from "react";
import { useOutletContext, useSearchParams } from "react-router-dom";
import { Button, Card, ErrorNotice, Notice, PageHeader, Pill, Spinner, useToast } from "../../components/kit";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../lib/api";
import { date } from "../../lib/format";

export default function Billing() {
  const { market } = useOutletContext();
  const { setCompanyRecord } = useAuth();
  const toast = useToast();
  const [params] = useSearchParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);

  const load = () =>
    api
      .billing()
      .then(setData)
      .catch((e) => setError(e.message));
  useEffect(() => {
    load();
  }, []);

  async function choose(plan) {
    setBusy(plan.id);
    setError(null);
    try {
      const res = await api.checkout(plan.id);
      if (res.url) {
        window.location.href = res.url;
        return;
      }
      toast(`You're on ${plan.name}`);
      const me = await api.me();
      setCompanyRecord(me.company);
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  }

  async function portal() {
    try {
      const { url } = await api.billingPortal();
      window.location.href = url;
    } catch (err) {
      setError(err.message);
    }
  }

  if (!data) return error ? <div className="k-page"><ErrorNotice error={error} /></div> : <Spinner />;
  const sub = data.subscription;
  const trialDays = sub.trialEndsAt ? Math.ceil((new Date(sub.trialEndsAt) - Date.now()) / 86_400_000) : null;

  return (
    <div className="k-page">
      <PageHeader title="Plan & billing" subtitle={`Monthly plans in ${market.currency}. Cancel any time.`} />
      {params.get("checkout") === "success" && <Notice tone="green">Thanks, your payment went through. It can take a moment for your plan to show here.</Notice>}
      {data.mode === "demo" && (
        <Notice tone="blue" title="Demo billing">
          Card payments are not connected on this server yet, so choosing a plan activates it straight away without taking payment.
        </Notice>
      )}
      {data.mode === "test" && <Notice tone="amber">Stripe test mode: use card 4242 4242 4242 4242 with any future date and CVC.</Notice>}
      <ErrorNotice error={error} />

      <Card>
        <div className="k-between" style={{ flexWrap: "wrap" }}>
          <div>
            <div className="k-muted k-small">Current plan</div>
            <div className="k-row" style={{ marginTop: 4 }}>
              <h2 style={{ fontSize: 22 }}>{data.plan.name}</h2>
              <Pill status={sub.status} />
            </div>
            <p className="k-muted" style={{ marginTop: 4 }}>
              {sub.status === "trialing" && trialDays != null
                ? `Free trial ends ${date(sub.trialEndsAt, market)} (${Math.max(0, trialDays)} days).`
                : sub.currentPeriodEnd
                  ? `${sub.cancelAtPeriodEnd ? "Ends" : "Renews"} ${date(sub.currentPeriodEnd, market)}.`
                  : sub.provider === "comp"
                    ? "Complimentary account."
                    : ""}
              {data.plan.limits?.drivers ? ` Up to ${data.plan.limits.drivers} drivers and ${data.plan.limits.users} staff logins.` : ""}
            </p>
          </div>
          {sub.provider === "stripe" && (
            <Button variant="secondary" icon={ExternalLink} onClick={portal}>
              Invoices & payment method
            </Button>
          )}
        </div>
      </Card>

      <div className="k-plan-grid">
        {data.plans.map((p) => {
          const current = p.id === sub.plan && ["active", "trialing"].includes(sub.status);
          return (
            <div key={p.id} className={`k-plan${p.featured ? " k-plan-featured" : ""}`}>
              {p.featured && <span className="k-plan-tag">Most popular</span>}
              <div>
                <h3 style={{ fontSize: 18 }}>{p.name}</h3>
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
                  <Button
                    className="k-btn-block"
                    variant={current && sub.status === "active" ? "secondary" : p.featured ? "primary" : "secondary"}
                    icon={CreditCard}
                    loading={busy === p.id}
                    disabled={!data.canManage || (current && sub.status === "active")}
                    onClick={() => choose(p)}
                  >
                    {current && sub.status === "active" ? "Current plan" : current ? "Subscribe now" : `Choose ${p.name}`}
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <p className="k-muted k-small">Prices exclude {market.tax?.name || "tax"}. Only the account owner can change the plan.</p>
    </div>
  );
}
