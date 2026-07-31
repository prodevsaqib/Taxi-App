import { useState } from "react";
import {
  ArrowRight,
  Car,
  Check,
  CheckCircle2,
  FileText,
  KeyRound,
  Mail,
  Users,
} from "lucide-react";
import { useOutletContext } from "react-router-dom";
import { PhoneInput } from "../components/PhoneInput";
import { ErrorNote } from "../components/ui";
import { api } from "../lib/api";
import { validatePhone } from "../lib/phone";
import { C, VEHICLE_TYPES } from "../theme";

const STEPS = ["Personal details", "Vehicle info", "Documents"];
const EMPTY_FORM = {
  name: "",
  phone: "",
  email: "",
  cnic: "",
  vehicle: "",
  plate: "",
  type: "Sedan",
  pin: "",
};
const EMPTY_DOCS = { license: false, registration: false, cnicCopy: false };

const DOC_LABELS = [
  ["license", "Driving license"],
  ["registration", "Vehicle registration"],
  ["cnicCopy", "CNIC copy"],
];

export default function Onboarding() {
  const { companyId } = useOutletContext();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState(EMPTY_FORM);
  const [docs, setDocs] = useState(EMPTY_DOCS);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(null);

  async function finish() {
    setSaving(true);
    setError(null);
    try {
      const driver = await api.createDriver({ companyId, ...form, documents: docs });
      setDone(driver);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  function restart() {
    setDone(null);
    setStep(1);
    setForm(EMPTY_FORM);
    setDocs(EMPTY_DOCS);
  }

  if (done) {
    return (
      <div className="panel" style={{ maxWidth: 520, margin: "0 auto" }}>
        <div className="success-block">
          <div className="success-icon">
            <CheckCircle2 size={28} color={C.green} />
          </div>
          <h3>{done.name} added to your fleet</h3>
          <p className="muted">
            Saved as <span className="mono">{done.id}</span>. They&apos;ll show as offline until
            they go online for their first shift — documents are pending review.
          </p>
          <button className="btn btn-primary" onClick={restart}>
            Onboard another driver
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="panel" style={{ maxWidth: 640, margin: "0 auto" }}>
      <div className="progress-steps">
        {STEPS.map((s, i) => (
          <div
            key={s}
            className={
              "progress-step" +
              (step === i + 1 ? " progress-step-active" : "") +
              (step > i + 1 ? " progress-step-done" : "")
            }
          >
            <div className="progress-dot">{step > i + 1 ? <Check size={12} /> : i + 1}</div>
            <span>{s}</span>
          </div>
        ))}
      </div>

      <ErrorNote error={error} />

      {step === 1 && (
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            setStep(2);
          }}
        >
          <label className="label">Full name</label>
          <div className="input-wrap">
            <Users size={16} />
            <input
              className="input"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Ahmed Raza"
            />
          </div>
          <div className="form-grid-2">
            <div>
              <label className="label" htmlFor="driver-onboard-phone">
                Phone
              </label>
              <PhoneInput
                id="driver-onboard-phone"
                value={form.phone}
                onChange={(v) => setForm({ ...form, phone: v })}
              />
            </div>
            <div>
              <label className="label">Email</label>
              <div className="input-wrap">
                <Mail size={16} />
                <input
                  className="input"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="driver@email.com"
                />
              </div>
            </div>
          </div>
          <div className="form-grid-2">
            <div>
              <label className="label">CNIC number</label>
              <div className="input-wrap">
                <FileText size={16} />
                <input
                  className="input"
                  value={form.cnic}
                  onChange={(e) => setForm({ ...form, cnic: e.target.value })}
                  placeholder="35202-1234567-1"
                />
              </div>
            </div>
            <div>
              <label className="label">Driver app PIN</label>
              <div className="input-wrap">
                <KeyRound size={16} />
                <input
                  className="input mono"
                  inputMode="numeric"
                  required
                  maxLength={4}
                  pattern="\d{4}"
                  value={form.pin}
                  onChange={(e) =>
                    setForm({ ...form, pin: e.target.value.replace(/\D/g, "").slice(0, 4) })
                  }
                  placeholder="4 digits"
                />
              </div>
            </div>
          </div>
          <div className="rate-note">
            The driver signs in at <strong>/driver/login</strong> with their phone number and this
            PIN. You can reset it later from the Drivers page.
          </div>
          <button
            className="btn btn-primary btn-lg"
            style={{ marginTop: 16 }}
            type="submit"
            disabled={!validatePhone(form.phone).ok || form.pin.length !== 4}
          >
            Continue <ArrowRight size={16} />
          </button>
        </form>
      )}

      {step === 2 && (
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            setStep(3);
          }}
        >
          <label className="label">Vehicle make &amp; model</label>
          <div className="input-wrap">
            <Car size={16} />
            <input
              className="input"
              required
              value={form.vehicle}
              onChange={(e) => setForm({ ...form, vehicle: e.target.value })}
              placeholder="Toyota Corolla"
            />
          </div>
          <label className="label">Plate number</label>
          <div className="input-wrap">
            <FileText size={16} />
            <input
              className="input"
              required
              value={form.plate}
              onChange={(e) => setForm({ ...form, plate: e.target.value })}
              placeholder="LEA-2234"
            />
          </div>
          <label className="label">Vehicle type</label>
          <div className="chip-row">
            {VEHICLE_TYPES.map((t) => (
              <button
                type="button"
                key={t}
                className={"chip" + (form.type === t ? " chip-active" : "")}
                onClick={() => setForm({ ...form, type: t })}
              >
                {t}
              </button>
            ))}
          </div>
          <div className="hero-actions" style={{ marginTop: 18 }}>
            <button
              className="btn btn-outline-dark"
              style={{ borderColor: "var(--paper-border)", color: "var(--text-light)" }}
              type="button"
              onClick={() => setStep(1)}
            >
              Back
            </button>
            <button className="btn btn-primary" type="submit">
              Continue <ArrowRight size={16} />
            </button>
          </div>
        </form>
      )}

      {step === 3 && (
        <div className="form">
          <label className="label">Upload documents</label>
          {DOC_LABELS.map(([key, label]) => (
            <button
              type="button"
              key={key}
              className={"doc-row" + (docs[key] ? " doc-row-done" : "")}
              onClick={() => setDocs({ ...docs, [key]: !docs[key] })}
            >
              <span className="doc-check">{docs[key] ? <Check size={13} /> : null}</span>
              {label}
              <span className="muted small" style={{ marginLeft: "auto" }}>
                {docs[key] ? "Uploaded" : "Tap to simulate upload"}
              </span>
            </button>
          ))}
          <div className="hero-actions" style={{ marginTop: 18 }}>
            <button
              className="btn btn-outline-dark"
              style={{ borderColor: "var(--paper-border)", color: "var(--text-light)" }}
              type="button"
              onClick={() => setStep(2)}
            >
              Back
            </button>
            <button
              className="btn btn-primary"
              type="button"
              disabled={saving || !(docs.license && docs.registration && docs.cnicCopy)}
              onClick={finish}
            >
              {saving ? "Saving…" : "Complete onboarding"} <Check size={16} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
