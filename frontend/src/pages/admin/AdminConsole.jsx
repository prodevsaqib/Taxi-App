import { Building2, Car, KeyRound, LogOut, Plus, Search, Trash2, TrendingUp, Users } from "lucide-react";
import { Fragment, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button, Card, Drawer, Empty, ErrorNotice, Field, Input, Kpi, Notice, Pill, Select, Spinner, Tabs, ToastProvider, Toggle, useToast } from "../../components/kit";
import { api } from "../../lib/api";
import { date, money, relative } from "../../lib/format";

const KEY = "fleetline.adminKey";

function CompanyDrawer({ adminKey, id, onClose, onChanged }) {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [plan, setPlan] = useState("");
  const [note, setNote] = useState("");
  const [confirmId, setConfirmId] = useState("");

  const load = () =>
    api.admin
      .company(adminKey, id)
      .then((d) => {
        setData(d);
        setPlan(d.subscription.plan);
      })
      .catch((e) => setError(e.message));
  useEffect(() => {
    load();
  }, [id]);

  async function update(body, msg) {
    try {
      await api.admin.updateCompany(adminKey, id, body);
      toast(msg);
      load();
      onChanged();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <Drawer open wide onClose={onClose} title={data?.company.name || "Tenant"} subtitle={data ? `${data.company.id} · ${data.company.email}` : ""}>
      {error && <Notice tone="red">{error}</Notice>}
      {!data ? (
        <Spinner />
      ) : (
        <>
          <div className="k-row-wrap">
            <Pill status={data.company.suspended ? "suspended" : data.subscription.status} />
            <Pill tone="gray" dot={false}>
              {data.company.market?.country} · {data.company.market?.currency}
            </Pill>
            {data.subscription.trialEndsAt && <Pill tone="violet" dot={false}>Trial to {date(data.subscription.trialEndsAt)}</Pill>}
          </div>
          <Card title="Subscription">
            <div className="k-stack">
              <div className="k-row-wrap">
                <Select value={plan} onChange={(e) => setPlan(e.target.value)} options={data.plans.map((p) => ({ value: p.id, label: p.name }))} style={{ width: "auto" }} />
                <Button size="sm" onClick={() => update({ plan }, "Plan changed")}>
                  Set plan
                </Button>
                <Button size="sm" variant="secondary" onClick={() => update({ extendTrialDays: 14 }, "Trial extended 14 days")}>
                  Extend trial 14 days
                </Button>
                <Button size="sm" variant="secondary" onClick={() => update({ comp: true }, "Marked complimentary")}>
                  Make complimentary
                </Button>
                {data.users.some((u) => u.emailVerified === false) && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={async () => {
                      try {
                        await api.admin.verifyEmail(adminKey, id);
                        toast("Email marked verified");
                        load();
                      } catch (err) {
                        setError(err.message);
                      }
                    }}
                  >
                    Mark email verified
                  </Button>
                )}
              </div>
            </div>
          </Card>
          <Card title="Access">
            <div className="k-stack">
              <Field label="Reason (shown internally)">
                <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. unpaid invoice, licence revoked" />
              </Field>
              <Toggle
                checked={data.company.suspended}
                onChange={(c) => update({ suspended: c, note }, c ? "Tenant suspended" : "Tenant restored")}
                label={data.company.suspended ? "Suspended: staff and drivers cannot sign in" : "Active"}
              />
            </div>
          </Card>
          <Card title="Delete tenant">
            <div className="k-stack">
              <p className="k-muted k-small">Permanently removes this company, its staff, drivers, bookings, invoices and logs. This cannot be undone.</p>
              <div className="k-row-wrap">
                <Input value={confirmId} onChange={(e) => setConfirmId(e.target.value)} placeholder={`Type ${data.company.id} to confirm`} style={{ maxWidth: 320 }} />
                <Button
                  size="sm"
                  variant="danger"
                  icon={Trash2}
                  disabled={confirmId !== data.company.id}
                  onClick={async () => {
                    try {
                      await api.admin.deleteCompany(adminKey, id);
                      toast("Tenant deleted");
                      onChanged();
                      onClose();
                    } catch (err) {
                      setError(err.message);
                    }
                  }}
                >
                  Delete permanently
                </Button>
              </div>
            </div>
          </Card>
          <Card title="Staff" padded={false}>
            <table className="k-table k-table-cards">
              <tbody>
                {data.users.map((u) => (
                  <tr key={u.id}>
                    <td data-label="Name">{u.name}</td>
                    <td data-label="Email">{u.email}</td>
                    <td data-label="Role" style={{ textTransform: "capitalize" }}>
                      {u.role}
                    </td>
                    <td data-label="Last sign-in">{u.lastLoginAt ? relative(u.lastLoginAt) : "Never"}</td>
                    <td data-label="Email">{u.emailVerified === false ? <Pill tone="amber">Not verified</Pill> : <Pill tone="green">Verified</Pill>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <Card title="Recent activity" padded={false}>
            {data.audit.length ? (
              <table className="k-table k-table-cards">
                <tbody>
                  {data.audit.map((a) => (
                    <tr key={a.id}>
                      <td data-label="When">{relative(a.at)}</td>
                      <td data-label="Action" className="k-mono">
                        {a.action}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <Empty title="No activity logged" />
            )}
          </Card>
        </>
      )}
    </Drawer>
  );
}

const COUNTRY_NAMES = { GB: "UK", US: "US", PK: "Pakistan" };

function GatewaysPanel({ adminKey }) {
  const toast = useToast();
  const [list, setList] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);

  const load = () =>
    api.admin
      .gateways(adminKey)
      .then(setList)
      .catch((e) => setError(e.message));
  useEffect(() => {
    load();
  }, []);

  async function update(g, body, msg) {
    setBusy(g.id);
    setError(null);
    try {
      const saved = await api.admin.updateGateway(adminKey, g.id, body);
      setList((l) => l.map((x) => (x.id === g.id ? saved : x)));
      toast(msg);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  }

  if (!list) return error ? <ErrorNotice error={error} onRetry={load} /> : <Spinner />;
  const added = list.filter((g) => g.added);
  const available = list.filter((g) => !g.added);

  return (
    <div className="k-stack">
      <ErrorNotice error={error} />
      <Notice tone="blue" title="How payment methods reach customers">
        Operators and visitors only see enabled methods that serve their country: Stripe and PayPal in the UK and US, JazzCash and Easypaisa in
        Pakistan. Keys are read from the API server's environment variables, never stored here. A gateway without keys runs a demo checkout.
      </Notice>
      <div className="k-gw-grid">
        {added.map((g) => (
          <Card key={g.id} className="k-gw">
            <div className="k-between" style={{ gap: 10, alignItems: "flex-start" }}>
              <div>
                <h3 style={{ fontSize: 17 }}>{g.label || g.name}</h3>
                <p className="k-muted k-small">{g.description}</p>
              </div>
              <Toggle checked={g.enabled} disabled={busy === g.id} onChange={(c) => update(g, { enabled: c }, `${g.name} ${c ? "enabled" : "disabled"}`)} />
            </div>
            <div className="k-row-wrap" style={{ marginTop: 10 }}>
              <Pill tone={g.enabled ? "green" : "gray"}>{g.enabled ? "Enabled" : "Disabled"}</Pill>
              <Pill tone={g.mode === "live" ? "green" : g.mode === "test" ? "amber" : "violet"} dot={false}>
                {g.mode === "live" ? "Live keys" : g.mode === "test" ? "Test / sandbox keys" : "Demo (no keys)"}
              </Pill>
              <Pill tone="gray" dot={false}>
                {g.countries.map((c) => COUNTRY_NAMES[c] || c).join(", ")} · {g.currencies.join(", ")}
              </Pill>
            </div>
            <dl className="k-dl" style={{ marginTop: 12 }}>
              {g.env.map((e) => (
                <Fragment key={e.name}>
                  <dt className="k-mono k-small">{e.name}</dt>
                  <dd className="k-small">{e.set ? `Set (${e.preview})` : <span className="k-muted">Not set</span>}</dd>
                </Fragment>
              ))}
            </dl>
            <div className="k-row-wrap" style={{ marginTop: 12 }}>
              <Button size="sm" variant="ghost" disabled={busy === g.id} onClick={() => update(g, { added: false }, `${g.name} removed`)}>
                Remove from platform
              </Button>
            </div>
          </Card>
        ))}
      </div>
      {available.length > 0 && (
        <Card title="Add a payment method">
          <div className="k-stack">
            {available.map((g) => (
              <div key={g.id} className="k-between" style={{ gap: 12, flexWrap: "wrap" }}>
                <div>
                  <strong>{g.name}</strong>
                  <div className="k-muted k-small">
                    {g.description} {g.countries.map((c) => COUNTRY_NAMES[c] || c).join(", ")}.
                  </div>
                </div>
                <Button size="sm" icon={Plus} loading={busy === g.id} onClick={() => update(g, { added: true, enabled: true }, `${g.name} added and enabled`)}>
                  Add
                </Button>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

function Console() {
  const [adminKey, setAdminKey] = useState(() => sessionStorage.getItem(KEY) || "");
  const [entered, setEntered] = useState("");
  const [overview, setOverview] = useState(null);
  const [companies, setCompanies] = useState(null);
  const [q, setQ] = useState("");
  const [error, setError] = useState(null);
  const [open, setOpen] = useState(null);
  const [tab, setTab] = useState("tenants");

  const load = (key = adminKey) => {
    setError(null);
    Promise.all([api.admin.overview(key), api.admin.companies(key, q || undefined)])
      .then(([o, c]) => {
        setOverview(o);
        setCompanies(c);
      })
      .catch((e) => {
        setError(e.message);
        if (/admin key|disabled/i.test(e.message)) {
          sessionStorage.removeItem(KEY);
          setAdminKey("");
        }
      });
  };
  useEffect(() => {
    if (adminKey) load();
  }, [adminKey, q]);

  if (!adminKey) {
    return (
      <div className="k-public k-auth" style={{ gridTemplateColumns: "1fr" }}>
        <form
          className="k-auth-main"
          onSubmit={(e) => {
            e.preventDefault();
            sessionStorage.setItem(KEY, entered);
            setAdminKey(entered);
          }}
        >
          <div className="k-auth-card">
            <h1>FleetLine admin</h1>
            <p className="k-muted">For FleetLine staff. Enter the platform admin key.</p>
            {error && <Notice tone="red">{error}</Notice>}
            <Field label="Admin key">
              <Input type="password" value={entered} onChange={(e) => setEntered(e.target.value)} autoFocus />
            </Field>
            <Button type="submit" icon={KeyRound} disabled={!entered}>
              Open console
            </Button>
            <Link to="/" className="k-small">
              Back to site
            </Link>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="k-app">
      <header className="k-top" style={{ background: "#0b1323", color: "#fff", position: "sticky" }}>
        <strong style={{ fontFamily: "var(--k-display)" }}>FleetLine admin</strong>
        <div className="k-top-right">
          <Button
            variant="ghost"
            size="sm"
            icon={LogOut}
            style={{ color: "#fff" }}
            onClick={() => {
              sessionStorage.removeItem(KEY);
              setAdminKey("");
            }}
          >
            Lock
          </Button>
        </div>
      </header>
      <div className="k-page">
        <ErrorNotice error={error} onRetry={() => load()} />
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "tenants", label: "Tenants" },
            { value: "gateways", label: "Payment gateways" },
          ]}
        />
        {tab === "gateways" && <GatewaysPanel adminKey={adminKey} />}
        {tab === "tenants" && overview && (
          <div className="k-kpis">
            <Kpi label="Tenants" value={overview.tenants} sub={`${overview.signups30} new in 30 days`} icon={Building2} tone="blue" />
            <Kpi
              label="MRR"
              value={Object.entries(overview.mrr).map(([c, v]) => money(v, { currency: c, locale: c === "GBP" ? "en-GB" : c === "USD" ? "en-US" : "en-PK" }, { whole: true })).join(" + ") || "—"}
              icon={TrendingUp}
              tone="green"
            />
            <Kpi label="Trials" value={overview.statusCounts.trialing || 0} sub={`${overview.statusCounts.trial_expired || 0} expired`} icon={Users} tone="violet" />
            <Kpi label="Bookings (30 days)" value={overview.bookings30} icon={Car} tone="amber" />
          </div>
        )}
        {tab === "tenants" && <Card
          title="Tenants"
          padded={false}
          actions={
            <div className="k-row">
              <Search size={15} className="k-muted" />
              <Input placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} style={{ minHeight: 32 }} />
            </div>
          }
        >
          {!companies ? (
            <Spinner />
          ) : (
            <div className="k-table-wrap">
              <table className="k-table k-table-cards">
                <thead>
                  <tr>
                    <th>Company</th>
                    <th>Country</th>
                    <th>Plan</th>
                    <th>Status</th>
                    <th className="k-num">Drivers</th>
                    <th className="k-num">Bookings</th>
                    <th>Joined</th>
                  </tr>
                </thead>
                <tbody>
                  {companies.map((c) => (
                    <tr key={c.id} className="k-clickable" onClick={() => setOpen(c.id)}>
                      <td data-label="Company">
                        <strong>{c.name}</strong>
                        <div className="k-muted k-small">{c.email}</div>
                      </td>
                      <td data-label="Country">{c.country}</td>
                      <td data-label="Plan" style={{ textTransform: "capitalize" }}>
                        {c.subscription.plan}
                      </td>
                      <td data-label="Status">
                        <Pill status={c.suspended ? "suspended" : c.subscription.status} />
                      </td>
                      <td data-label="Drivers" className="k-num">
                        {c.drivers}
                      </td>
                      <td data-label="Bookings" className="k-num">
                        {c.bookings}
                      </td>
                      <td data-label="Joined">{date(c.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>}
      </div>
      {open && <CompanyDrawer adminKey={adminKey} id={open} onClose={() => setOpen(null)} onChanged={() => load()} />}
    </div>
  );
}

export default function AdminConsole() {
  return (
    <ToastProvider>
      <Console />
    </ToastProvider>
  );
}
