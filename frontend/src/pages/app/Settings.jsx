import { Copy, ExternalLink, Plus, Trash2, UserPlus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useOutletContext, useSearchParams } from "react-router-dom";
import { Button, Card, Drawer, ErrorNotice, Field, Input, Notice, PageHeader, Pill, Select, Spinner, Tabs, Toggle, useToast } from "../../components/kit";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../lib/api";
import { money, relative } from "../../lib/format";

const TABS = [
  { value: "company", label: "Company" },
  { value: "tariff", label: "Fares & tariff" },
  { value: "vehicles", label: "Vehicle classes" },
  { value: "licensing", label: "Licensing & tax" },
  { value: "branding", label: "Branding & online booking" },
  { value: "staff", label: "Staff" },
  { value: "me", label: "My sign-in" },
];

function List({ items, onChange, columns, blank, addLabel }) {
  const update = (i, patch) => onChange(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <div className="k-stack" style={{ gap: 8 }}>
      {items.map((item, i) => (
        <div key={i} className="k-row-wrap k-list-row" style={{ alignItems: "flex-end", paddingBottom: 8, borderBottom: "1px dashed var(--k-border)" }}>
          {columns.map((c) => (
            <Field key={c.key} label={c.label} className="k-grow" hint={c.hint}>
              {c.render ? (
                c.render(item, (patch) => update(i, patch))
              ) : (
                <Input type={c.type || "text"} step={c.step} value={item[c.key] ?? ""} onChange={(e) => update(i, { [c.key]: c.type === "number" ? e.target.value : e.target.value })} style={{ minWidth: c.width || 90 }} />
              )}
            </Field>
          ))}
          <button type="button" className="k-icon-btn" aria-label="Remove" onClick={() => onChange(items.filter((_, j) => j !== i))}>
            <Trash2 size={16} />
          </button>
        </div>
      ))}
      <button type="button" className="k-link k-small" style={{ alignSelf: "flex-start" }} onClick={() => onChange([...items, { ...blank, id: `x${Date.now().toString(36)}` }])}>
        <Plus size={13} style={{ verticalAlign: -2 }} /> {addLabel}
      </button>
    </div>
  );
}

