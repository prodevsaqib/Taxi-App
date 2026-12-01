import { AlertTriangle, Briefcase, Clock, Luggage, Plane, Plus, Search, Users } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { BookingDrawer } from "../../components/BookingDrawer";
import { Empty, ErrorNotice, Pill, Spinner, Tabs, usePolling } from "../../components/kit";
import { DRIVER_COLORS, JOB_COLORS, LiveMap } from "../../components/LiveMap";
import { api } from "../../lib/api";
import { driverStatusKey, money, relative, when } from "../../lib/format";

const QUEUE_TONE = { waiting: "red", scheduled: "violet", assigned: "amber", arrived: "blue", "in-progress": "teal", completed: "green", cancelled: "gray", "no-show": "gray" };

function JobCard({ b, market, selected, onClick }) {
  const late = b.status === "waiting" && new Date(b.pickupAt) < new Date(Date.now() - 5 * 60_000);
  return (
    <button className={`k-job k-tone-${QUEUE_TONE[b.status]}${selected ? " k-job-on" : ""}`} onClick={onClick}>
      <div className="k-job-top">
        <span className="k-job-time">{b.asap ? "ASAP" : when(b.pickupAt, market).replace(/^Today /, "")}</span>
        <span className="k-row">
          {late && <AlertTriangle size={14} color="#dc2626" aria-label="Late" />}
          <Pill status={b.status} />
        </span>
      </div>
      <div className="k-job-route">
        <i className="k-pin-a" />
        <span className="k-ellipsis">{b.pickup}</span>
        <i className="k-pin-b" />
        <span className="k-ellipsis">{b.dropoff}</span>
      </div>
      <div className="k-job-meta">
        <span>
          <strong style={{ color: "#0f172a" }}>{b.customer}</strong>
        </span>
        <span>{b.vehicleType}</span>
        <span>
          <Users size={12} />
          {b.passengers || 1}
        </span>
        {b.luggage > 0 && (
          <span>
            <Luggage size={12} />
            {b.luggage}
          </span>
        )}
        {b.flightNumber && (
          <span>
            <Plane size={12} />
            {b.flightNumber}
          </span>
        )}
        {b.accountName && (
          <span>
            <Briefcase size={12} />
            {b.accountName}
          </span>
        )}
        <span style={{ marginLeft: "auto", fontWeight: 700, color: "#0f172a" }}>{b.fare?.formatted || money(b.quoteAmount, market)}</span>
      </div>
      {b.driver && (
        <div className="k-job-meta">
          <span>
            {b.driverCallsign && <span className="k-callsign" style={{ padding: "1px 5px", fontSize: 11 }}>{b.driverCallsign}</span>} {b.driver} · {b.vehicleReg}
          </span>
        </div>
      )}
    </button>
  );
}

function DriverRow({ d, onClick, highlight }) {
  const comp = d.complianceStatus?.status;
  return (
    <button className="k-driver-row" onClick={onClick} style={highlight ? { background: "#e6f4f2" } : undefined}>
      <span className="k-callsign">{d.callsign || "—"}</span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span className="k-ellipsis" style={{ display: "block", fontWeight: 600 }}>
          {d.name}
        </span>
        <span className="k-muted k-small k-ellipsis" style={{ display: "block" }}>
          {d.type} · {d.plate || d.vehicle || "No vehicle"}
          {d.onlineSince && d.status === "waiting" ? ` · free ${relative(d.onlineSince).replace(" ago", "")}` : ""}
        </span>
      </span>
      {comp === "blocked" ? <Pill status="blocked" /> : comp === "expiring" ? <Pill status="expiring" /> : <Pill status={driverStatusKey(d.status)} />}
    </button>
  );
}

