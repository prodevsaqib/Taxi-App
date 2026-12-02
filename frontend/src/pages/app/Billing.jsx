import { Check, CreditCard, ExternalLink, Smartphone, Wallet } from "lucide-react";
import { useEffect, useState } from "react";
import { useOutletContext, useSearchParams } from "react-router-dom";
import { Button, Card, ErrorNotice, Modal, Notice, PageHeader, Pill, Spinner, useToast } from "../../components/kit";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../lib/api";
import { date, money } from "../../lib/format";

const METHOD_ICONS = { stripe: CreditCard, paypal: Wallet, jazzcash: Smartphone, easypaisa: Smartphone };

/** Posts the shopper to a hosted checkout page (JazzCash / Easypaisa). */
function postForm({ action, method = "POST", fields }) {
  const form = document.createElement("form");
  form.method = method;
  form.action = action;
  for (const [k, v] of Object.entries(fields)) {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = k;
    input.value = v ?? "";
    form.appendChild(input);
  }
  document.body.appendChild(form);
  form.submit();
}

const CHECKOUT_NOTICES = {
  success: ["green", "Thanks, your payment went through. It can take a moment for your plan to show here."],
  processing: ["blue", "Your payment is being confirmed by the provider. Your plan switches on as soon as it clears."],
  failed: ["red", "The payment did not go through and you have not been charged. Try again or pick another method."],
  cancelled: ["amber", "Checkout was cancelled. Your plan has not changed."],
};

export default function Billing() {
  const { market } = useOutletContext();
  const { setCompanyRecord } = useAuth();
  const toast = useToast();
  const [params] = useSearchParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  const [method, setMethod] = useState(null);
  const [demo, setDemo] = useState(null);

  const load = () =>
    api
      .billing()
      .then((d) => {
        setData(d);
        setMethod((m) => m || d.paymentMethods?.[0]?.id || null);
      })
      .catch((e) => setError(e.message));
  useEffect(() => {
    load();
  }, []);

  async function refreshCompany() {
    const me = await api.me();
    setCompanyRecord(me.company);
    load();
  }

  async function choose(plan) {
    setBusy(plan.id);
    setError(null);
    try {
      const res = await api.checkout(plan.id, method);
      if (res.url) {
        window.location.href = res.url;
        return;
      }
      if (res.form) {
        postForm(res.form);
        return;
      }
      if (res.demo) {
        setDemo({ ...res, plan });
        return;
      }
      toast(`You're on ${plan.name}`);
      await refreshCompany();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  }

  async function finishDemo(outcome) {
    setBusy("demo");
    try {
      const res = await api.demoPay(demo.paymentId, outcome);
      setDemo(null);
      if (res.payment.status === "paid") toast(`Paid. You're on ${demo.plan.name}`);
      else setError("The demo payment was declined. Nothing was charged.");
      await refreshCompany();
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
  const methods = data.paymentMethods || [];
  const chosen = methods.find((m) => m.id === method);
  const notice = CHECKOUT_NOTICES[params.get("checkout")];
  const inCurrency = (amount, currency) => money(amount, { ...market, currency });

  return (
    <div className="k-page">
      <PageHeader title="Plan & billing" subtitle={`Monthly plans in ${market.currency}, set by your country. Cancel any time.`} />
      {notice && <Notice tone={notice[0]}>{notice[1]}</Notice>}
      <ErrorNotice error={error} />

      <Card>
        <div className="k-between" style={{ flexWrap: "wrap", gap: 12 }}>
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
          {sub.provider === "stripe" && sub.customerId && (
            <Button variant="secondary" icon={ExternalLink} onClick={portal}>
              Invoices & payment method
            </Button>
          )}
        </div>
      </Card>

      <Card title="Pay with" subtitle={methods.length ? "Payment methods available in your country" : undefined}>
        {methods.length === 0 ? (
          <Notice tone="amber">No payment method is switched on for your country yet. Contact FleetLine support to subscribe.</Notice>
        ) : (
          <div className="k-method-grid" role="radiogroup" aria-label="Payment method">
            {methods.map((m) => {
              const Icon = METHOD_ICONS[m.id] || CreditCard;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={method === m.id}
                  className={`k-method${method === m.id ? " k-method-on" : ""}`}
                  onClick={() => setMethod(m.id)}
                >
                  <Icon size={20} />
                  <span>
                    <strong>{m.name}</strong>
                    <small>{m.description}</small>
                  </span>
                  {m.mode !== "live" && <span className="k-method-mode">{m.mode === "test" ? "Test" : "Demo"}</span>}
                </button>
              );
            })}
          </div>
        )}
        {chosen?.mode === "demo" && (
          <p className="k-muted k-small" style={{ marginTop: 10 }}>
            {chosen.name} is not connected on this server yet, so payments open a demo page instead of the real checkout. No money is taken.
          </p>
        )}
        {chosen?.id === "stripe" && chosen.mode === "test" && (
          <p className="k-muted k-small" style={{ marginTop: 10 }}>Stripe test mode: pay with card 4242 4242 4242 4242, any future date and any CVC.</p>
        )}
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
                    disabled={!data.canManage || !method || (current && sub.status === "active")}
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
      <p className="k-muted k-small">Prices exclude {market.tax?.name || "tax"}, which is added at checkout. Only the account owner can change the plan.</p>

      {data.payments?.length > 0 && (
        <Card title="Payment history" padded={false}>
          <div className="k-table-wrap">
            <table className="k-table k-table-cards">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Plan</th>
                  <th>Method</th>
                  <th style={{ textAlign: "right" }}>Total</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {data.payments.map((p) => (
                  <tr key={p.id}>
                    <td data-label="Date">{date(p.createdAt, market)}</td>
                    <td data-label="Plan" style={{ textTransform: "capitalize" }}>
                      {p.plan}
                    </td>
                    <td data-label="Method">{methods.find((m) => m.id === p.method)?.name || p.method}</td>
                    <td data-label="Total" style={{ textAlign: "right" }}>
                      {inCurrency(p.total, p.currency)}
                    </td>
                    <td data-label="Status">
                      <Pill tone={p.status === "paid" ? "green" : p.status === "failed" ? "red" : "amber"}>{p.status}</Pill>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal
        open={Boolean(demo)}
        onClose={() => setDemo(null)}
        title={`Demo ${methods.find((m) => m.id === demo?.method)?.name || ""} checkout`}
        footer={
          <>
            <Button variant="secondary" loading={busy === "demo"} onClick={() => finishDemo("failed")}>
              Decline
            </Button>
            <Button loading={busy === "demo"} onClick={() => finishDemo("paid")}>
              Pay {demo ? inCurrency(demo.total, demo.currency) : ""}
            </Button>
          </>
        }
      >
        {demo && (
          <div className="k-stack">
            <Notice tone="blue">This stands in for the real payment page until the gateway's keys are added. No money is taken.</Notice>
            <dl className="k-dl">
              <dt>Plan</dt>
              <dd>FleetLine {demo.plan.name} (monthly)</dd>
              <dt>Price</dt>
              <dd>{inCurrency(demo.total - (demo.tax?.amount || 0), demo.currency)}</dd>
              {demo.tax?.rate > 0 && (
                <>
                  <dt>
                    {demo.tax.name} ({demo.tax.rate}%)
                  </dt>
                  <dd>{inCurrency(demo.tax.amount, demo.currency)}</dd>
                </>
              )}
              <dt>Total</dt>
              <dd>
                <strong>{inCurrency(demo.total, demo.currency)}</strong>
              </dd>
            </dl>
          </div>
        )}
      </Modal>
    </div>
  );
}