function StaffTab({ role }) {
  const toast = useToast();
  const { user } = useAuth();
  const [users, setUsers] = useState(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", role: "dispatcher", password: "" });
  const [error, setError] = useState(null);
  const canEdit = ["owner", "admin"].includes(role);

  const load = () => api.users().then(setUsers).catch((e) => setError(e.message));
  useEffect(() => {
    load();
  }, []);

  async function add() {
    setError(null);
    try {
      await api.createUser(form);
      toast(`${form.name} can now sign in`);
      setAdding(false);
      setForm({ name: "", email: "", role: "dispatcher", password: "" });
      load();
    } catch (err) {
      setError(err.message);
    }
  }
  async function patch(u, body, msg) {
    try {
      await api.updateUser(u.id, body);
      toast(msg);
      load();
    } catch (err) {
      toast(err.message, "red");
    }
  }

  return (
    <Card
      title="Staff logins"
      subtitle="Owners manage billing; admins manage settings and staff; dispatchers take bookings and run the fleet."
      actions={canEdit && <Button size="sm" icon={UserPlus} onClick={() => setAdding(true)}>Add staff</Button>}
      padded={false}
    >
      <ErrorNotice error={error} />
      {!users ? (
        <Spinner />
      ) : (
        <div className="k-table-wrap">
          <table className="k-table k-table-cards">
            <thead>
              <tr>
                <th>Name</th>
                <th>Role</th>
                <th>Last sign-in</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td data-label="Name">
                    <strong>{u.name}</strong>
                    <div className="k-muted k-small">{u.email}</div>
                  </td>
                  <td data-label="Role">
                    {canEdit && u.id !== user?.id ? (
                      <Select
                        value={u.role}
                        onChange={(e) => patch(u, { role: e.target.value }, "Role changed")}
                        options={[
                          { value: "owner", label: "Owner", disabled: role !== "owner" },
                          { value: "admin", label: "Admin" },
                          { value: "dispatcher", label: "Dispatcher" },
                        ]}
                        style={{ width: "auto" }}
                      />
                    ) : (
                      <span style={{ textTransform: "capitalize" }}>{u.role}</span>
                    )}
                  </td>
                  <td data-label="Last sign-in">{u.lastLoginAt ? relative(u.lastLoginAt) : "Never"}</td>
                  <td data-label="Status">
                    <Pill tone={u.disabled ? "gray" : "green"}>{u.disabled ? "Disabled" : "Active"}</Pill>
                  </td>
                  <td data-label="">
                    {canEdit && u.id !== user?.id && (
                      <Button size="sm" variant="ghost" onClick={() => patch(u, { disabled: !u.disabled }, u.disabled ? "Re-enabled" : "Disabled")}>
                        {u.disabled ? "Enable" : "Disable"}
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {adding && (
        <Drawer
          open
          onClose={() => setAdding(false)}
          title="Add a staff member"
          footer={
            <>
              <Button variant="ghost" onClick={() => setAdding(false)}>
                Cancel
              </Button>
              <Button onClick={add} disabled={!form.name || !form.email || form.password.length < 8}>
                Add staff
              </Button>
            </>
          }
        >
          {error && <Notice tone="red">{error}</Notice>}
          <Field label="Name" required>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="Email" required>
            <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </Field>
          <Field label="Role">
            <Select
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
              options={[
                { value: "dispatcher", label: "Dispatcher" },
                { value: "admin", label: "Admin" },
                ...(role === "owner" ? [{ value: "owner", label: "Owner" }] : []),
              ]}
            />
          </Field>
          <Field label="Temporary password" required hint="At least 8 characters. Ask them to change it after signing in.">
            <Input value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </Field>
        </Drawer>
      )}
    </Card>
  );
}

function MyAccountTab() {
  const toast = useToast();
  const [form, setForm] = useState({ currentPassword: "", newPassword: "" });
  const [error, setError] = useState(null);
  return (
    <Card title="Change password">
      <div className="k-form-grid" style={{ maxWidth: 560 }}>
        {error && <Notice tone="red">{error}</Notice>}
        <Field label="Current password">
          <Input type="password" autoComplete="current-password" value={form.currentPassword} onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} />
        </Field>
        <Field label="New password" hint="At least 8 characters">
          <Input type="password" autoComplete="new-password" value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} />
        </Field>
        <div>
          <Button
            disabled={form.newPassword.length < 8 || !form.currentPassword}
            onClick={async () => {
              setError(null);
              try {
                await api.changePassword(form);
                setForm({ currentPassword: "", newPassword: "" });
                toast("Password changed");
              } catch (err) {
                setError(err.message);
              }
            }}
          >
            Change password
          </Button>
        </div>
      </div>
    </Card>
  );
}

export default function Settings() {
  const { market, role } = useOutletContext();
  const { setCompanyRecord } = useAuth();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") || "company";
  const [data, setData] = useState(null);
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [test, setTest] = useState({ miles: 10, vehicleType: "", time: "12:00" });
  const [testQuote, setTestQuote] = useState(null);
  const canEdit = ["owner", "admin"].includes(role);

  useEffect(() => {
    api
      .settings()
      .then((s) => {
        setData(s);
        const c = s.company;
        setDraft({
          profile: { name: c.name || "", phone: c.phone || "", email: c.email || "", website: c.website || "", address: c.address || "", postcode: c.postcode || "", companyNumber: c.companyNumber || "", timezone: c.timezone || market.timezone, distanceUnit: c.distanceUnit || market.distanceUnit, bankHolidayRegion: c.bankHolidayRegion || "england-and-wales" },
          tariff: s.tariff,
          vehicleTypes: s.vehicleTypes,
          licensing: { authority: "", operatorLicenceNumber: "", operatorLicenceExpiry: "", recordRetentionMonths: 12, ...(c.licensing || {}) },
          tax: { name: market.tax?.name || "VAT", rate: market.tax?.rate ?? 20, registered: false, number: "", chargeOnFares: false, ...(c.tax || {}) },
          branding: { displayName: c.name, logoUrl: "", primaryColor: "#0f766e", accentColor: "#f59e0b", bookingSlug: c.id, bookingIntro: "", supportPhone: c.phone || "", ...(c.branding || {}) },
        });
      })
      .catch((e) => setError(e.message));
  }, [market.timezone, market.distanceUnit, market.tax?.name, market.tax?.rate]);

  const setSection = (section, patch) => setDraft((d) => ({ ...d, [section]: Array.isArray(patch) ? patch : { ...d[section], ...patch } }));
  const setTariff = (patch) => setDraft((d) => ({ ...d, tariff: { ...d.tariff, ...patch } }));

  async function save(sections) {
    setSaving(true);
    setError(null);
    try {
      const body = Object.fromEntries(sections.map((s) => [s, draft[s]]));
      const res = await api.saveSettings(body);
      setCompanyRecord(res.company);
      setData((d) => ({ ...d, ...res }));
      toast("Settings saved");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function runTest() {
    try {
      const [h, m] = test.time.split(":").map(Number);
      const when = new Date();
      when.setHours(h, m, 0, 0);
      const q = await api.testTariff({
        tariff: draft.tariff,
        journey: { distanceKm: (Number(test.miles) || 0) * (draft.profile.distanceUnit === "mi" ? 1.609344 : 1), vehicleType: test.vehicleType || draft.vehicleTypes[0]?.id, pickupAt: when.toISOString() },
      });
      setTestQuote(q);
    } catch (err) {
      setError(err.message);
    }
  }

  const bookingUrl = useMemo(() => (draft ? `${window.location.origin}/book/${draft.branding.bookingSlug}` : ""), [draft]);

  if (!draft) return error ? <div className="k-page"><ErrorNotice error={error} /></div> : <Spinner />;
  const unit = draft.profile.distanceUnit;
  const saveBar = (sections) =>
    canEdit && (
      <div className="k-row" style={{ justifyContent: "flex-end" }}>
        <Button loading={saving} onClick={() => save(sections)}>
          Save changes
        </Button>
      </div>
    );

  return (
    <div className="k-page">
      <PageHeader title="Settings" subtitle={canEdit ? "Everything about how your operation runs in FleetLine." : "Only owners and admins can change settings."} />
      <Tabs tabs={TABS} value={tab} onChange={(t) => setParams({ tab: t })} />
      {error && <Notice tone="red">{error}</Notice>}

      {tab === "company" && (
        <Card title="Company profile">
          <div className="k-stack">
            <div className="k-form-grid">
              <Field label="Trading name">
                <Input value={draft.profile.name} onChange={(e) => setSection("profile", { name: e.target.value })} />
              </Field>
              <Field label="Companies House number" hint="Optional">
                <Input value={draft.profile.companyNumber} onChange={(e) => setSection("profile", { companyNumber: e.target.value })} />
              </Field>
              <Field label="Booking line phone">
                <Input value={draft.profile.phone} onChange={(e) => setSection("profile", { phone: e.target.value })} />
              </Field>
              <Field label="Email">
                <Input type="email" value={draft.profile.email} onChange={(e) => setSection("profile", { email: e.target.value })} />
              </Field>
              <Field label="Address" className="k-span-2">
                <Input value={draft.profile.address} onChange={(e) => setSection("profile", { address: e.target.value })} />
              </Field>
              <Field label="Postcode">
                <Input value={draft.profile.postcode} onChange={(e) => setSection("profile", { postcode: e.target.value.toUpperCase() })} />
              </Field>
              <Field label="Website">
                <Input value={draft.profile.website} onChange={(e) => setSection("profile", { website: e.target.value })} placeholder="https://" />
              </Field>
              <Field label="Time zone">
                <Select value={draft.profile.timezone} onChange={(e) => setSection("profile", { timezone: e.target.value })} options={(data.markets.find((m) => m.code === market.country)?.timezones || [draft.profile.timezone])} />
              </Field>
              <Field label="Distance unit">
                <Select value={draft.profile.distanceUnit} onChange={(e) => setSection("profile", { distanceUnit: e.target.value })} options={[{ value: "mi", label: "Miles" }, { value: "km", label: "Kilometres" }]} />
              </Field>
              {market.country === "GB" && (
                <Field label="Bank holidays" hint="Used for bank holiday surcharges">
                  <Select
                    value={draft.profile.bankHolidayRegion}
                    onChange={(e) => setSection("profile", { bankHolidayRegion: e.target.value })}
                    options={[
                      { value: "england-and-wales", label: "England & Wales" },
                      { value: "scotland", label: "Scotland" },
                      { value: "northern-ireland", label: "Northern Ireland" },
                    ]}
                  />
                </Field>
              )}
            </div>
            {saveBar(["profile"])}
          </div>
        </Card>
      )}

      {tab === "tariff" && (
        <div className="k-grid-2" style={{ alignItems: "start" }}>
          <div className="k-stack">
            <Card title="Meter" subtitle={`All prices in ${market.currency}, distances in ${unit === "mi" ? "miles" : "km"}`}>
              <div className="k-form-grid">
                <Field label="Base fare (flag fall)">
                  <Input type="number" step="0.1" value={draft.tariff.baseFare} onChange={(e) => setTariff({ baseFare: e.target.value })} />
                </Field>
                <Field label={`Per ${unit === "mi" ? "mile" : "km"}`}>
                  <Input type="number" step="0.05" value={draft.tariff.perUnit} onChange={(e) => setTariff({ perUnit: e.target.value })} />
                </Field>
                <Field label="Minimum fare">
                  <Input type="number" step="0.5" value={draft.tariff.minimumFare} onChange={(e) => setTariff({ minimumFare: e.target.value })} />
                </Field>
                <Field label="Cancellation fee">
                  <Input type="number" step="0.5" value={draft.tariff.cancellationFee} onChange={(e) => setTariff({ cancellationFee: e.target.value })} />
                </Field>
                <Field label="Waiting, per minute">
                  <Input type="number" step="0.05" value={draft.tariff.perWaitingMinute} onChange={(e) => setTariff({ perWaitingMinute: e.target.value })} />
                </Field>
                <Field label="Free waiting (minutes)">
                  <Input type="number" value={draft.tariff.freeWaitingMinutes} onChange={(e) => setTariff({ freeWaitingMinutes: e.target.value })} />
                </Field>
              </div>
            </Card>
            <Card title="Surcharges" subtitle="The largest one that applies is used">
              <List
                items={draft.tariff.surcharges || []}
                onChange={(surcharges) => setTariff({ surcharges })}
                blank={{ name: "Night rate", kind: "time", start: "23:00", end: "06:00", multiplier: 1.5 }}
                addLabel="Add surcharge"
                columns={[
                  { key: "name", label: "Name", width: 120 },
                  {
                    key: "kind",
                    label: "When",
                    render: (s, up) => (
                      <Select
                        value={s.kind}
                        onChange={(e) => up({ kind: e.target.value })}
                        options={[
                          { value: "time", label: "Time of day" },
                          { value: "bankHoliday", label: "Bank holidays" },
                          { value: "dates", label: "Dates" },
                        ]}
                      />
                    ),
                  },
                  {
                    key: "window",
                    label: "Hours / dates",
                    render: (s, up) =>
                      s.kind === "time" ? (
                        <div className="k-row">
                          <Input type="time" value={s.start || ""} onChange={(e) => up({ start: e.target.value })} />
                          <Input type="time" value={s.end || ""} onChange={(e) => up({ end: e.target.value })} />
                        </div>
                      ) : s.kind === "dates" ? (
                        <Input value={(s.dates || []).join(", ")} placeholder="12-25, 12-26" onChange={(e) => up({ dates: e.target.value.split(/[,\s]+/).filter(Boolean) })} />
                      ) : (
                        <span className="k-muted k-small">Automatic (GOV.UK list)</span>
                      ),
                  },
                  { key: "multiplier", label: "× fare", type: "number", step: "0.05", width: 70 },
                ]}
              />
            </Card>
            <Card title="Fixed prices" subtitle="Replace the meter between two places. Match on a postcode district (e.g. N1C) or a word in the address.">
              <List
                items={draft.tariff.fixedPrices || []}
                onChange={(fixedPrices) => setTariff({ fixedPrices })}
                blank={{ name: "", from: "", to: "Heathrow", price: 60, bothWays: true }}
                addLabel="Add fixed price"
                columns={[
                  { key: "from", label: "From", width: 100 },
                  { key: "to", label: "To", width: 100 },
                  { key: "price", label: "Price", type: "number", step: "0.5", width: 80 },
                  { key: "bothWays", label: "Return too", render: (f, up) => <Toggle checked={f.bothWays !== false} onChange={(c) => up({ bothWays: c })} /> },
                ]}
              />
            </Card>
            <Card title="Airport fees and extras">
              <div className="k-stack">
                <div className="k-section-title">Airport drop-off / pick-up charges</div>
                <List
                  items={draft.tariff.airportFees || []}
                  onChange={(airportFees) => setTariff({ airportFees })}
                  blank={{ name: "", match: "", amount: 5 }}
                  addLabel="Add airport"
                  columns={[
                    { key: "name", label: "Name", width: 140 },
                    { key: "match", label: "Address contains", width: 110 },
                    { key: "amount", label: "Fee", type: "number", step: "0.5", width: 70 },
                  ]}
                />
                <div className="k-section-title">Extras passengers can add</div>
                <List
                  items={draft.tariff.extras || []}
                  onChange={(extras) => setTariff({ extras })}
                  blank={{ name: "", amount: 5 }}
                  addLabel="Add extra"
                  columns={[
                    { key: "name", label: "Name", width: 140 },
                    { key: "amount", label: "Price", type: "number", step: "0.5", width: 70 },
                  ]}
                />
              </div>
            </Card>
            {saveBar(["tariff"])}
          </div>
          <Card title="Try your tariff" subtitle="Prices a journey with the changes above, before you save">
            <div className="k-stack">
              <div className="k-form-grid">
                <Field label={unit === "mi" ? "Miles" : "Kilometres"}>
                  <Input type="number" value={test.miles} onChange={(e) => setTest({ ...test, miles: e.target.value })} />
                </Field>
                <Field label="Pick-up time today">
                  <Input type="time" value={test.time} onChange={(e) => setTest({ ...test, time: e.target.value })} />
                </Field>
                <Field label="Vehicle" className="k-span-2">
                  <Select value={test.vehicleType} onChange={(e) => setTest({ ...test, vehicleType: e.target.value })} options={draft.vehicleTypes.map((v) => v.id)} />
                </Field>
              </div>
              <Button variant="secondary" onClick={runTest}>
                Price it
              </Button>
              {testQuote && (
                <div className="k-fare-lines">
                  {testQuote.lines.map((l, i) => (
                    <div key={i}>
                      <span className="k-muted">{l.label}</span>
                      <span>{money(l.amount, market)}</span>
                    </div>
                  ))}
                  <div className="k-fare-total">
                    <span>Fare</span>
                    <span>{money(testQuote.total, market)}</span>
                  </div>
                </div>
              )}
            </div>
          </Card>
        </div>
      )}

      {tab === "vehicles" && (
        <Card title="Vehicle classes" subtitle="Passengers choose a class; jobs go to drivers in that class. The multiplier scales the metered fare.">
          <div className="k-stack">
            <List
              items={draft.vehicleTypes}
              onChange={(v) => setSection("vehicleTypes", v)}
              blank={{ id: "", seats: 4, multiplier: 1, accessible: false }}
              addLabel="Add vehicle class"
              columns={[
                { key: "id", label: "Name", width: 120 },
                { key: "seats", label: "Seats", type: "number", width: 60 },
                { key: "multiplier", label: "× fare", type: "number", step: "0.05", width: 70 },
                { key: "accessible", label: "Wheelchair", render: (v, up) => <Toggle checked={v.accessible} onChange={(c) => up({ accessible: c })} /> },
              ]}
            />
            {saveBar(["vehicleTypes"])}
          </div>
        </Card>
      )}

      {tab === "licensing" && (
        <div className="k-grid-2" style={{ alignItems: "start" }}>
          {market.country === "GB" && (
            <Card title="PHV operator licence" subtitle="Shown on booking records, invoices and your booking page">
              <div className="k-form-grid">
                <Field label="Licensing authority" className="k-span-2">
                  <Select value={draft.licensing.authority} onChange={(e) => setSection("licensing", { authority: e.target.value })} options={[{ value: "", label: "Choose your council or TfL" }, ...data.licensingAuthorities]} />
                </Field>
                <Field label="Operator licence number">
                  <Input value={draft.licensing.operatorLicenceNumber} onChange={(e) => setSection("licensing", { operatorLicenceNumber: e.target.value })} />
                </Field>
                <Field label="Licence expiry">
                  <Input type="date" value={draft.licensing.operatorLicenceExpiry} onChange={(e) => setSection("licensing", { operatorLicenceExpiry: e.target.value })} />
                </Field>
                <Field label="Keep booking records for (months)" hint="TfL and most councils require at least 12" className="k-span-2">
                  <Input type="number" min={12} value={draft.licensing.recordRetentionMonths} onChange={(e) => setSection("licensing", { recordRetentionMonths: e.target.value })} />
                </Field>
              </div>
            </Card>
          )}
          <Card title={market.tax?.name || "Tax"}>
            <div className="k-stack">
              <Toggle checked={draft.tax.registered} onChange={(c) => setSection("tax", { registered: c })} label={`${draft.tax.name} registered`} />
              {draft.tax.registered && (
                <div className="k-form-grid">
                  <Field label={`${draft.tax.name} number`}>
                    <Input value={draft.tax.number} onChange={(e) => setSection("tax", { number: e.target.value })} placeholder="GB123456789" />
                  </Field>
                  <Field label="Rate %">
                    <Input type="number" value={draft.tax.rate} onChange={(e) => setSection("tax", { rate: e.target.value })} />
                  </Field>
                  <div className="k-span-2">
                    <Toggle checked={draft.tax.chargeOnFares} onChange={(c) => setSection("tax", { chargeOnFares: c })} label="Fares include VAT (show it on every booking)" />
                    <p className="k-hint" style={{ marginTop: 6 }}>
                      Whether VAT is due on your fares depends on how you contract with passengers and drivers. Check with your accountant.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </Card>
          <div className="k-span-2">{saveBar(["licensing", "tax"])}</div>
        </div>
      )}

      {tab === "branding" && (
        <div className="k-grid-2" style={{ alignItems: "start" }}>
          <Card title="Your brand">
            <div className="k-form-grid">
              <Field label="Name passengers see" className="k-span-2">
                <Input value={draft.branding.displayName} onChange={(e) => setSection("branding", { displayName: e.target.value })} />
              </Field>
              <Field label="Logo URL" hint="https:// link to a square PNG or SVG" className="k-span-2">
                <Input value={draft.branding.logoUrl} onChange={(e) => setSection("branding", { logoUrl: e.target.value })} placeholder="https://" />
              </Field>
              <Field label="Main colour">
                <div className="k-row">
                  <input type="color" value={draft.branding.primaryColor} onChange={(e) => setSection("branding", { primaryColor: e.target.value })} aria-label="Main colour" />
                  <Input value={draft.branding.primaryColor} onChange={(e) => setSection("branding", { primaryColor: e.target.value })} />
                </div>
              </Field>
              <Field label="Accent colour">
                <div className="k-row">
                  <input type="color" value={draft.branding.accentColor} onChange={(e) => setSection("branding", { accentColor: e.target.value })} aria-label="Accent colour" />
                  <Input value={draft.branding.accentColor} onChange={(e) => setSection("branding", { accentColor: e.target.value })} />
                </div>
              </Field>
              <Field label="Support phone on booking page" className="k-span-2">
                <Input value={draft.branding.supportPhone} onChange={(e) => setSection("branding", { supportPhone: e.target.value })} />
              </Field>
            </div>
          </Card>
          <Card title="Online booking page" subtitle="Passengers book and pay you directly; jobs drop straight into dispatch.">
            <div className="k-stack">
              <Field label="Page address" hint="Letters, numbers and dashes">
                <Input value={draft.branding.bookingSlug} onChange={(e) => setSection("branding", { bookingSlug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })} />
              </Field>
              <div className="k-row-wrap">
                <code className="k-mono" style={{ background: "#f1f5f9", padding: "6px 8px", borderRadius: 6, overflowWrap: "anywhere" }}>
                  {bookingUrl}
                </code>
                <Button size="sm" variant="secondary" icon={Copy} onClick={() => navigator.clipboard?.writeText(bookingUrl).then(() => toast("Link copied"))}>
                  Copy
                </Button>
                <a className="k-btn k-btn-ghost k-btn-sm" href={bookingUrl} target="_blank" rel="noreferrer">
                  <ExternalLink size={14} /> Open
                </a>
              </div>
              <Field label="Intro text">
                <textarea className="k-input" value={draft.branding.bookingIntro} onChange={(e) => setSection("branding", { bookingIntro: e.target.value })} placeholder="Licensed private hire for Brighton & Hove. Airport runs, station pick-ups and local journeys." />
              </Field>
              <Field label="Add to your website" hint="Paste this where the booking button should appear">
                <textarea readOnly className="k-input k-mono" value={`<a href="${bookingUrl}" style="background:${draft.branding.primaryColor};color:#fff;padding:12px 20px;border-radius:8px;font-weight:600;text-decoration:none">Book a taxi</a>`} />
              </Field>
            </div>
          </Card>
          <div className="k-span-2">{saveBar(["branding"])}</div>
        </div>
      )}

      {tab === "staff" && <StaffTab role={role} />}
      {tab === "me" && <MyAccountTab />}
    </div>
  );
}
