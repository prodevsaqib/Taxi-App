import { Plus, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { useLocation, useNavigate, useOutletContext } from "react-router-dom";
import { DriverDrawer } from "../../components/DriverDrawer";
import { Button, Card, Empty, ErrorNotice, Input, PageHeader, Pill, Select, Spinner, usePolling } from "../../components/kit";
import { api } from "../../lib/api";
import { driverStatusKey, relative } from "../../lib/format";

export default function Drivers() {
  const { market } = useOutletContext();
  const location = useLocation();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [compliance, setCompliance] = useState("");
  const [editing, setEditing] = useState(null);
  const creating = location.pathname.endsWith("/new");

  const drivers = usePolling(() => api.drivers({ q: q || undefined, status, compliance: compliance || undefined }), [q, status, compliance], 20_000);
  const [meta, setMeta] = useState({ docTypes: [], authorities: [] });
  useEffect(() => {
    Promise.all([api.compliance(), api.settings()])
      .then(([c, s]) => setMeta({ docTypes: c.docTypes, authorities: s.licensingAuthorities }))
      .catch(() => {});
  }, []);

  const close = () => {
    setEditing(null);
    if (creating) navigate("/app/drivers");
  };

  return (
    <div className="k-page">
      <PageHeader
        title="Drivers & vehicles"
        subtitle="Your fleet, their vehicles and licensing status."
        actions={
          <Button icon={Plus} onClick={() => navigate("/app/drivers/new")}>
            Add driver
          </Button>
        }
      />
      <Card padded={false}>
        <div className="k-card-body k-row-wrap k-filters" style={{ borderBottom: "1px solid var(--k-border)" }}>
          <div className="k-row" style={{ flex: "1 1 220px" }}>
            <Search size={16} className="k-muted" />
            <Input placeholder="Search name, callsign, registration" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <Select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            style={{ width: "auto" }}
            options={[
              { value: "all", label: "Any status" },
              { value: "waiting", label: "Available" },
              { value: "on-trip", label: "On a job" },
              { value: "offline", label: "Offline" },
            ]}
          />
          <Select
            value={compliance}
            onChange={(e) => setCompliance(e.target.value)}
            style={{ width: "auto" }}
            options={[
              { value: "", label: "Any licensing" },
              { value: "compliant", label: "Licensed" },
              { value: "expiring", label: "Expiring soon" },
              { value: "blocked", label: "Blocked" },
            ]}
          />
        </div>
        <ErrorNotice error={drivers.error} onRetry={drivers.reload} />
        {drivers.loading && !drivers.data ? (
          <Spinner />
        ) : drivers.data?.length ? (
          <div className="k-table-wrap">
            <table className="k-table k-table-cards">
              <thead>
                <tr>
                  <th>Callsign</th>
                  <th>Driver</th>
                  <th>Vehicle</th>
                  <th>Status</th>
                  <th>Licensing</th>
                  <th className="k-num">Jobs</th>
                  <th className="k-num">Rating</th>
                </tr>
              </thead>
              <tbody>
                {drivers.data.map((d) => (
                  <tr key={d.id} className="k-clickable" onClick={() => setEditing(d)}>
                    <td data-label="Callsign">
                      <span className="k-callsign">{d.callsign || "—"}</span>
                    </td>
                    <td data-label="Driver">
                      <strong>{d.name}</strong>
                      <div className="k-muted k-small">{d.phone}</div>
                    </td>
                    <td data-label="Vehicle">
                      {d.vehicle || "—"}
                      <div className="k-muted k-small">
                        {d.type} · <span className="k-mono">{d.plate || "no reg"}</span>
                      </div>
                    </td>
                    <td data-label="Status">
                      <Pill status={d.suspended ? "suspended" : driverStatusKey(d.status)} />
                      {d.location?.at && <div className="k-muted k-small">seen {relative(d.location.at)}</div>}
                    </td>
                    <td data-label="Licensing">
                      <Pill status={d.complianceStatus?.status} />
                      {d.complianceStatus?.issues?.[0] && <div className="k-muted k-small k-ellipsis" style={{ maxWidth: 240 }}>{d.complianceStatus.issues[0].message}</div>}
                    </td>
                    <td data-label="Jobs" className="k-num">
                      {d.trips || 0}
                    </td>
                    <td data-label="Rating" className="k-num">
                      {d.rating ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty title="No drivers found" action={<Button size="sm" icon={Plus} onClick={() => navigate("/app/drivers/new")}>Add your first driver</Button>}>
            Add drivers with their licences so dispatch can allocate jobs to them.
          </Empty>
        )}
      </Card>

      {(editing || creating) && (
        <DriverDrawer
          driver={editing}
          market={market}
          docTypes={meta.docTypes}
          authorities={meta.authorities}
          onClose={close}
          onSaved={(d) => {
            drivers.reload();
            setEditing(d);
            if (creating) navigate("/app/drivers", { replace: true });
          }}
        />
      )}
    </div>
  );
}
