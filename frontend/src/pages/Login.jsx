import { useState } from "react";
import { Car, Lock, Mail } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { RouteLine } from "../components/RouteLine";
import { ErrorNote } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { useCurrency } from "../context/CurrencyContext";

export default function Login() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const { setCurrency } = useCurrency();

  const [email, setEmail] = useState("ops@metrocabs.pk");
  const [password, setPassword] = useState("fleetline");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const company = await login(email, password);
      // Fall back into whatever currency this operator last reported in.
      if (company?.displayCurrency) setCurrency(company.displayCurrency);
      navigate("/app/overview");
    } catch (err) {
      setError(err.message);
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
          Your fleet, live — bookings, drivers, and reports in one place.
        </p>
      </div>

      <div className="auth-main">
        <Link className="back-link" to="/">
          ← Back to home
        </Link>
        <h2>Log in to your dashboard</h2>
        <p className="auth-sub">Welcome back — dispatch is waiting.</p>

        <ErrorNote error={error} />

        <form className="form" onSubmit={handleSubmit}>
          <label className="label">Work email</label>
          <div className="input-wrap">
            <Mail size={16} />
            <input
              className="input"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <label className="label">Password</label>
          <div className="input-wrap">
            <Lock size={16} />
            <input
              className="input"
              type="password"
              required
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <button
            className="btn btn-primary btn-lg"
            style={{ width: "100%", marginTop: 12 }}
            type="submit"
            disabled={submitting}
          >
            {submitting ? "Logging in…" : "Log in"}
          </button>
        </form>

        <p className="auth-sub" style={{ marginTop: 18 }}>
          New company? <Link className="link-btn" to="/pricing">Start a free trial</Link>
        </p>
        <p className="muted small">
          Demo account: <strong>ops@metrocabs.pk</strong> / <strong>fleetline</strong>
        </p>
      </div>
    </div>
  );
}
