import { useState } from "react";
import { ArrowRight, Building2, Car, Check, Lock, Mail } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { CurrencyPicker } from "../components/CurrencyPicker";
import { PhoneInput } from "../components/PhoneInput";
import { RouteLine } from "../components/RouteLine";
import { ErrorNote, Loading } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { useCurrency } from "../context/CurrencyContext";
import { api } from "../lib/api";
import { validatePhone } from "../lib/phone";
import { useAsync } from "../lib/useAsync";
import { C } from "../theme";

export default function PricingSignup() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { signup } = useAuth();
  const { currency } = useCurrency();

  const presetPlan = params.get("plan");
  const [plan, setPlan] = useState(presetPlan || "growth");
  const [step, setStep] = useState(presetPlan ? 2 : 1);
  const [form, setForm] = useState({ company: "", email: "", phone: "", password: "" });
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  const { data: plans, loading, error, reload } = useAsync(() => api.plans(currency), [currency]);
  const selected = plans?.find((p) => p.id === plan);

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setSubmitError(null);
    try {
      await signup({ ...form, plan, displayCurrency: currency });
      navigate("/app/overview");
    } catch (err) {
      setSubmitError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-shell">
      <div className="auth-side">
        <div className="brand brand-on-ink">
          <Car size={20} /> FleetLine
        </div>
        <RouteLine w={480} h={360} />
        <p className="auth-side-copy">
          Set up your dispatch dashboard in under five minutes — in your own currency.
        </p>
      </div>

      <div className="auth-main">
        <Link className="back-link" to="/">
          ← Back to home
        </Link>

        {step === 1 && (
          <>
            <h2>Choose your plan</h2>
            <p className="auth-sub">You can change plans anytime from your dashboard.</p>

            <div style={{ marginBottom: 16 }}>
              <CurrencyPicker />
              <div className="rate-note">Prices are converted from the system base currency.</div>
            </div>

            <ErrorNote error={error} onRetry={reload} />
            {loading && <Loading label="Loading plans…" />}

            {plans && (
              <>
                <div className="plan-pick-grid">
                  {plans.map((p) => (
                    <button
                      type="button"
                      key={p.id}
                      className={"plan-pick" + (plan === p.id ? " plan-pick-active" : "")}
                      onClick={() => setPlan(p.id)}
                    >
                      <div className="plan-pick-top">
                        <span>{p.name}</span>
                        {plan === p.id && <Check size={16} color={C.amber} />}
                      </div>
                      <div className="plan-pick-price">
                        {p.price.formatted}
                        <span>/mo</span>
                      </div>
                      <div className="plan-pick-tag">{p.tagline}</div>
                    </button>
                  ))}
                </div>
                <button
                  className="btn btn-primary btn-lg"
                  style={{ width: "100%", marginTop: 24 }}
                  onClick={() => setStep(2)}
                >
                  Continue with {selected?.name ?? "plan"} <ArrowRight size={16} />
                </button>
              </>
            )}
          </>
        )}

        {step === 2 && (
          <>
            <h2>Create your company account</h2>
            <p className="auth-sub">
              Plan selected: <strong>{selected?.name ?? plan}</strong>
              {selected && <> · {selected.price.formatted}/mo</>} ·{" "}
              <button className="link-btn" onClick={() => setStep(1)}>
                change
              </button>
            </p>

            <ErrorNote error={submitError} />

            <form className="form" onSubmit={handleSubmit}>
              <label className="label">Company name</label>
              <div className="input-wrap">
                <Building2 size={16} />
                <input
                  className="input"
                  required
                  placeholder="Metro Cabs Pvt Ltd"
                  value={form.company}
                  onChange={(e) => setForm({ ...form, company: e.target.value })}
                />
              </div>

              <label className="label">Work email</label>
              <div className="input-wrap">
                <Mail size={16} />
                <input
                  className="input"
                  type="email"
                  required
                  placeholder="ops@metrocabs.pk"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>

              <label className="label" htmlFor="signup-phone">
                Phone
              </label>
              <PhoneInput
                id="signup-phone"
                required={false}
                value={form.phone}
                onChange={(v) => setForm({ ...form, phone: v })}
              />

              <label className="label">Password</label>
              <div className="input-wrap">
                <Lock size={16} />
                <input
                  className="input"
                  type="password"
                  required
                  minLength={6}
                  placeholder="Create a password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                />
              </div>

              <label className="label">Reporting currency</label>
              <CurrencyPicker />
              <div className="rate-note">
                You can change this later — historic bookings are re-converted automatically.
              </div>

              <button
                className="btn btn-primary btn-lg"
                style={{ width: "100%", marginTop: 18 }}
                type="submit"
                disabled={submitting || !validatePhone(form.phone, { required: false }).ok}
              >
                {submitting ? "Creating account…" : "Create account & go to dashboard"}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
