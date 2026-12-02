import { Download, Plus, Search } from "lucide-react";
import { useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { BookingDrawer } from "../../components/BookingDrawer";
import { Button, Card, Empty, ErrorNotice, Input, PageHeader, Pill, Select, Spinner, usePolling, useToast } from "../../components/kit";
import { api, download } from "../../lib/api";
import { when } from "../../lib/format";

const RANGES = [
  { value: "today", label: "Today" },
  { value: "upcoming", label: "Upcoming" },
  { value: "recent", label: "Since yesterday" },
  { value: "custom", label: "Date range" },
  { value: "all", label: "All time" },
];
const STATUSES = [
  { value: "all", label: "All statuses" },
  { value: "open", label: "Open (not finished)" },
  { value: "scheduled", label: "Pre-booked" },
  { value: "waiting", label: "Needs driver" },
  { value: "assigned", label: "Driver en route" },
  { value: "in-progress", label: "On board" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
  { value: "no-show", label: "No show" },
];

export default function Bookings() {
  const { market } = useOutletContext();
  const toast = useToast();
  const [range, setRange] = useState("today");
  const [status, setStatus] = useState("all");
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [selected, setSelected] = useState(null);

  const params = { range, status, q: q || undefined, from: range === "custom" ? from : undefined, to: range === "custom" ? to : undefined, limit: 500 };
  const { data, loading, error, reload } = usePolling(() => api.bookings(params), [range, status, q, from, to], 20_000);
  const drivers = usePolling(() => api.drivers(), [], 30_000);

  async function exportCsv() {
    try {
      const qs = new URLSearchParams(Object.fromEntries(Object.entries({ from: range === "custom" ? from : "", to: range === "custom" ? to : "" }).filter(([, v]) => v)));
      await download(`/bookings/export.csv${qs.toString() ? `?${qs}` : ""}`, "bookings.csv");
    } catch (err) {
      toast(err.message, "red");
    }
  }

  return (
    <div className="k-page">
      <PageHeader
        title="Bookings"
        subtitle="Every booking is kept as a licensing record: who booked it, when, the driver and vehicle, and the fare quoted."
        actions={
          <>
            <Button variant="secondary" icon={Download} onClick={exportCsv}>
              Export CSV
            </Button>
            <Link to="/app/bookings/new" className="k-btn k-btn-primary">
              <Plus size={15} /> New booking
            </Link>
          </>
        }
      />
      <Card padded={false}>
        <div className="k-card-body k-row-wrap k-filters" style={{ borderBottom: "1px solid var(--k-border)" }}>
          <div className="k-row" style={{ flex: "1 1 220px" }}>
            <Search size={16} className="k-muted" />
            <Input placeholder="Search passenger, ref, address, phone" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <Select value={range} onChange={(e) => setRange(e.target.value)} options={RANGES} style={{ width: "auto" }} />
          <Select value={status} onChange={(e) => setStatus(e.target.value)} options={STATUSES} style={{ width: "auto" }} />
          {range === "custom" && (
            <>
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} style={{ width: "auto" }} aria-label="From" />
              <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} style={{ width: "auto" }} aria-label="To" />
            </>
          )}
        </div>
        <ErrorNotice error={error} onRetry={reload} />
        {loading && !data ? (
          <Spinner />
        ) : data?.length ? (
          <div className="k-table-wrap">
            <table className="k-table k-table-cards">
              <thead>
                <tr>
                  <th>Ref</th>
                  <th>Pick-up time</th>
                  <th>Passenger</th>
                  <th>Route</th>
                  <th>Vehicle</th>
                  <th>Driver</th>
                  <th>Status</th>
                  <th className="k-num">Fare</th>
                </tr>
              </thead>
              <tbody>
                {data.map((b) => (
                  <tr key={b.id} className="k-clickable" onClick={() => setSelected(b)}>
                    <td data-label="Ref" className="k-mono">
                      {b.id}
                    </td>
                    <td data-label="Pick-up">{b.asap ? `ASAP · ${when(b.pickupAt, market)}` : when(b.pickupAt, market)}</td>
                    <td data-label="Passenger">
                      <strong>{b.customer}</strong>
                      {b.accountName && <div className="k-muted k-small">{b.accountName}</div>}
                    </td>
                    <td data-label="Route" style={{ maxWidth: 320 }}>
                      <div className="k-ellipsis">{b.pickup}</div>
                      <div className="k-ellipsis k-muted">→ {b.dropoff}</div>
                    </td>
                    <td data-label="Vehicle">{b.vehicleType}</td>
                    <td data-label="Driver">{b.driver ? `${b.driverCallsign ? `${b.driverCallsign} · ` : ""}${b.driver}` : <span className="k-muted">—</span>}</td>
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
          <Empty title="No bookings match">Try another date range or status.</Empty>
        )}
      </Card>
      {selected && (
        <BookingDrawer
          booking={data?.find((b) => b.id === selected.id) || selected}
          market={market}
          drivers={drivers.data || []}
          onClose={() => setSelected(null)}
          onChanged={(b) => {
            if (b?.id) setSelected(b);
            reload();
          }}
        />
      )}
    </div>
  );
}
