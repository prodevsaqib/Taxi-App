import { Car, CheckCircle2, Clock, MapPin, Phone } from "lucide-react";
import { useParams } from "react-router-dom";
import { Card, Notice, Pill, Spinner, usePolling } from "../../components/kit";
import { LiveMap } from "../../components/LiveMap";
import { api } from "../../lib/api";
import { when } from "../../lib/format";

const COPY = {
  scheduled: ["Booked", "We'll allocate a driver before your pick-up time."],
  waiting: ["Finding your driver", "Your booking is with our dispatch team."],
  assigned: ["Driver on the way", "Look out for your car."],
  arrived: ["Your driver is outside", "Please make your way to the car."],
  "in-progress": ["On your way", "Enjoy the journey."],
  completed: ["Journey complete", "Thanks for travelling with us."],
  cancelled: ["Cancelled", "This booking has been cancelled."],
  "no-show": ["Missed pick-up", "The driver could not find you. Please call us."],
};

/** Passenger's live view of their booking, from the link in their confirmation. */
export default function Track() {
  const { token } = useParams();
  const { data, error } = usePolling(() => api.track(token), [token], 15_000);

  if (error && !data) {
    return (
      <div className="k-public k-book">
        <div className="k-legal" style={{ textAlign: "center" }}>
          <h1>Link expired</h1>
          <p>{error}</p>
        </div>
      </div>
    );
  }
  if (!data) return <Spinner />;
  const { operator: op, booking: b } = data;
  const [title, sub] = COPY[b.status] || [b.status, ""];
  const driverMarker = b.driverLocation ? [{ id: "d", name: b.driver?.name || "Driver", callsign: "🚕", status: "on-trip", location: b.driverLocation }] : [];
  const jobMarker = b.pickupLocation ? [{ id: b.id, status: b.status === "scheduled" ? "scheduled" : "waiting", pickupLocation: b.pickupLocation, customer: "Pick-up", pickup: b.pickup }] : [];

  return (
    <div className="k-public k-book" style={{ "--op-primary": op.primaryColor }}>
      <header className="k-book-head">
        <div className="k-book-head-inner">
          <span className="k-avatar" style={{ width: 40, height: 40, background: "rgba(255,255,255,.18)" }}>
            {op.logoUrl ? <img src={op.logoUrl} alt="" /> : <Car size={18} />}
          </span>
          <h1 style={{ fontSize: 20, color: "#fff", flex: 1 }}>{op.name}</h1>
          {op.supportPhone && (
            <a href={`tel:${op.supportPhone}`} className="k-btn k-btn-sm" style={{ background: "rgba(255,255,255,.16)", color: "#fff" }}>
              <Phone size={14} /> Call
            </a>
          )}
        </div>
      </header>
      <div className="k-book-body">
        <Card>
          <div className="k-stack" style={{ alignItems: "center", textAlign: "center" }}>
            {b.status === "completed" ? <CheckCircle2 size={38} color="#16a34a" /> : <Clock size={38} color={op.primaryColor} />}
            <h2>{title}</h2>
            <p className="k-muted">{sub}</p>
            <Pill status={b.status} />
          </div>
        </Card>
        {b.driver && (
          <Card title="Your driver">
            <dl className="k-dl">
              <dt>Driver</dt>
              <dd>{b.driver.name}</dd>
              <dt>Car</dt>
              <dd>{[b.driver.colour, b.driver.vehicle].filter(Boolean).join(" ")}</dd>
              <dt>Registration</dt>
              <dd className="k-mono" style={{ fontSize: 16, fontWeight: 700 }}>
                {b.driver.reg}
              </dd>
              {b.driver.badge && (
                <>
                  <dt>PHV badge</dt>
                  <dd className="k-mono">{b.driver.badge}</dd>
                </>
              )}
            </dl>
            <Notice tone="blue" title="Check before you get in">
              Only get into a car whose registration matches. Licensed private hire cars cannot pick up passengers without a booking.
            </Notice>
          </Card>
        )}
        {(driverMarker.length > 0 || jobMarker.length > 0) && ["scheduled", "waiting", "assigned", "arrived"].includes(b.status) && (
          <Card padded={false}>
            <div style={{ height: 260 }}>
              <LiveMap drivers={driverMarker} jobs={jobMarker} country={op.market.country} />
            </div>
          </Card>
        )}
        <Card title={`Booking ${b.id}`}>
          <dl className="k-dl">
            <dt>
              <MapPin size={13} /> From
            </dt>
            <dd>{b.pickup}</dd>
            <dt>
              <MapPin size={13} /> To
            </dt>
            <dd>{b.dropoff}</dd>
            <dt>Pick-up</dt>
            <dd>{when(b.pickupAt, op.market)}</dd>
            <dt>Vehicle</dt>
            <dd>{b.vehicleType}</dd>
            <dt>Price</dt>
            <dd>{b.fare}</dd>
          </dl>
        </Card>
        <p className="k-muted k-small" style={{ textAlign: "center" }}>
          This page updates by itself. Keep it open or reopen the link from your text.
        </p>
      </div>
    </div>
  );
}
