import { AlertTriangle, CalendarClock, Car, CheckCircle2, Globe2, PoundSterling, Radio, XCircle } from "lucide-react";
import { Link, useNavigate, useOutletContext } from "react-router-dom";
import { Card, Empty, ErrorNotice, Kpi, Notice, PageHeader, Pill, Spinner, usePolling } from "../../components/kit";
import { api } from "../../lib/api";
import { when } from "../../lib/format";

export default function Overview() {
  const { company, market } = useOutletContext();
  const navigate = useNavigate();
  const { data, loading, error, reload } = usePolling(() => api.overview(), [], 20_000);
  const compliance = usePolling(() => api.compliance(), [], 60_000);

  if (loading && !data) return <Spinner />;
  const d = data || {};
  const max = Math.max(1, ...(d.perHour || [0]));
  const setupMissing = market.country === "GB" && !company.licensing?.operatorLicenceNumber;

  return (
    <div className="k-page">
      <PageHeader title={`Good ${new Date().getHours() < 12 ? "morning" : new Date().getHours() < 18 ? "afternoon" : "evening"}`} subtitle={`${company.name} · today so far`} />
      <ErrorNotice error={error} onRetry={reload} />
      {setupMissing && (
        <Notice tone="amber" title="Finish your operator set-up" action={<Link className="k-btn k-btn-secondary k-btn-sm" to="/app/settings?tab=licensing">Add licence</Link>}>
          Add your PHV operator licence number and licensing authority so booking records and driver checks are complete.
        </Notice>
      )}

      <div className="k-kpis k-kpis-6">
        <Kpi label="Bookings today" value={d.bookingsToday ?? 0} sub={`${d.onlineToday ?? 0} online`} icon={CalendarClock} tone="blue" onClick={() => navigate("/app/bookings")} />
        <Kpi label="Needs a driver" value={d.waitingJobs ?? 0} icon={AlertTriangle} tone={d.waitingJobs ? "red" : "gray"} onClick={() => navigate("/app")} />
        <Kpi label="Live jobs" value={d.activeRides ?? 0} icon={Radio} tone="teal" onClick={() => navigate("/app")} />
        <Kpi label="Completed" value={d.completedToday ?? 0} sub={`${d.cancelledToday ?? 0} cancelled / no-show`} icon={CheckCircle2} tone="green" />
        <Kpi label="Takings today" value={d.revenueToday?.formatted ?? "—"} icon={PoundSterling} tone="amber" onClick={() => navigate("/app/reports")} />
        <Kpi label="Drivers available" value={`${d.driversWaiting ?? 0}/${d.driversTotal ?? 0}`} sub={`${d.driversOnTrip ?? 0} on a job`} icon={Car} tone="violet" onClick={() => navigate("/app/drivers")} />
      </div>

      <div className="k-grid-2">
        <Card title="Bookings by hour" subtitle={`Today, ${market.timezone}`}>
          <div className="k-chart" role="img" aria-label="Bookings per hour today">
            {(d.perHour || []).map((n, h) => (
              <div key={h} className="k-chart-bar" style={{ height: `${(n / max) * 100}%` }} title={`${String(h).padStart(2, "0")}:00 · ${n} booking${n === 1 ? "" : "s"}`} />
            ))}
          </div>
          <div className="k-chart-axis">
            <span>00:00</span>
            <span>06:00</span>
            <span>12:00</span>
            <span>18:00</span>
            <span>23:00</span>
          </div>
        </Card>

        <Card title="Licensing" subtitle="Drivers who cannot be dispatched, and documents expiring within 30 days" actions={<Link className="k-link k-small" to="/app/compliance">Open</Link>}>
          {compliance.data ? (
            compliance.data.drivers.length ? (
              <div className="k-stack" style={{ gap: 8 }}>
                {compliance.data.drivers.slice(0, 5).map((dr) => (
                  <div key={dr.id} className="k-between">
                    <div className="k-ellipsis">
                      <strong>{dr.name}</strong>
                      <div className="k-muted k-small k-ellipsis">{dr.issues[0]?.message}</div>
                    </div>
                    <Pill status={dr.status} />
                  </div>
                ))}
              </div>
            ) : (
              <Empty icon={CheckCircle2} title="Every driver is licensed" />
            )
          ) : (
            <Spinner />
          )}
        </Card>
      </div>

      <Card title="Latest bookings" actions={<Link className="k-link k-small" to="/app/bookings">All bookings</Link>} padded={false}>
        {d.recent?.length ? (
          <div className="k-table-wrap">
            <table className="k-table k-table-cards">
              <tbody>
                {d.recent.map((b) => (
                  <tr key={b.id}>
                    <td data-label="Ref" className="k-mono">
                      {b.id}
                    </td>
                    <td data-label="When">{when(b.pickupAt || b.createdAt, market)}</td>
                    <td data-label="Passenger">{b.customer}</td>
                    <td data-label="Route" style={{ maxWidth: 300 }}>
                      <span className="k-ellipsis" style={{ display: "block" }}>
                        {b.pickup} → {b.dropoff}
                      </span>
                    </td>
                    <td data-label="Source">
                      {b.source === "web" ? (
                        <span className="k-row k-small">
                          <Globe2 size={13} /> Online
                        </span>
                      ) : (
                        <span className="k-small k-muted">Dispatch</span>
                      )}
                    </td>
                    <td data-label="Status">
                      <Pill status={b.status} />
                    </td>
                    <td data-label="Fare" className="k-num k-strong">
                      {b.fare?.formatted}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty icon={XCircle} title="No bookings yet today" action={<Link className="k-btn k-btn-primary k-btn-sm" to="/app/bookings/new">Take a booking</Link>} />
        )}
      </Card>
    </div>
  );
}
