import { Building2, Car, KeyRound, LogOut, Search, TrendingUp, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button, Card, Drawer, Empty, ErrorNotice, Field, Input, Kpi, Notice, Pill, Select, Spinner, ToastProvider, Toggle, useToast } from "../../components/kit";
import { api } from "../../lib/api";
import { date, money, relative } from "../../lib/format";

const KEY = "fleetline.adminKey";

function CompanyDrawer({ adminKey, id, onClose, onChanged }) {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [plan, setPlan] = useState("");
  const [note, setNote] = useState("");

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

function Console() {
  const [adminKey, setAdminKey] = useState(() => sessionStorage.getItem(KEY) || "");
  const [entered, setEntered] = useState("");
  const [overview, setOverview] = useState(null);
  const [companies, setCompanies] = useState(null);
  const [q, setQ] = useState("");
  const [error, setError] = useState(null);
  const [open, setOpen] = useState(null);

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
        {overview && (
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
        <Card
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
        </Card>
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