export default function Dispatch() {
  const { market } = useOutletContext();
  const [tab, setTab] = useState("queue");
  const [pane, setPane] = useState("jobs");
  const [q, setQ] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [selectedDriverId, setSelectedDriverId] = useState(null);

  const bookings = usePolling(() => api.bookings({ range: "today", limit: 400 }), [], 10_000);
  const upcoming = usePolling(() => api.bookings({ status: "scheduled", range: "upcoming", limit: 200 }), [], 30_000);
  const drivers = usePolling(() => api.drivers({ sort: "rating" }), [], 10_000);

  const all = useMemo(() => {
    const map = new Map();
    for (const b of [...(bookings.data || []), ...(upcoming.data || [])]) map.set(b.id, b);
    return [...map.values()];
  }, [bookings.data, upcoming.data]);

  const groups = useMemo(() => {
    const soon = Date.now() + 2 * 3600_000;
    const by = (fn) => all.filter(fn);
    return {
      queue: by((b) => b.status === "waiting" || (b.status === "scheduled" && new Date(b.pickupAt).getTime() < soon)).sort((a, b) => new Date(a.pickupAt) - new Date(b.pickupAt)),
      active: by((b) => ["assigned", "arrived", "in-progress"].includes(b.status)).sort((a, b) => new Date(a.pickupAt) - new Date(b.pickupAt)),
      prebooked: by((b) => b.status === "scheduled").sort((a, b) => new Date(a.pickupAt) - new Date(b.pickupAt)),
      done: by((b) => ["completed", "cancelled", "no-show"].includes(b.status)).sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)),
    };
  }, [all]);

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    const rows = groups[tab] || [];
    return term ? rows.filter((b) => `${b.id} ${b.customer} ${b.pickup} ${b.dropoff} ${b.phone || ""} ${b.driver || ""}`.toLowerCase().includes(term)) : rows;
  }, [groups, tab, q]);

  const driverList = drivers.data || [];
  const available = driverList.filter((d) => d.status === "waiting" && d.complianceStatus?.ok !== false);
  const onJob = driverList.filter((d) => d.status === "on-trip");
  const offline = driverList.filter((d) => d.status === "offline" || (d.status === "waiting" && d.complianceStatus?.ok === false));
  const blockedCount = driverList.filter((d) => d.complianceStatus?.status === "blocked").length;

  const selected = all.find((b) => b.id === selectedId) || null;
  const mapJobs = useMemo(() => all.filter((b) => ["waiting", "assigned", "arrived", "in-progress"].includes(b.status) || (b.status === "scheduled" && new Date(b.pickupAt) < Date.now() + 2 * 3600_000)), [all]);

  const refresh = useCallback(() => {
    bookings.reload();
    upcoming.reload();
    drivers.reload();
  }, [bookings, upcoming, drivers]);

  const onSelectJob = useCallback((b) => setSelectedId(b.id), []);
  const onSelectDriver = useCallback((d) => setSelectedDriverId(d.id), []);

  const chips = [
    { label: "Needs driver", value: groups.queue.filter((b) => b.status === "waiting").length, tone: "var(--k-red)", tab: "queue" },
    { label: "Pre-booked (2h)", value: groups.queue.filter((b) => b.status === "scheduled").length, tone: "var(--k-violet)", tab: "queue" },
    { label: "Live jobs", value: groups.active.length, tone: "var(--k-amber)", tab: "active" },
    { label: "Available", value: available.length, tone: "var(--k-green)" },
    { label: "On job", value: onJob.length, tone: "var(--k-amber)" },
    { label: "Licence blocked", value: blockedCount, tone: blockedCount ? "var(--k-red)" : undefined },
  ];

  return (
    <div className="k-console">
      <div className="k-console-stats">
        {chips.map((c) => (
          <button key={c.label} className="k-stat-chip" style={{ "--tone": c.tone, cursor: c.tab ? "pointer" : "default" }} onClick={() => c.tab && setTab(c.tab)}>
            <b>{c.value}</b> {c.label}
          </button>
        ))}
        <Link to="/app/bookings/new" className="k-btn k-btn-accent k-btn-sm" style={{ marginLeft: "auto" }}>
          <Plus size={15} /> Book a job
        </Link>
      </div>

      <div className="k-seg k-mobile-switch" role="group" aria-label="Show">
        {[
          ["jobs", `Jobs (${groups.queue.length + groups.active.length})`],
          ["map", "Map"],
          ["drivers", `Drivers (${available.length}/${driverList.length})`],
        ].map(([v, l]) => (
          <button key={v} aria-pressed={pane === v} onClick={() => setPane(v)} style={{ flex: 1 }}>
            {l}
          </button>
        ))}
      </div>

      <ErrorNotice error={bookings.error || drivers.error} onRetry={refresh} />

      <div className="k-console-panes">
        <section className={`k-pane${pane !== "jobs" ? " k-pane-hidden" : ""}`} aria-label="Jobs">
          <div className="k-pane-head">
            <h3>Jobs</h3>
            <div className="k-row" style={{ flex: 1, maxWidth: 200 }}>
              <Search size={15} className="k-muted" />
              <input className="k-input" style={{ minHeight: 32, padding: "5px 8px" }} placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
          </div>
          <Tabs
            value={tab}
            onChange={setTab}
            tabs={[
              { value: "queue", label: "Queue", count: groups.queue.length },
              { value: "active", label: "Live", count: groups.active.length },
              { value: "prebooked", label: "Pre-booked", count: groups.prebooked.length },
              { value: "done", label: "Done", count: groups.done.length },
            ]}
          />
          <div className="k-pane-scroll">
            {bookings.loading && !bookings.data ? (
              <Spinner />
            ) : list.length ? (
              list.map((b) => <JobCard key={b.id} b={b} market={market} selected={b.id === selectedId} onClick={() => setSelectedId(b.id)} />)
            ) : (
              <Empty icon={Clock} title={tab === "queue" ? "Queue is clear" : "Nothing here"}>
                {tab === "queue" ? "New and soon-due jobs that need a driver appear here." : "Jobs will show here as they move."}
              </Empty>
            )}
          </div>
        </section>

        <section className={`k-pane k-map-pane${pane !== "map" ? " k-pane-hidden" : ""}`} aria-label="Live map">
          <LiveMap
            drivers={driverList}
            jobs={mapJobs}
            country={market.country}
            selectedJobId={selectedId}
            selectedDriverId={selectedDriverId}
            onSelectJob={onSelectJob}
            onSelectDriver={onSelectDriver}
          />
          <div className="k-map-legend">
            <span>
              <i className="k-dot" style={{ background: DRIVER_COLORS.waiting }} /> Available
            </span>
            <span>
              <i className="k-dot" style={{ background: DRIVER_COLORS["on-trip"] }} /> On job
            </span>
            <span>
              <i className="k-dot" style={{ background: JOB_COLORS.waiting }} /> Needs driver
            </span>
            <span>
              <i className="k-dot" style={{ background: JOB_COLORS.scheduled }} /> Pre-booked
            </span>
          </div>
        </section>

        <section className={`k-pane${pane !== "drivers" ? " k-pane-hidden" : ""}`} aria-label="Drivers">
          <div className="k-pane-head" style={{ paddingBottom: 8 }}>
            <h3>Drivers</h3>
            <Link className="k-link k-small" to="/app/drivers">
              Manage
            </Link>
          </div>
          <div className="k-pane-scroll">
            {drivers.loading && !drivers.data ? (
              <Spinner />
            ) : (
              [
                ["Available", available],
                ["On a job", onJob],
                ["Offline / not cleared", offline],
              ].map(([label, rows]) => (
                <div key={label}>
                  <div className="k-nav-group" style={{ color: "#64748b", background: "#f8fafc", padding: "8px 12px" }}>
                    {label} · {rows.length}
                  </div>
                  {rows.map((d) => (
                    <DriverRow
                      key={d.id}
                      d={d}
                      highlight={d.id === selectedDriverId}
                      onClick={() => {
                        setSelectedDriverId(d.id);
                        if (d.currentBookingId) setSelectedId(d.currentBookingId);
                      }}
                    />
                  ))}
                </div>
              ))
            )}
            {!driverList.length && !drivers.loading && (
              <Empty title="No drivers yet" action={<Link to="/app/drivers/new" className="k-btn k-btn-primary k-btn-sm">Add a driver</Link>} />
            )}
          </div>
        </section>
      </div>

      {selected && (
        <BookingDrawer
          booking={selected}
          market={market}
          drivers={driverList}
          onClose={() => setSelectedId(null)}
          onChanged={() => refresh()}
        />
      )}
    </div>
  );
}
