import { useRef, useState } from "react";
import { Car } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { PhoneInput } from "../components/PhoneInput";
import { RouteLine } from "../components/RouteLine";
import { ErrorNote } from "../components/ui";
import { useDriverAuth } from "../context/DriverAuthContext";
import { validatePhone } from "../lib/phone";

const PIN_LENGTH = 4;

export default function DriverLogin() {
  const navigate = useNavigate();
  const { login } = useDriverAuth();

  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState(["", "", "", ""]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const pinRefs = useRef([]);

  function setPinDigit(index, raw) {
    const digit = raw.replace(/\D/g, "").slice(-1);
    const next = [...pin];
    next[index] = digit;
    setPin(next);
    if (digit && index < PIN_LENGTH - 1) pinRefs.current[index + 1]?.focus();
  }

  function onPinKeyDown(index, e) {
    // Backspace on an empty box steps back to the previous one.
    if (e.key === "Backspace" && !pin[index] && index > 0) {
      pinRefs.current[index - 1]?.focus();
    }
  }

  function onPinPaste(e) {
    const digits = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, PIN_LENGTH);
    if (!digits) return;
    e.preventDefault();
    const next = [...pin];
    for (let i = 0; i < PIN_LENGTH; i += 1) next[i] = digits[i] ?? "";
    setPin(next);
    pinRefs.current[Math.min(digits.length, PIN_LENGTH - 1)]?.focus();
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await login(phone, pin.join(""));
      navigate("/driver");
    } catch (err) {
      setError(err.message);
      setPin(["", "", "", ""]);
      pinRefs.current[0]?.focus();
    } finally {
      setSubmitting(false);
    }
  }

  const ready = validatePhone(phone).ok && pin.every(Boolean);

  return (
    <div className="auth-shell">
      <div className="auth-side">
        <div className="brand brand-on-ink">
          <Car size={20} /> FleetLine
        </div>
        <RouteLine w={480} h={360} />
        <p className="auth-side-copy">
          Sign in to see the rides assigned to you and go online for your shift.
        </p>
      </div>

      <div className="auth-main">
        <Link className="back-link" to="/">
          ← Back to home
        </Link>
        <h2>Driver sign in</h2>
        <p className="auth-sub">Use the phone number registered with your fleet.</p>

        <ErrorNote error={error} />

        <form className="form" onSubmit={handleSubmit}>
          <label className="label" htmlFor="driver-phone">
            Phone number
          </label>
          <PhoneInput
            id="driver-phone"
            autoFocus
            placeholder="0300 1234501"
            value={phone}
            onChange={setPhone}
          />

          <label className="label">4-digit PIN</label>
          <div className="pin-row" onPaste={onPinPaste}>
            {pin.map((digit, i) => (
              <input
                // eslint-disable-next-line react/no-array-index-key -- fixed-length PIN boxes
                key={i}
                ref={(el) => {
                  pinRefs.current[i] = el;
                }}
                className="pin-box"
                type="password"
                inputMode="numeric"
                autoComplete="off"
                maxLength={1}
                aria-label={`PIN digit ${i + 1}`}
                value={digit}
                onChange={(e) => setPinDigit(i, e.target.value)}
                onKeyDown={(e) => onPinKeyDown(i, e)}
                onFocus={(e) => e.target.select()}
              />
            ))}
          </div>

          <button
            className="btn btn-primary btn-lg"
            style={{ width: "100%", marginTop: 22 }}
            type="submit"
            disabled={submitting || !ready}
          >
            {submitting ? "Signing in…" : "Sign in"}
          </button>
        </form>

        <p className="muted small" style={{ marginTop: 20 }}>
          Demo driver: <strong>0300 1234501</strong> / PIN <strong>4501</strong> — every seeded
          driver&apos;s PIN is the last 4 digits of their phone number.
        </p>
        <p className="auth-sub" style={{ marginTop: 14 }}>
          Dispatcher instead? <Link className="link-btn" to="/login">Company login</Link>
        </p>
      </div>
    </div>
  );
}
