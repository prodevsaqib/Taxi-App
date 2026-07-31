import { useState } from "react";
import { CheckCircle2, FileText, Search, TrendingUp, XCircle } from "lucide-react";
import { useOutletContext } from "react-router-dom";
import { Badge, ErrorNote, Loading, StatCard, formatWhen } from "../components/ui";
import { api } from "../lib/api";
import { useAsync } from "../lib/useAsync";
import { BOOKING_STATUSES, C, STATUS_META } from "../theme";

export default function Reports() {
  const { companyId, currency } = useOutletContext();
  const [status, setStatus] = useState("all");
  const [range, setRange] = useState("all");
  const [driver, setDriver] = useState("all");
  const [query, setQuery] = useState("");

  const { data, loading, error, reload } = useAsync(
    () => api.reports({ companyId, currency, status, range, driver, q: query || undefined }),
    [companyId, currency, status, range, driver, query],
  );

  return (
    <div>
      <div className="stat-grid stat-grid-4">
        <StatCard icon={FileText} label="Bookings in view" value={data?.count ?? "—"} accent={C.cyan} />
        <StatCard
          icon={TrendingUp}
          label="Total fare"
          value={data?.total.formatted ?? "—"}
          sub={currency}
          accent={C.green}
        />
        <StatCard icon={CheckCircle2} label="Completed" value={data?.completed ?? "—"} accent={C.green} />
        <StatCard icon={XCircle} label="Cancelled" value={data?.cancelled ?? "—"} accent={C.coral} />
      </div>

      <div className="panel">
        <div className="filter-bar">
          <div className="input-wrap input-wrap-inline">
            <Search size={15} />
            <input
              className="input"
              placeholder="Search customer or booking ID…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <select className="select" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="all">All statuses</option>
            {BOOKING_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_META[s].label}
              </option>
            ))}
          </select>
          <select className="select" value={range} onChange={(e) => setRange(e.target.value)}>
            <option value="all">All dates</option>
            <option value="recent">Today &amp; yesterday</option>
            <option value="today">Today only</option>
          </select>
          <select className="select" value={driver} onChange={(e) => setDriver(e.target.value)}>
            <option value="all">All drivers</option>
            {(data?.drivers ?? []).map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>

        <ErrorNote error={error} onRetry={reload} />
        {loading && !data && <Loading label="Running report…" />}

        {data && (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Booking</th>
                  <th>Customer</th>
                  <th>Route</th>
                  <th>Driver</th>
                  <th>Date</th>
                  <th>Fare ({currency})</th>
                  <th>Quoted</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {data.bookings.map((b) => (
                  <tr key={b.id}>
                    <td className="mono">{b.id}</td>
                    <td>{b.customer}</td>
                    <td className="muted small">
                      {b.pickup} → {b.dropoff}
                    </td>
                    <td>{b.driver || "—"}</td>
                    <td className="muted small">{formatWhen(b.createdAt)}</td>
                    <td className="mono">{b.fare.base > 0 ? b.fare.formatted : "—"}</td>
                    <td className="muted small mono">
                      {b.fare.base > 0 ? `${b.quote.amount} ${b.quote.currency}` : "—"}
                    </td>
                    <td>
                      <Badge status={b.status} />
                    </td>
                  </tr>
                ))}
                {data.bookings.length === 0 && (
                  <tr>
                    <td colSpan={8} className="board-empty" style={{ padding: 30 }}>
                      No bookings match these filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
