import { Car, CheckCircle2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Button, Field, Input, Notice, Select } from "../../components/kit";
import { PhoneInput } from "../../components/PhoneInput";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../lib/api";
import { currencyOf, detectGeo } from "../../lib/geo";
import { validatePhone } from "../../lib/phone";

function AuthShell({ children, side }) {
  return (
    <div className="k-public k-auth">
      <div className="k-auth-side">
        <Link to="/" className="k-brand" style={{ padding: 0 }}>
          <span className="k-brand-mark">
            <Car size={17} />
          </span>
          FleetLine
        </Link>
        {side}
        <p className="k-small" style={{ color: "#7b8aa5" }}>
          Booking and dispatch for UK taxi and private hire operators.
        </p>
      </div>
      <div className="k-auth-main">{children}</div>
    </div>
  );
}

const POINTS = [
  "Live dispatch console with map and driver board",
  "PHV licence and document expiry tracking",
  "Your tariff, booking page and passenger texts",
  "Account customers and VAT invoices",
];

function SidePoints({ title }) {
  return (
    <div>
      <h2 style={{ color: "#fff", fontSize: 30, lineHeight: 1.15 }}>{title}</h2>
      <ul style={{ listStyle: "none", padding: 0, marginTop: 22, display: "flex", flexDirection: "column", gap: 12 }}>
        {POINTS.map((p) => (
          <li key={p} className="k-row">
            <CheckCircle2 size={18} color="#4ade80" /> {p}
          </li>
        ))}
      </ul>
    </div>
  );
}

const DEMOS = [
  { label: "UK demo (London operator)", email: "ops@thamescars.co.uk", password: "fleetline" },
  { label: "UK demo as dispatcher", email: "dispatch@thamescars.co.uk", password: "fleetline" },
];

export function Login() {
  const { login, company } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (company) navigate(location.state?.from || "/app", { replace: true });
  }, [company, navigate, location.state]);

  async function submit(e, creds) {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(creds?.email || email, creds?.password || password);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell side={<SidePoints title="Welcome back to dispatch." />}>
      <form className="k-auth-card" onSubmit={submit}>
        <div>
          <h1>Sign in</h1>
          <p className="k-muted">Operator and dispatch staff</p>
        </div>
        {error && <Notice tone="red">{error}</Notice>}
        <Field label="Email">
          <Input type="email" autoComplete="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} required />
        </Field>
        <Field label="Password">
          <Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </Field>
        <Button type="submit" size="lg" loading={busy}>
          Sign in
        </Button>
        <Link to={`/forgot-password${email ? `?email=${encodeURIComponent(email)}` : ""}`} className="k-small" style={{ alignSelf: "flex-start" }}>
          Forgot your password?
        </Link>
        {params.get("demo") && (
          <div className="k-stack" style={{ gap: 8 }}>
            <div className="k-section-title">Live demo</div>
            {DEMOS.map((d) => (
              <Button key={d.email} type="button" variant="secondary" onClick={() => submit(null, d)}>
                {d.label}
              </Button>
            ))}
          </div>
        )}
        <p className="k-muted k-small">
          New to FleetLine? <Link to="/signup">Start a free trial</Link> · Driver? <Link to="/driver/login">Driver app</Link>
        </p>
      </form>
    </AuthShell>
  );
}

export function Signup() {
  const { signup, company } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [form, setForm] = useState({
    company: "",
    name: "",
    email: "",
    phone: "",
    password: "",
    country: params.get("country") || "",
    plan: params.get("plan") || "growth",
    agree: false,
  });
  const [plans, setPlans] = useState([]);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (company && !busy) navigate("/app", { replace: true });
  }, [company, navigate, busy]);
  useEffect(() => {
    if (form.country) return;
    detectGeo()
      .then((g) => setForm((f) => (f.country ? f : { ...f, country: g.country })))
      .catch(() => setForm((f) => (f.country ? f : { ...f, country: "GB" })));
  }, [form.country]);
  useEffect(() => {
    if (!form.country) return;
    api.plans(form.country).then((d) => setPlans(d.plans.filter((p) => !p.contactSales))).catch(() => {});
  }, [form.country]);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const ok = form.country && form.company && form.name && form.email && form.password.length >= 8 && form.agree && validatePhone(form.phone, { required: false, country: form.country }).ok;

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await signup({ company: form.company, name: form.name, email: form.email, phone: form.phone, password: form.password, country: form.country, plan: form.plan });
      navigate("/verify-email", { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell side={<SidePoints title="Run your whole operation from one screen." />}>
      <form className="k-auth-card" onSubmit={submit} style={{ maxWidth: 500 }}>
        <div>
          <h1>Start your free trial</h1>
          <p className="k-muted">14 days free. No card needed.</p>
        </div>
        {error && <Notice tone="red">{error}</Notice>}
        <div className="k-form-grid">
          <Field label="Company name" required className="k-span-2">
            <Input value={form.company} onChange={(e) => set({ company: e.target.value })} placeholder="e.g. Brighton Private Hire Ltd" />
          </Field>
          <Field label="Your name" required>
            <Input autoComplete="name" value={form.name} onChange={(e) => set({ name: e.target.value })} />
          </Field>
          <Field label="Country" hint={form.country ? `Your prices and dashboard will be in ${currencyOf(form.country)}. This cannot be changed later.` : undefined}>
            <Select
              value={form.country}
              onChange={(e) => set({ country: e.target.value })}
              options={[
                { value: "GB", label: "United Kingdom" },
                { value: "US", label: "United States" },
                { value: "PK", label: "Pakistan" },
              ]}
            />
          </Field>
          <Field label="Work email" required>
            <Input type="email" autoComplete="email" value={form.email} onChange={(e) => set({ email: e.target.value })} />
          </Field>
          <Field label="Phone">
            <PhoneInput id="signup-phone" required={false} country={form.country} value={form.phone} onChange={(v) => set({ phone: v })} />
          </Field>
          <Field label="Password" required hint="At least 8 characters" className="k-span-2">
            <Input type="password" autoComplete="new-password" value={form.password} onChange={(e) => set({ password: e.target.value })} />
          </Field>
          <Field label="Plan after your trial" className="k-span-2">
            <Select value={form.plan} onChange={(e) => set({ plan: e.target.value })} options={plans.map((p) => ({ value: p.id, label: `${p.name} · ${p.formatted}/month` }))} />
          </Field>
        </div>
        <label className="k-check k-small">
          <input type="checkbox" checked={form.agree} onChange={(e) => set({ agree: e.target.checked })} />
          <span>
            I agree to the <Link to="/legal/terms" target="_blank">terms</Link>, <Link to="/legal/dpa" target="_blank">data processing terms</Link> and <Link to="/legal/privacy" target="_blank">privacy notice</Link>.
          </span>
        </label>
        <Button type="submit" size="lg" loading={busy} disabled={!ok}>
          Create my account
        </Button>
        <p className="k-muted k-small">
          Already have an account? <Link to="/login">Sign in</Link>
        </p>
      </form>
    </AuthShell>
  );
}

