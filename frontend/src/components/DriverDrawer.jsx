import { KeyRound, ShieldAlert, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { date } from "../lib/format";
import { Button, Drawer, Field, Input, Notice, Pill, Select, Tabs, Toggle, useToast } from "./kit";
import { PhoneInput } from "./PhoneInput";

const BLANK = { name: "", callsign: "", phone: "", email: "", type: "", pin: "", commissionRate: "", vehicleDetails: { make: "", model: "", colour: "", registration: "", year: "" }, compliance: {} };

/** Create or edit a driver: profile, vehicle, licensing documents, sign-in PIN. */
export function DriverDrawer({ driver, market, docTypes = [], authorities = [], onClose, onSaved }) {
  const toast = useToast();
  const creating = !driver;
  const [tab, setTab] = useState("profile");
  const [form, setForm] = useState(BLANK);
  const [pin, setPin] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    setTab("profile");
    setError(null);
    setPin("");
    setForm(
      driver
        ? {
            name: driver.name || "",
            callsign: driver.callsign || "",
            phone: driver.phone || "",
            email: driver.email || "",
            type: driver.type || "",
            commissionRate: driver.commissionRate ?? "",
            vehicleDetails: { make: "", model: "", colour: "", registration: driver.plate || "", year: "", ...(driver.vehicleDetails || {}) },
            compliance: driver.compliance || {},
            suspended: Boolean(driver.suspended),
          }
        : { ...BLANK, type: market.vehicleTypes?.[0]?.id || "Saloon", compliance: {} },
    );
  }, [driver, market.vehicleTypes]);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const setVehicle = (patch) => setForm((f) => ({ ...f, vehicleDetails: { ...f.vehicleDetails, ...patch } }));
  const setDoc = (key, patch) => setForm((f) => ({ ...f, compliance: { ...f.compliance, [key]: { ...(f.compliance[key] || {}), ...patch } } }));

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const body = {
        name: form.name,
        callsign: form.callsign,
        phone: form.phone,
        email: form.email,
        type: form.type,
        commissionRate: form.commissionRate === "" ? null : Number(form.commissionRate),
        vehicleDetails: form.vehicleDetails,
        compliance: form.compliance,
      };
      let saved;
      if (creating) {
        saved = await api.createDriver({ ...body, vehicle: form.vehicleDetails, pin: form.pin });
        toast(`${saved.name} added`);
      } else {
        saved = await api.updateDriver(driver.id, { ...body, suspended: form.suspended });
        toast("Driver saved");
      }
      onSaved?.(saved);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function resetPin() {
    try {
      await api.setDriverPin(driver.id, pin);
      setPin("");
      toast("PIN updated. Tell the driver their new PIN.");
    } catch (err) {
      setError(err.message);
    }
  }

  const status = driver?.complianceStatus;
  const docs = docTypes.length ? docTypes : [];

  return (
    <Drawer
      open
      wide
      onClose={onClose}
      title={creating ? "Add a driver" : `${driver.callsign ? `${driver.callsign} · ` : ""}${driver.name}`}
      subtitle={creating ? "Drivers sign in to the driver app with their mobile number and PIN." : `${driver.trips || 0} jobs · rating ${driver.rating ?? "—"}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
          <Button loading={saving} onClick={save} disabled={!form.name || !form.phone || (creating && !/^\d{4,6}$/.test(form.pin))}>
            {creating ? "Add driver" : "Save changes"}
          </Button>
        </>
      }
    >
      {status && (
        <Notice
          tone={status.status === "blocked" ? "red" : status.status === "expiring" ? "amber" : "green"}
          title={status.status === "blocked" ? "Cannot be dispatched" : status.status === "expiring" ? "Documents expiring soon" : "Licensed and cleared to work"}
        >
          {status.issues.length ? (
            <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
              {status.issues.map((i, n) => (
                <li key={n}>{i.message}</li>
              ))}
            </ul>
          ) : (
            "All required documents are on file and in date."
          )}
        </Notice>
      )}
      {error && <Notice tone="red">{error}</Notice>}

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "profile", label: "Profile" },
          { value: "vehicle", label: "Vehicle" },
          { value: "docs", label: market.country === "GB" ? "Licences & documents" : "Documents" },
          ...(creating ? [] : [{ value: "access", label: "Sign-in & status" }]),
        ]}
      />

      {tab === "profile" && (
        <div className="k-form-grid">
          <Field label="Full name" required>
            <Input value={form.name} onChange={(e) => set({ name: e.target.value })} />
          </Field>
          <Field label="Callsign" hint="Short number dispatch uses, e.g. 104">
            <Input value={form.callsign} onChange={(e) => set({ callsign: e.target.value })} maxLength={10} />
          </Field>
          <Field label="Mobile" required hint="Also their sign-in for the driver app">
            <PhoneInput id="driver-phone" country={market.country} value={form.phone} onChange={(v) => set({ phone: v })} />
          </Field>
          <Field label="Email">
            <Input type="email" value={form.email} onChange={(e) => set({ email: e.target.value })} />
          </Field>
          <Field label="Commission %" hint="Used on driver statements">
            <Input type="number" min={0} max={100} value={form.commissionRate} onChange={(e) => set({ commissionRate: e.target.value })} />
          </Field>
          {creating && (
            <Field label="App PIN" required hint="4 to 6 digits">
              <Input inputMode="numeric" maxLength={6} value={form.pin} onChange={(e) => set({ pin: e.target.value.replace(/\D/g, "") })} />
            </Field>
          )}
        </div>
      )}

      {tab === "vehicle" && (
        <div className="k-form-grid">
          <Field label="Vehicle class" hint="Jobs are matched on this">
            <Select value={form.type} onChange={(e) => set({ type: e.target.value })} options={(market.vehicleTypes || []).map((v) => ({ value: v.id, label: `${v.id} (${v.seats} seats)` }))} />
          </Field>
          <Field label="Registration">
            <Input value={form.vehicleDetails.registration} onChange={(e) => setVehicle({ registration: e.target.value.toUpperCase() })} placeholder="AB12 CDE" />
          </Field>
          <Field label="Make">
            <Input value={form.vehicleDetails.make} onChange={(e) => setVehicle({ make: e.target.value })} placeholder="Toyota" />
          </Field>
          <Field label="Model">
            <Input value={form.vehicleDetails.model} onChange={(e) => setVehicle({ model: e.target.value })} placeholder="Prius" />
          </Field>
          <Field label="Colour">
            <Input value={form.vehicleDetails.colour} onChange={(e) => setVehicle({ colour: e.target.value })} />
          </Field>
          <Field label="Year">
            <Input inputMode="numeric" maxLength={4} value={form.vehicleDetails.year} onChange={(e) => setVehicle({ year: e.target.value })} />
          </Field>
        </div>
      )}

      {tab === "docs" && (
        <div className="k-stack">
          <p className="k-muted k-small">
            {market.country === "GB"
              ? "Record each licence's number and expiry. FleetLine warns 30 days before expiry and stops dispatching a driver whose required documents are missing or expired, or whose badge or plate is from a different licensing authority."
              : "Record each document's number and expiry date."}
          </p>
          {docs.map((d) => {
            const v = form.compliance[d.key] || {};
            const s = status?.docs?.find((x) => x.key === d.key);
            return (
              <div key={d.key} className="k-stack" style={{ gap: 8 }}>
                <div className="k-between">
                  <strong>
                    {d.label}
                    {!d.required && <span className="k-muted k-small"> (optional)</span>}
                  </strong>
                  {s && <Pill tone={{ valid: "green", expiring: "amber", expired: "red", missing: d.required ? "red" : "gray" }[s.status]}>{s.status === "valid" ? `Valid to ${date(s.expiry, market)}` : s.status}</Pill>}
                </div>
                <div className="k-doc">
                  {d.fields.includes("number") && (
                    <Field label={d.key === "rightToWork" ? "Reference" : "Number"}>
                      <Input value={v.number || ""} onChange={(e) => setDoc(d.key, { number: e.target.value })} />
                    </Field>
                  )}
                  {d.fields.includes("authority") && (
                    <Field label="Licensing authority">
                      <Select value={v.authority || ""} onChange={(e) => setDoc(d.key, { authority: e.target.value })} options={[{ value: "", label: "Choose" }, ...authorities]} />
                    </Field>
                  )}
                  {d.fields.includes("provider") && (
                    <Field label="Insurer">
                      <Input value={v.provider || ""} onChange={(e) => setDoc(d.key, { provider: e.target.value })} />
                    </Field>
                  )}
                  {d.fields.includes("expiry") && (
                    <Field label="Expiry date">
                      <Input type="date" value={v.expiry || ""} onChange={(e) => setDoc(d.key, { expiry: e.target.value })} />
                    </Field>
                  )}
                  <Field label="Checked">
                    <Toggle checked={v.verified} onChange={(c) => setDoc(d.key, { verified: c })} label={v.verified ? "Seen and verified" : "Not verified"} />
                  </Field>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === "access" && !creating && (
        <div className="k-stack">
          <Field label="Reset app PIN" hint="4 to 6 digits. The driver signs in with their mobile number and this PIN.">
            <div className="k-row">
              <Input inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />
              <Button variant="secondary" icon={KeyRound} onClick={resetPin} disabled={!/^\d{4,6}$/.test(pin)}>
                Set PIN
              </Button>
            </div>
          </Field>
          <Field label="Suspension" hint="A suspended driver cannot go online or receive jobs.">
            <Toggle checked={form.suspended} onChange={(c) => set({ suspended: c })} label={form.suspended ? "Suspended" : "Active"} />
          </Field>
          <div className="k-row k-muted k-small">
            {status?.ok ? <ShieldCheck size={15} /> : <ShieldAlert size={15} />} Status now: {driver.status}
          </div>
        </div>
      )}
    </Drawer>
  );
}
