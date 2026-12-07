import { Car, CheckCircle2, LogOut, MapPin, Navigation, Phone, Power, UserX, Users, XCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { Button, Card, Empty, Field, Input, Notice, Pill, Spinner, ToastProvider, usePolling, useToast } from "../../components/kit";
import { AuthShell, SidePoints } from "../../components/AuthShell";
import { useDriverAuth } from "../../context/DriverAuthContext";
import { api } from "../../lib/api";
import { when } from "../../lib/format";

const DEFAULT_MARKET = { currency: "GBP", locale: "en-GB", timezone: "Europe/London", distanceUnit: "mi" };

export function DriverLogin() {
  const { login, driver } = useDriverAuth();
  const navigate = useNavigate();
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  if (driver) return <Navigate to="/driver" replace />;

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(phone, pin);
      navigate("/driver", { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      side={<SidePoints title="Your jobs, on your phone." points={["See each job as soon as it is allocated", "Navigate to the pick-up in one tap", "Call the passenger and mark arrived, on board and complete", "Get licence reminders before anything expires"]} />}
      tagline="The FleetLine driver app. Your operator gives you your PIN."
    >
      <form className="k-auth-card" onSubmit={submit}>
        <div>
          <span className="k-pill k-tone-amber" style={{ marginBottom: 10 }}>
            <Car size={13} /> Driver app
          </span>
          <h1>Driver sign in</h1>
          <p className="k-muted">Use the mobile number your operator registered and your PIN.</p>
        </div>
        {error && <Notice tone="red">{error}</Notice>}
        <Field label="Mobile number">
          <Input type="tel" inputMode="tel" autoComplete="tel" autoFocus value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="07911 123456" />
        </Field>
        <Field label="PIN">
          <Input type="password" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} placeholder="4 to 6 digits" style={{ letterSpacing: pin ? 8 : 0 }} />
        </Field>
        <Button type="submit" size="lg" loading={busy} disabled={!phone || pin.length < 4}>
          Sign in
        </Button>
        <p className="k-muted k-small">Forgot your PIN? Ask your operator to reset it.</p>
        <p className="k-muted k-small">
          Office staff? <Link to="/login">Sign in to the dashboard</Link>
        </p>
      </form>
    </AuthShell>
  );
}

function directionsUrl(b, stage) {
  const target = stage === "pickup" ? b.pickupLocation || b.pickup : b.dropoffLocation || b.dropoff;
  const dest = typeof target === "string" ? encodeURIComponent(target) : `${target.lat},${target.lng}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${dest}&travelmode=driving`;
}

function ActiveJob({ b, market, onAction, busy }) {
  const toPickup = ["assigned", "arrived"].includes(b.status);
  return (
    <Card>
      <div className="k-stack">
        <div className="k-between">
          <div>
            <div className="k-muted k-small">
              {b.id} · {b.asap ? "ASAP" : when(b.pickupAt, market)}
            </div>
            <h2 style={{ fontSize: 20 }}>{b.customer}</h2>
          </div>
          <Pill status={b.status} />
        </div>
        <div className="k-job-route" style={{ fontSize: 15 }}>
          <i className="k-pin-a" />
          <span>{b.pickup}</span>
          {b.vias?.length > 0 && <i style={{ background: "#94a3b8" }} />}
          {b.vias?.length > 0 && <span>Via {b.vias.join(", ")}</span>}
          <i className="k-pin-b" />
          <span>{b.dropoff}</span>
        </div>
        <div className="k-row-wrap k-muted">
          <span className="k-row">
            <Users size={14} /> {b.passengers || 1}
          </span>
          <span>{b.vehicleType}</span>
          {b.flightNumber && <span>Flight {b.flightNumber}</span>}
          <span>
            {b.paymentMethod === "account" ? `Account: ${b.accountName}` : b.paymentMethod === "card" ? "Card" : "Cash"} · <strong style={{ color: "#0f172a" }}>{b.fare?.formatted}</strong>
          </span>
        </div>
        {b.notes && <Notice tone="amber">{b.notes}</Notice>}
        <div className="k-grid-2">
          <a className="k-btn k-btn-secondary k-big-btn" href={directionsUrl(b, toPickup ? "pickup" : "dropoff")} target="_blank" rel="noreferrer">
            <Navigation size={18} /> Navigate
          </a>
          {b.phone && (
            <a className="k-btn k-btn-secondary k-big-btn" href={`tel:${b.passengerPhoneE164 || b.phone}`}>
              <Phone size={18} /> Call passenger
            </a>
          )}
        </div>
        {b.status === "assigned" && (
          <>
            <Button className="k-big-btn" icon={MapPin} loading={busy === "arrived"} onClick={() => onAction("arrived")}>
              I've arrived
            </Button>
            <Button variant="ghost" icon={XCircle} loading={busy === "waiting"} onClick={() => onAction("waiting")}>
              Can't do this job
            </Button>
          </>
        )}
        {b.status === "arrived" && (
          <div className="k-grid-2">
            <Button className="k-big-btn" icon={Users} loading={busy === "in-progress"} onClick={() => onAction("in-progress")}>
              Passenger on board
            </Button>
            <Button className="k-big-btn" variant="danger" icon={UserX} loading={busy === "no-show"} onClick={() => onAction("no-show")}>
              No show
            </Button>
          </div>
        )}
        {b.status === "in-progress" && (
          <Button className="k-big-btn" icon={CheckCircle2} loading={busy === "completed"} onClick={() => onAction("completed")}>
            Complete job · {b.fare?.formatted}
          </Button>
        )}
      </div>
    </Card>
  );
}

function DriverHome() {
  const { driver, company, logout, updateDriver } = useDriverAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const market = company?.market || DEFAULT_MARKET;
  const trips = usePolling(() => api.driverTrips(), [], 8_000);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const watchId = useRef(null);
  const lastSent = useRef(0);

  const me = trips.data?.driver || driver;
  const online = me?.status === "waiting" || me?.status === "on-trip";

  // Share location while online, at most every 20 seconds.
  useEffect(() => {
    if (!online || !navigator.geolocation) return undefined;
    watchId.current = navigator.geolocation.watchPosition(
      (pos) => {
        if (Date.now() - lastSent.current < 20_000) return;
        lastSent.current = Date.now();
        api.driverLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude, heading: pos.coords.heading, speed: pos.coords.speed }).catch(() => {});
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 15_000, timeout: 20_000 },
    );
    return () => navigator.geolocation.clearWatch(watchId.current);
  }, [online]);

  if (!driver) return <Navigate to="/driver/login" replace />;

  async function toggle() {
    setError(null);
    setBusy("toggle");
    try {
      const d = await api.driverAvailability(!online);
      updateDriver(d);
      trips.reload();
      toast(d.status === "waiting" ? "You're online" : "You're offline");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  }

  async function action(b, status) {
    setBusy(status);
    setError(null);
    try {
      await api.driverTripStatus(b.id, status);
      trips.reload();
      toast(status === "waiting" ? "Job handed back to dispatch" : "Updated");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  }

  const blocked = me?.complianceStatus?.ok === false;
  return (
    <div className="k-public k-driver-app">
      <div className="k-driver-top">
        <span className="k-brand-mark">
          <Car size={17} />
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <strong className="k-ellipsis" style={{ display: "block" }}>
            {me?.callsign ? `${me.callsign} · ` : ""}
            {me?.name}
          </strong>
          <span className="k-small" style={{ color: "#94a3b8" }}>
            {company?.name}
          </span>
        </div>
        <button
          className="k-icon-btn"
          style={{ color: "#fff" }}
          aria-label="Sign out"
          onClick={() => {
            logout();
            navigate("/driver/login");
          }}
        >
          <LogOut size={19} />
        </button>
      </div>

      <div className={`k-online-switch${online ? " on" : ""}`}>
        <div>
          <div style={{ fontSize: 20, fontWeight: 700 }}>{me?.status === "on-trip" ? "On a job" : online ? "Online" : "Offline"}</div>
          <div style={{ opacity: 0.85, fontSize: 13 }}>{online ? "You can receive jobs" : "Go online to receive jobs"}</div>
        </div>
        <Button variant="secondary" icon={Power} loading={busy === "toggle"} disabled={me?.status === "on-trip" || (blocked && !online)} onClick={toggle}>
          {online ? "Go offline" : "Go online"}
        </Button>
      </div>

      <div className="k-stack" style={{ padding: "0 14px 30px" }}>
        {blocked && (
          <Notice tone="red" title="You can't take jobs right now">
            {me.complianceStatus.issues.map((i) => i.message).join(". ")}. Send your updated documents to your operator.
          </Notice>
        )}
        {!blocked && me?.complianceStatus?.status === "expiring" && <Notice tone="amber">{me.complianceStatus.issues.map((i) => i.message).join(". ")}</Notice>}
        {error && <Notice tone="red">{error}</Notice>}

        {trips.loading && !trips.data ? (
          <Spinner />
        ) : trips.data?.active?.length ? (
          trips.data.active.map((b) => <ActiveJob key={b.id} b={b} market={market} busy={busy} onAction={(s) => action(b, s)} />)
        ) : (
          <Card>
            <Empty icon={Car} title={online ? "Waiting for a job" : "No current job"}>
              {online ? "Jobs appear here as soon as dispatch allocates them." : "Go online when you're ready to work."}
            </Empty>
          </Card>
        )}

        <Card title={`Recent jobs · ${trips.data?.completedCount ?? 0} completed`} padded={false}>
          {(trips.data?.history || []).slice(0, 15).map((b) => (
            <div key={b.id} className="k-between" style={{ padding: "10px 14px", borderBottom: "1px solid var(--k-border)" }}>
              <div className="k-ellipsis">
                <div className="k-small k-muted">{when(b.pickupAt, market)}</div>
                <div className="k-ellipsis">
                  {b.pickup} → {b.dropoff}
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div className="k-strong">{b.fare?.formatted}</div>
                <Pill status={b.status} />
              </div>
            </div>
          ))}
          {!trips.data?.history?.length && <Empty title="No past jobs yet" />}
        </Card>
      </div>
    </div>
  );
}

export function DriverApp() {
  return (
    <ToastProvider>
      <DriverHome />
    </ToastProvider>
  );
}
