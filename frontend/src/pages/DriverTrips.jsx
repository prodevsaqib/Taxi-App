import { useCallback, useState } from "react";
import { Car, CheckCircle2, LogOut, MapPin, Navigation, Phone } from "lucide-react";
import { Navigate, useNavigate } from "react-router-dom";
import { CurrencyPicker } from "../components/CurrencyPicker";
import { Badge, ErrorNote, Loading, formatWhen, initials } from "../components/ui";
import { useCurrency } from "../context/CurrencyContext";
import { useDriverAuth } from "../context/DriverAuthContext";
import { api } from "../lib/api";
import { useAsync } from "../lib/useAsync";
import { C } from "../theme";

/** What the driver's button does next, per trip status. */
const NEXT_ACTION = {
  assigned: { status: "in-progress", label: "Start trip" },
  "in-progress": { status: "completed", label: "Complete trip" },
};

export default function DriverTrips() {
  const { driver, company, driverId, companyId, logout, updateDriver } = useDriverAuth();
  const { currency } = useCurrency();
  const navigate = useNavigate();

  const [busy, setBusy] = useState(null);
  const [actionError, setActionError] = useState(null);

  const load = useCallback(
    () => api.driverTrips({ driverId, companyId, currency }),
    [driverId, companyId, currency],
  );
  const { data, loading, error, reload } = useAsync(load, [driverId, companyId, currency]);

  if (!driver) return <Navigate to="/driver/login" replace />;

  const current = data?.driver ?? driver;
  const online = current.status !== "offline";
  const onTrip = current.status === "on-trip";

  async function toggleOnline() {
    setBusy("availability");
    setActionError(null);
    try {
      const updated = await api.driverAvailability(driverId, companyId, !online);
      updateDriver(updated);
      await reload();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusy(null);
    }
  }

  async function advance(trip) {
    const next = NEXT_ACTION[trip.status];
    if (!next) return;
    setBusy(trip.id);
    setActionError(null);
    try {
      await api.driverTripStatus(trip.id, driverId, companyId, next.status, currency);
      const me = await api.driverMe({ driverId, companyId });
      updateDriver(me);
      await reload();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusy(null);
    }
  }

  function handleLogout() {
    logout();
    navigate("/");
  }

  return (
    <div className="driver-shell">
      <header className="driver-topbar">
        <div className="brand brand-on-ink">
          <Car size={19} /> FleetLine
        </div>
        <button className="icon-btn driver-logout" onClick={handleLogout} aria-label="Sign out">
          <LogOut size={16} />
        </button>
      </header>

      <div className="driver-body">
        <section className="driver-card-me">
          <div className="driver-avatar driver-avatar-lg">{initials(current.name)}</div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="driver-me-name">{current.name}</div>
            <div className="muted small">
              {current.vehicle} · {current.plate}
              {company?.name && <> · {company.name}</>}
            </div>
          </div>
          <Badge status={current.status} />
        </section>

        <section className="driver-toggle-row">
          <div>
            <div className="driver-toggle-title">{online ? "You're online" : "You're offline"}</div>
            <div className="muted small">
              {onTrip
                ? "On a trip — finish it to change availability."
                : online
                  ? "You can be assigned new bookings."
                  : "You won't be assigned new bookings."}
            </div>
          </div>
          <button
            className={"btn " + (online ? "btn-outline-dark" : "btn-primary")}
            style={
              online ? { borderColor: C.paperBorder, color: C.textOnLight } : undefined
            }
            disabled={busy === "availability" || onTrip}
            onClick={toggleOnline}
          >
            {busy === "availability" ? "Saving…" : online ? "Go offline" : "Go online"}
          </button>
        </section>

        <div className="driver-currency-row">
          <span className="muted small">Show fares in</span>
          <CurrencyPicker />
        </div>

        <ErrorNote error={error || actionError} onRetry={reload} />
        {loading && !data && <Loading label="Loading your trips…" />}

        {data && (
          <>
            <h3 className="driver-section-title">
              Current trips
              {data.active.length > 0 && <span className="driver-count">{data.active.length}</span>}
            </h3>

            {data.active.length === 0 && (
              <div className="driver-empty">
                <Navigation size={20} />
                <div>
                  <strong>No trips assigned right now</strong>
                  <p className="muted small">
                    {online
                      ? "Sit tight — dispatch will assign your next ride."
                      : "Go online to start receiving rides."}
                  </p>
                </div>
              </div>
            )}

            {data.active.map((trip) => (
              <article className="trip-card" key={trip.id}>
                <div className="trip-card-top">
                  <span className="mono muted small">{trip.id}</span>
                  <Badge status={trip.status} />
                </div>

                <div className="trip-route">
                  <div className="trip-stop">
                    <MapPin size={14} color={C.cyan} />
                    <div>
                      <div className="trip-stop-label">Pickup</div>
                      <div className="trip-stop-value">{trip.pickup}</div>
                    </div>
                  </div>
                  <div className="trip-stop">
                    <MapPin size={14} color={C.coral} />
                    <div>
                      <div className="trip-stop-label">Drop-off</div>
                      <div className="trip-stop-value">{trip.dropoff}</div>
                    </div>
                  </div>
                </div>

                <div className="trip-meta">
                  <div>
                    <div className="trip-stop-label">Passenger</div>
                    <div className="trip-stop-value">{trip.customer}</div>
                  </div>
                  {trip.phone && (
                    <a className="trip-call" href={`tel:${trip.phone.replace(/\s/g, "")}`}>
                      <Phone size={13} /> {trip.phone}
                    </a>
                  )}
                  <div className="trip-fare">
                    <div className="trip-stop-label">Fare</div>
                    <div className="trip-fare-value">{trip.fare.formatted}</div>
                  </div>
                </div>

                {NEXT_ACTION[trip.status] && (
                  <button
                    className="btn btn-primary btn-lg"
                    style={{ width: "100%", marginTop: 14 }}
                    disabled={busy === trip.id}
                    onClick={() => advance(trip)}
                  >
                    {busy === trip.id ? "Saving…" : NEXT_ACTION[trip.status].label}
                  </button>
                )}
              </article>
            ))}

            {data.history.length > 0 && (
              <>
                <h3 className="driver-section-title">
                  Recent
                  <span className="driver-count">{data.completedCount} completed</span>
                </h3>
                <div className="panel" style={{ padding: 0, overflow: "hidden" }}>
                  {data.history.slice(0, 12).map((trip) => (
                    <div className="trip-history-row" key={trip.id}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="trip-history-route">
                          {trip.pickup} → {trip.dropoff}
                        </div>
                        <div className="muted small">{formatWhen(trip.createdAt)}</div>
                      </div>
                      <div className="trip-history-fare mono">{trip.fare.formatted}</div>
                      {trip.status === "completed" ? (
                        <CheckCircle2 size={15} color={C.green} />
                      ) : (
                        <Badge status={trip.status} />
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
