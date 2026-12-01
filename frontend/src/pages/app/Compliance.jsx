import { CheckCircle2, FileBadge2, ShieldAlert, ShieldCheck, Timer } from "lucide-react";
import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { DriverDrawer } from "../../components/DriverDrawer";
import { Card, Empty, ErrorNotice, Kpi, Notice, PageHeader, Pill, Spinner, usePolling } from "../../components/kit";
import { api } from "../../lib/api";
import { date } from "../../lib/format";

export default function Compliance() {
  const { company, market } = useOutletContext();
  const { data, loading, error, reload } = usePolling(() => api.compliance(), [], 60_000);
  const [editing, setEditing] = useState(null);
  const [authorities, setAuthorities] = useState([]);
  useEffect(() => {
    api.settings().then((s) => setAuthorities(s.licensingAuthorities)).catch(() => {});
  }, []);

  async function open(id) {
    try {
      setEditing(await api.driver(id));
    } catch {
      /* ignore */
    }
  }

  if (loading && !data) return <Spinner />;
  const s = data?.summary || {};
  const lic = company.licensing || {};
  const operatorDays = lic.operatorLicenceExpiry ? Math.floor((new Date(lic.operatorLicenceExpiry) - Date.now()) / 86_400_000) : null;

  return (
    <div className="k-page">
      <PageHeader title="Licensing & compliance" subtitle={market.country === "GB" ? "PHV driver and vehicle licences, DBS, MOT and hire & reward insurance for every driver." : "Driver and vehicle documents."} />
      <ErrorNotice error={error} onRetry={reload} />

      {market.country === "GB" && (
        <Card title="Operator licence">
          {lic.operatorLicenceNumber ? (
            <div className="k-row-wrap" style={{ justifyContent: "space-between" }}>
              <div>
                <strong>{lic.authority}</strong>
                <div className="k-muted">
                  Licence <span className="k-mono">{lic.operatorLicenceNumber}</span> · expires {date(lic.operatorLicenceExpiry, market)}
                </div>
              </div>
              <Pill tone={operatorDays == null ? "gray" : operatorDays < 0 ? "red" : operatorDays < 60 ? "amber" : "green"}>
                {operatorDays == null ? "No expiry set" : operatorDays < 0 ? "Expired" : `${operatorDays} days left`}
              </Pill>
            </div>
          ) : (
            <Notice tone="amber">Add your operator licence under Settings → Licensing & tax.</Notice>
          )}
        </Card>
      )}

      <div className="k-kpis">
        <Kpi label="Drivers" value={s.total ?? 0} icon={FileBadge2} tone="blue" />
        <Kpi label="Licensed" value={s.compliant ?? 0} icon={ShieldCheck} tone="green" />
        <Kpi label="Expiring in 30 days" value={s.expiring ?? 0} icon={Timer} tone="amber" />
        <Kpi label="Blocked from work" value={s.blocked ?? 0} icon={ShieldAlert} tone={s.blocked ? "red" : "gray"} />
      </div>

      <Card title="Needs attention" padded={false}>
        {data?.drivers?.length ? (
          <div className="k-table-wrap">
            <table className="k-table k-table-cards">
              <thead>
                <tr>
                  <th>Driver</th>
                  <th>Status</th>
                  <th>Issues</th>
                </tr>
              </thead>
              <tbody>
                {data.drivers
                  .sort((a, b) => (a.status === "blocked" ? -1 : 1) - (b.status === "blocked" ? -1 : 1))
                  .map((d) => (
                    <tr key={d.id} className="k-clickable" onClick={() => open(d.id)}>
                      <td data-label="Driver">
                        {d.callsign && <span className="k-callsign" style={{ marginRight: 8 }}>{d.callsign}</span>}
                        <strong>{d.name}</strong>
                      </td>
                      <td data-label="Status">
                        <Pill status={d.status} />
                      </td>
                      <td data-label="Issues">
                        {d.issues.map((i, n) => (
                          <div key={n} className="k-small">
                            {i.message}
                          </div>
                        ))}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty icon={CheckCircle2} title="Nothing needs attention">
            Every driver's documents are in date.
          </Empty>
        )}
      </Card>

      {editing && (
        <DriverDrawer
          driver={editing}
          market={market}
          docTypes={data?.docTypes || []}
          authorities={authorities}
          onClose={() => setEditing(null)}
          onSaved={(d) => {
            setEditing(d);
            reload();
          }}
        />
      )}
    </div>
  );
}
