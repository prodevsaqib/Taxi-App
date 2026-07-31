import { CheckCircle2, ChevronRight, Navigation, Plus, TrendingUp, Users2 } from "lucide-react";
import { Link, useOutletContext } from "react-router-dom";
import { MiniRoute, RouteLine } from "../components/RouteLine";
import { Badge, ErrorNote, Loading, StatCard } from "../components/ui";
import { api } from "../lib/api";
import { useAsync } from "../lib/useAsync";
import { C } from "../theme";

export default function Overview() {
  const { companyId, currency } = useOutletContext();
  const { data, loading, error, reload } = useAsync(
    () => api.overview({ companyId, currency }),
    [companyId, currency],
  );

  if (loading && !data) return <Loading label="Loading dashboard…" />;

  return (
    <div>
      <ErrorNote error={error} onRetry={reload} />
      {!data ? null : (
        <>
          <div className="stat-grid">
            <StatCard
              icon={Navigation}
              label="Active rides"
              value={data.activeRides}
              sub="live"
              accent={C.amber}
            />
            <StatCard
              icon={Users2}
              label="Drivers waiting"
              value={data.driversWaiting}
              sub={`/ ${data.driversTotal} total`}
              accent={C.cyan}
            />
            <StatCard
              icon={TrendingUp}
              label="Today's revenue"
              value={data.revenueToday.formatted}
              sub={currency}
              accent={C.green}
            />
            <StatCard
              icon={CheckCircle2}
              label="Completed today"
              value={data.completedToday}
              sub={`${data.bookingsToday} booked`}
              accent={C.slateOnDark}
            />
          </div>

          <div className="panel-row">
            <div className="panel panel-wide">
              <div className="panel-head">
                <h3>Recent activity</h3>
                <Link className="link-btn" to="/app/bookings">
                  View all <ChevronRight size={14} />
                </Link>
              </div>
              <div className="mini-list">
                {data.recent.map((b) => (
                  <div className="mini-row" key={b.id}>
                    <div className="mini-route">
                      <MiniRoute />
                    </div>
                    <div className="mini-main">
                      <div className="mini-top">
                        <span className="mono">{b.id}</span>
                        <span>{b.customer}</span>
                      </div>
                      <div className="mini-sub">
                        {b.pickup} → {b.dropoff}
                      </div>
                    </div>
                    <div className="mini-driver">{b.driver || "Unassigned"}</div>
                    <div className="mini-fare">{b.fare.formatted}</div>
                    <Badge status={b.status} />
                  </div>
                ))}
                {data.recent.length === 0 && (
                  <div className="board-empty">No bookings yet — take your first one.</div>
                )}
              </div>
            </div>

            <div className="panel">
              <div className="panel-head">
                <h3>Quick dispatch</h3>
              </div>
              <p className="muted" style={{ marginBottom: 16 }}>
                Take a new booking and assign it — manually or automatically.
              </p>
              <Link className="btn btn-primary" style={{ width: "100%" }} to="/app/bookings/new">
                <Plus size={16} /> New booking
              </Link>
              <div className="quick-fact">
                <RouteLine w={280} h={90} dur="3.5s" />
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