/** Six-digit code sent to a new owner's email. The dashboard stays locked until it is entered. */
export function VerifyEmail() {
  const { user, company, verifyEmail, logout } = useAuth();
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [error, setError] = useState(null);
  const [info, setInfo] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!company) navigate("/login", { replace: true });
    else if (user?.emailVerified !== false) navigate("/app", { replace: true });
  }, [company, user, navigate]);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await verifyEmail(code);
      navigate("/app/settings?tab=licensing&welcome=1", { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    setError(null);
    setInfo(null);
    try {
      const r = await api.resendVerification();
      setInfo(r.alreadyVerified ? "Your email is already verified." : `We sent a new code to ${user?.email}.`);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <AuthShell side={<SidePoints title="One quick check before you start." />}>
      <form className="k-auth-card" onSubmit={submit}>
        <div>
          <h1>Check your email</h1>
          <p className="k-muted">
            We sent a 6-digit code to <strong>{user?.email}</strong>. Enter it to open your dashboard.
          </p>
        </div>
        {error && <Notice tone="red">{error}</Notice>}
        {info && <Notice tone="green">{info}</Notice>}
        <Field label="Verification code">
          <Input
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            autoFocus
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            placeholder="123456"
            style={{ letterSpacing: "0.3em", fontSize: 20 }}
          />
        </Field>
        <Button type="submit" size="lg" loading={busy} disabled={code.length !== 6}>
          Verify email
        </Button>
        <div className="k-between k-small">
          <button type="button" className="k-link" onClick={resend}>
            Send a new code
          </button>
          <button
            type="button"
            className="k-link"
            onClick={() => {
              logout();
              navigate("/login");
            }}
          >
            Use another account
          </button>
        </div>
        <p className="k-muted k-small">Can't find it? Check your spam folder. The code expires after 30 minutes.</p>
      </form>
    </AuthShell>
  );
}

/** Request a reset code by email, then set a new password with it. */
export function ForgotPassword() {
  const { resetPassword } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [email, setEmail] = useState(params.get("email") || "");
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function request(e) {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.forgotPassword(email);
      setSent(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function reset(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await resetPassword({ email, code, newPassword: password });
      navigate("/app", { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell side={<SidePoints title="Back into dispatch in a minute." />}>
      {!sent ? (
        <form className="k-auth-card" onSubmit={request}>
          <div>
            <h1>Reset your password</h1>
            <p className="k-muted">Enter your work email and we'll send you a code.</p>
          </div>
          {error && <Notice tone="red">{error}</Notice>}
          <Field label="Work email">
            <Input type="email" autoComplete="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} required />
          </Field>
          <Button type="submit" size="lg" loading={busy}>
            Send code
          </Button>
          <Link to="/login" className="k-small">
            Back to sign in
          </Link>
        </form>
      ) : (
        <form className="k-auth-card" onSubmit={reset}>
          <div>
            <h1>Enter your code</h1>
            <p className="k-muted">
              If <strong>{email}</strong> has a FleetLine account, a 6-digit code is on its way.
            </p>
          </div>
          {error && <Notice tone="red">{error}</Notice>}
          <Field label="Code">
            <Input inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
          </Field>
          <Field label="New password" hint="At least 8 characters">
            <Input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <Button type="submit" size="lg" loading={busy} disabled={code.length !== 6 || password.length < 8}>
            Set new password
          </Button>
          <button type="button" className="k-link k-small" style={{ alignSelf: "flex-start" }} onClick={() => request()}>
            Send another code
          </button>
        </form>
      )}
    </AuthShell>
  );
}
