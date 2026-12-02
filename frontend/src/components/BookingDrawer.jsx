import { Ban, CheckCircle2, Clock, MapPin, Plane, Phone, UserCheck, Users, Wand2 } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { distance, money, relative, when } from "../lib/format";
import { Button, Drawer, Input, Notice, Pill, Select, useToast } from "./kit";

const NEXT = {
  scheduled: [{ status: "waiting", label: "Release to dispatch now", icon: Clock }],
  assigned: [{ status: "arrived", label: "Driver arrived", icon: MapPin }],
  arrived: [
    { status: "in-progress", label: "Passenger on board", icon: Users },
    { status: "no-show", label: "No show", icon: Ban, variant: "danger" },
  ],
  "in-progress": [{ status: "completed", label: "Complete job", icon: CheckCircle2 }],
};

/** Everything dispatch can see and do with one booking. */
export function BookingDrawer({ booking, market, drivers = [], onClose, onChanged }) {
  const toast = useToast();
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const [driverId, setDriverId] = useState("");
  const [cancelReason, setCancelReason] = useState("");
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [flight, setFlight] = useState(null);

  useEffect(() => {
    setDriverId("");
    setError(null);
    setConfirmCancel(false);
    setFlight(null);
    if (booking?.flightNumber) {
      api
        .flight(booking.flightNumber, booking.pickupAt?.slice(0, 10))
        .then(setFlight)
        .catch(() => setFlight(null));
    }
  }, [booking?.id, booking?.flightNumber, booking?.pickupAt]);

  if (!booking) return null;
  const b = booking;
  const open = ["scheduled", "waiting", "assigned", "arrived", "in-progress"].includes(b.status);
  const canAllocate = ["scheduled", "waiting", "assigned"].includes(b.status);
  const eligible = drivers.filter((d) => d.complianceStatus?.ok !== false && !d.suspended && d.status !== "offline");

  async function run(label, fn, success) {
    setBusy(label);
    setError(null);
    try {
      const updated = await fn();
      toast(success);
      onChanged?.(updated);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title={`${b.id} · ${b.customer}`}
      subtitle={`${b.asap ? "ASAP" : "Pre-booked"} · ${when(b.pickupAt, market)} · booked ${relative(b.createdAt)} via ${b.source || "dispatcher"}`}
      footer={
        open && (
          <>
            {confirmCancel ? (
              <>
                <Input placeholder="Reason (optional)" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} style={{ flex: 1, minWidth: 160 }} />
                <Button variant="ghost" onClick={() => setConfirmCancel(false)}>
                  Keep booking
                </Button>
                <Button
                  variant="danger"
                  loading={busy === "cancel"}
                  onClick={() => run("cancel", () => api.setBookingStatus(b.id, "cancelled", cancelReason), `${b.id} cancelled`)}
                >
                  Cancel booking
                </Button>
              </>
            ) : (
              <>
                <Button variant="danger" icon={Ban} onClick={() => setConfirmCancel(true)}>
                  Cancel
                </Button>
                {(NEXT[b.status] || []).map((n) => (
                  <Button
                    key={n.status}
                    variant={n.variant || "primary"}
                    icon={n.icon}
                    loading={busy === n.status}
                    onClick={() => run(n.status, () => api.setBookingStatus(b.id, n.status), `${b.id}: ${n.label.toLowerCase()}`)}
                  >
                    {n.label}
                  </Button>
                ))}
              </>
            )}
          </>
        )
      }
    >
      <div className="k-row-wrap">
        <Pill status={b.status} />
        <Pill tone="gray" dot={false}>
          {b.vehicleType}
        </Pill>
        {b.accountName && (
          <Pill tone="violet" dot={false}>
            Account: {b.accountName}
          </Pill>
        )}
        <Pill tone={b.paymentMethod === "card" ? "blue" : "gray"} dot={false}>
          {b.paymentMethod === "account" ? "On account" : b.paymentMethod === "card" ? "Card" : "Cash"}
        </Pill>
      </div>

      {error && <Notice tone="red">{error}</Notice>}

      {canAllocate && (
        <div className="k-card" style={{ padding: 14 }}>
          <div className="k-section-title" style={{ marginBottom: 8 }}>
            {b.driver ? "Reallocate" : "Allocate a driver"}
          </div>
          <div className="k-row-wrap">
            <Select
              value={driverId}
              onChange={(e) => setDriverId(e.target.value)}
              style={{ flex: 1, minWidth: 180 }}
              options={[
                { value: "", label: "Best available (nearest, licensed)" },
                ...eligible.map((d) => ({
                  value: d.id,
                  label: `${d.callsign ? `${d.callsign} · ` : ""}${d.name} · ${d.type}${d.status === "on-trip" ? " (on a job)" : ""}`,
                })),
              ]}
            />
            <Button
              icon={driverId ? UserCheck : Wand2}
              loading={busy === "assign"}
              onClick={() => run("assign", () => api.assignBooking(b.id, driverId || undefined, true), "Driver allocated")}
            >
              {driverId ? "Allocate" : "Auto allocate"}
            </Button>
          </div>
        </div>
      )}

      <dl className="k-dl">
        <dt>Pick-up</dt>
        <dd>{b.pickup}</dd>
        {b.vias?.length > 0 && (
          <>
            <dt>Via</dt>
            <dd>{b.vias.join(" → ")}</dd>
          </>
        )}
        <dt>Destination</dt>
        <dd>{b.dropoff}</dd>
        <dt>Pick-up time</dt>
        <dd>{when(b.pickupAt, market)}</dd>
        <dt>Passenger</dt>
        <dd>
          {b.customer}
          {b.phone && (
            <a className="k-link" href={`tel:${b.passengerPhoneE164 || b.phone}`} style={{ marginLeft: 8 }}>
              <Phone size={13} style={{ verticalAlign: -2 }} /> {b.phone}
            </a>
          )}
        </dd>
        <dt>Passengers / bags</dt>
        <dd>
          {b.passengers || 1} / {b.luggage || 0}
        </dd>
        {b.flightNumber && (
          <>
            <dt>Flight</dt>
            <dd>
              <Plane size={13} style={{ verticalAlign: -2 }} /> {b.flightNumber}
              {flight?.tracked && ` · ${flight.status}${flight.estimatedArrival ? ` · lands ${when(flight.estimatedArrival, market)}` : ""}${flight.terminal ? ` · T${flight.terminal}` : ""}`}
              {flight && !flight.tracked && <span className="k-muted k-small"> (not tracked)</span>}
            </dd>
          </>
        )}
        {b.notes && (
          <>
            <dt>Notes</dt>
            <dd>{b.notes}</dd>
          </>
        )}
        {b.reference && (
          <>
            <dt>Reference / PO</dt>
            <dd>{b.reference}</dd>
          </>
        )}
        <dt>Distance</dt>
        <dd>{distance(b.distanceKm, market)}</dd>
      </dl>

      {b.driver && (
        <div className="k-card" style={{ padding: 14 }}>
          <div className="k-section-title" style={{ marginBottom: 8 }}>
            Driver & vehicle (booking record)
          </div>
          <dl className="k-dl">
            <dt>Driver</dt>
            <dd>
              {b.driverCallsign && <span className="k-callsign" style={{ marginRight: 6 }}>{b.driverCallsign}</span>}
              {b.driver}
            </dd>
            {b.driverBadge && (
              <>
                <dt>PHV badge</dt>
                <dd className="k-mono">{b.driverBadge}</dd>
              </>
            )}
            <dt>Vehicle</dt>
            <dd>{[b.vehicleColour, b.vehicleDescription].filter(Boolean).join(" ") || "—"}</dd>
            <dt>Registration</dt>
            <dd className="k-mono">{b.vehicleReg || "—"}</dd>
            {b.vehiclePlate && (
              <>
                <dt>PHV plate</dt>
                <dd className="k-mono">{b.vehiclePlate}</dd>
              </>
            )}
          </dl>
        </div>
      )}

      <div>
        <div className="k-section-title" style={{ marginBottom: 8 }}>
          Fare
        </div>
        <div className="k-fare-lines">
          {(b.fareLines || []).map((l, i) => (
            <div key={i}>
              <span className="k-muted">{l.label}</span>
              <span>{money(l.amount, market)}</span>
            </div>
          ))}
          {b.fareOverridden && (
            <div>
              <span className="k-muted">Price set by dispatcher</span>
              <span />
            </div>
          )}
          <div className="k-fare-total">
            <span>Total{b.tax ? ` (incl. ${b.tax.name} ${money(b.tax.amount, market)})` : ""}</span>
            <span>{b.fare?.formatted || money(b.quoteAmount, market)}</span>
          </div>
        </div>
      </div>

      {b.history?.length > 0 && (
        <div>
          <div className="k-section-title" style={{ marginBottom: 8 }}>
            History
          </div>
          <ol className="k-timeline">
            {[...b.history].reverse().map((h, i) => (
              <li key={i}>
                <div>
                  <strong style={{ textTransform: "capitalize" }}>{h.status.replace("-", " ")}</strong>
                  {h.note && <span className="k-muted"> · {h.note}</span>}
                  <div className="k-muted k-small">{when(h.at, market)}</div>
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}

    </Drawer>
  );
}
