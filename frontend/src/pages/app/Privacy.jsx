import { Download, Eraser, Search, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { Button, Card, Empty, ErrorNotice, Field, Input, Modal, Notice, PageHeader, Spinner, Tabs, usePolling, useToast } from "../../components/kit";
import { api } from "../../lib/api";
import { when } from "../../lib/format";

function downloadJson(data, name) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  URL.revokeObjectURL(url);
}

export default function Privacy() {
  const { company, market, role } = useOutletContext();
  const toast = useToast();
  const [tab, setTab] = useState("requests");
  const audit = usePolling(() => api.auditLog({ limit: 300 }), [], 0);
  const [lookup, setLookup] = useState({ phone: "", email: "" });
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [confirmErase, setConfirmErase] = useState(false);
  const [retention, setRetention] = useState(company.privacy?.retentionMonths || 24);
  const [dpo, setDpo] = useState(company.privacy?.dpoEmail || "");

  async function find() {
    setError(null);
    try {
      setResult(await api.subjectAccess(lookup));
    } catch (err) {
      setError(err.message);
    }
  }
  async function erase() {
    try {
      const r = await api.erase(lookup);
      setConfirmErase(false);
      toast(r.message);
      setResult(null);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="k-page">
      <PageHeader title="Privacy & audit" subtitle="UK GDPR tools: you are the controller of your passengers' data; FleetLine processes it for you." />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "requests", label: "Passenger requests" },
          { value: "audit", label: "Audit log" },
          { value: "retention", label: "Retention & export" },
        ]}
      />
      <ErrorNotice error={error} />

      {tab === "requests" && (
        <Card title="Find a passenger's data" subtitle="For a subject access request (reply within one month) or a request to erase.">
          <div className="k-stack">
            <div className="k-form-grid">
              <Field label="Mobile number">
                <Input value={lookup.phone} onChange={(e) => setLookup({ ...lookup, phone: e.target.value })} placeholder="07911 123456" />
              </Field>
              <Field label="or email">
                <Input type="email" value={lookup.email} onChange={(e) => setLookup({ ...lookup, email: e.target.value })} />
              </Field>
            </div>
            <div className="k-row-wrap">
              <Button icon={Search} onClick={find} disabled={!lookup.phone && !lookup.email}>
                Find records
              </Button>
            </div>
            {result && (
              <Notice
                tone={result.bookings.length ? "blue" : "gray"}
                title={`${result.bookings.length} booking(s) and ${result.messages.length} message(s) found`}
                action={
                  result.bookings.length > 0 && (
                    <div className="k-row-wrap">
                      <Button size="sm" variant="secondary" icon={Download} onClick={() => downloadJson(result, "subject-access-request.json")}>
                        Download
                      </Button>
                      <Button size="sm" variant="danger" icon={Eraser} onClick={() => setConfirmErase(true)}>
                        Erase
                      </Button>
                    </div>
                  )
                }
              >
                Download gives you a file to send the passenger.
              </Notice>
            )}
          </div>
        </Card>
      )}

      {tab === "audit" && (
        <Card title="Audit log" subtitle="Who created, changed, exported or erased records." padded={false}>
          {audit.loading && !audit.data ? (
            <Spinner />
          ) : audit.data?.length ? (
            <div className="k-table-wrap" style={{ maxHeight: 600, overflowY: "auto" }}>
              <table className="k-table k-table-cards">
                <thead>
                  <tr>
                    <th>When</th>
                    <th>Action</th>
                    <th>By</th>
                    <th>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {audit.data.map((a) => (
                    <tr key={a.id}>
                      <td data-label="When">{when(a.at, market)}</td>
                      <td data-label="Action" className="k-mono">
                        {a.action}
                      </td>
                      <td data-label="By">
                        {a.actor?.kind === "operator" ? a.actor.role : a.actor?.kind}
                        {a.ip && <div className="k-muted k-small">{a.ip}</div>}
                      </td>
                      <td data-label="Details" className="k-small k-muted" style={{ maxWidth: 360, overflowWrap: "anywhere" }}>
                        {Object.entries(a.data || {})
                          .map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : v}`)
                          .join(" · ")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty icon={ShieldCheck} title="Nothing logged yet" />
          )}
        </Card>
      )}

      {tab === "retention" && (
        <div className="k-grid-2" style={{ alignItems: "start" }}>
          <Card title="Retention">
            <div className="k-stack">
              <p className="k-muted">Passenger names, numbers and notes on bookings older than this are anonymised automatically. Licensing needs at least 12 months.</p>
              <Field label="Keep passenger details for (months)">
                <Input type="number" min={12} max={84} value={retention} onChange={(e) => setRetention(e.target.value)} />
              </Field>
              <Field label="Privacy contact email" hint="Shown on your booking page privacy notice">
                <Input type="email" value={dpo} onChange={(e) => setDpo(e.target.value)} />
              </Field>
              <div>
                <Button
                  onClick={async () => {
                    try {
                      await api.privacySettings({ retentionMonths: retention, dpoEmail: dpo });
                      toast("Saved");
                    } catch (err) {
                      setError(err.message);
                    }
                  }}
                >
                  Save
                </Button>
              </div>
            </div>
          </Card>
          <Card title="Export everything">
            <div className="k-stack">
              <p className="k-muted">A full copy of your company's data (bookings, drivers, accounts, invoices, staff) as JSON. Your data is yours.</p>
              <div>
                <Button
                  variant="secondary"
                  icon={Download}
                  disabled={role !== "owner"}
                  onClick={async () => {
                    try {
                      downloadJson(await api.fullExport(), `fleetline-${company.id}.json`);
                    } catch (err) {
                      setError(err.message);
                    }
                  }}
                >
                  Download all data
                </Button>
              </div>
              <p className="k-small k-muted">
                Read FleetLine's <Link to="/legal/dpa">data processing terms</Link> and <Link to="/legal/privacy">privacy notice</Link>.
              </p>
            </div>
          </Card>
        </div>
      )}

      <Modal
        open={confirmErase}
        onClose={() => setConfirmErase(false)}
        title="Erase this passenger's details?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmErase(false)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={erase}>
              Erase
            </Button>
          </>
        }
      >
        <p>Name, phone, email and notes on their bookings are replaced with "[erased]". This cannot be undone.</p>
        <p className="k-muted k-small">Bookings inside your licensing retention period are kept until it ends, then anonymised automatically.</p>
      </Modal>
    </div>
  );
}
