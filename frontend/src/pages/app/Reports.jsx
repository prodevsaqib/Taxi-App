import { Banknote, Building2, CheckCircle2, CreditCard, Download, PoundSterling, XCircle } from "lucide-react";
import { useState } from "react";
import { useOutletContext } from "react-router-dom";
import { Button, Card, Empty, ErrorNotice, Input, Kpi, PageHeader, Pill, Select, Spinner, usePolling, useToast } from "../../components/kit";
import { download } from "../../lib/api";
import { api } from "../../lib/api";
import { money, when } from "../../lib/format";

export default function Reports() {
  const { market } = useOutletContext();
  const toast = useToast();
  const [range, setRange] = useState("week");
  const [driver, setDriver] = useState("all");
  const [status, setStatus] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const { data, loading, error, reload } = usePolling(
    () => api.reports({ range, driver, status, from: range === "custom" ? from : undefined, to: range === "custom" ? to : undefined }),
    [range, driver, status, from, to],
    0,
  );

  async function exportCsv() {
    try {
      const qs = new URLSearchParams(Object.fromEntries(Object.entries({ from: range === "custom" ? from : "", to: range === "custom" ? to : "" }).filter(([, v]) => v)));
      await download(`/bookings/export.csv${qs.toString() ? `?${qs}` : ""}`, "bookings.csv");
    } catch (err) {
      toast(err.message, "red");
    }
  }

  const d = data || {};
  return (
    <div className="k-page">
      <PageHeader
        title="Reports"
        subtitle="Takings, payment types and driver earnings."
        actions={
          <Button variant="secondary" icon={Download} onClick={exportCsv}>
            Export bookings CSV
          </Button>
        }
      />
      <div className="k-row-wrap k-filters">
        <Select
          value={range}
          onChange={(e) => setRange(e.target.value)}
          style={{ width: "auto" }}
          options={[
            { value: "today", label: "Today" },
            { value: "week", label: "Last 7 days" },
            { value: "month", label: "Last 30 days" },
            { value: "custom", label: "Date range" },
            { value: "all", label: "All time" },
          ]}
        />
        {range === "custom" && (
          <>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} style={{ width: "auto" }} aria-label="From" />
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} style={{ width: "auto" }} aria-label="To" />
          </>
        )}
        <Select value={driver} onChange={(e) => setDriver(e.target.value)} style={{ width: "auto" }} options={[{ value: "all", label: "All drivers" }, ...(d.drivers || []).map((n) => ({ value: n, label: n }))]} />
        <Select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          style={{ width: "auto" }}
          options={[
            { value: "all", label: "All statuses" },
            { value: "completed", label: "Completed" },
            { value: "cancelled", label: "Cancelled" },
          ]}
        />
      </div>
      <ErrorNotice error={error} onRetry={reload} />
      {loading && !data ? (
        <Spinner />
      ) : (
        <>
          <div className="k-kpis k-kpis-6">
            <Kpi label="Takings" value={d.total?.formatted ?? "—"} icon={PoundSterling} tone="amber" />
            <Kpi label="Cash" value={d.cash?.formatted ?? "—"} icon={Banknote} tone="green" />
            <Kpi label="Card" value={d.card?.formatted ?? "—"} icon={CreditCard} tone="blue" />
            <Kpi label="On account" value={d.account?.formatted ?? "—"} icon={Building2} tone="violet" />
            <Kpi label="Completed jobs" value={d.completed ?? 0} sub={`of ${d.count ?? 0} bookings`} icon={CheckCircle2} tone="teal" />
            <Kpi label="Cancelled / no show" value={d.cancelled ?? 0} icon={XCircle} tone="gray" />
          </div>

          <div className="k-grid-2" style={{ alignItems: "start" }}>
            <Card title="Driver earnings" subtitle="Completed jobs in the period" padded={false}>
              {d.byDriver?.length ? (
                <div className="k-table-wrap">
                  <table className="k-table k-table-cards">
                    <thead>
                      <tr>
                        <th>Driver</th>
                        <th className="k-num">Jobs</th>
                        <th className="k-num">Fares</th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.byDriver.map((r) => (
                        <tr key={r.driverId}>
                          <td data-label="Driver">{r.driver}</td>
                          <td data-label="Jobs" className="k-num">
                            {r.jobs}
                          </td>
                          <td data-label="Fares" className="k-num k-strong">
                            {r.total.formatted}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <Empty title="No completed jobs in this period" />
              )}
            </Card>
            <Card title="Bookings" padded={false}>
              {d.bookings?.length ? (
                <div className="k-table-wrap" style={{ maxHeight: 520, overflowY: "auto" }}>
                  <table className="k-table k-table-cards">
                    <tbody>
                      {d.bookings.slice(0, 200).map((b) => (
                        <tr key={b.id}>
                          <td data-label="When">{when(b.pickupAt || b.createdAt, market)}</td>
                          <td data-label="Passenger">{b.customer}</td>
                          <td data-label="Status">
                            <Pill status={b.status} />
                          </td>
                          <td data-label="Fare" className="k-num">
                            {b.fare?.formatted || money(b.quoteAmount, market)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <Empty title="No bookings in this period" />
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
