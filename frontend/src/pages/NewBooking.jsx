import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Plus, Users, Users2, Zap } from "lucide-react";
import { Link, useOutletContext } from "react-router-dom";
import { AddressAutocomplete } from "../components/AddressAutocomplete";
import { PhoneInput } from "../components/PhoneInput";
import { RouteLine } from "../components/RouteLine";
import { RouteMap } from "../components/RouteMap";
import { ErrorNote, Loading, Stars, initials } from "../components/ui";
import { useCurrency } from "../context/CurrencyContext";
import { api } from "../lib/api";
import { validatePhone } from "../lib/phone";
import { useAsync } from "../lib/useAsync";
import { C, VEHICLE_TYPES } from "../theme";

const EMPTY = { customer: "", phone: "", pickup: "", dropoff: "", type: "Sedan", distanceKm: "" };

export default function NewBooking() {
  const { companyId, currency } = useOutletContext();
  const { currencies } = useCurrency();

  const [form, setForm] = useState(EMPTY);
  const [mode, setMode] = useState("auto");
  const [chosenDriver, setChosenDriver] = useState(null);
  const [fareCurrency, setFareCurrency] = useState(currency);
  const [fareAmount, setFareAmount] = useState("");
  const [estimate, setEstimate] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  // Places results for pickup / drop-off, once resolved to coordinates.
  const [pickupPlace, setPickupPlace] = useState(null);
  const [dropoffPlace, setDropoffPlace] = useState(null);

  /** The map reports real road distance; feed it into the tariff. */
  const handleRoute = useCallback((route) => {
    setForm((f) => ({ ...f, distanceKm: route ? String(route.distanceKm) : "" }));
  }, []);

  const {
    data: waitingDrivers,
    loading,
    error: driversError,
    reload,
  } = useAsync(() => api.drivers({ companyId, status: "waiting" }), [companyId, success]);

  // Keep the quote currency aligned with the dashboard until the user overrides it.
  useEffect(() => setFareCurrency(currency), [currency]);

  // Live tariff estimate as distance / vehicle / currency change.
  useEffect(() => {
    let cancelled = false;
    api
      .estimate({ distanceKm: form.distanceKm, vehicleType: form.type, currency: fareCurrency })
      .then((res) => !cancelled && setEstimate(res.fare))
      .catch(() => !cancelled && setEstimate(null));
    return () => {
      cancelled = true;
    };
  }, [form.distanceKm, form.type, fareCurrency]);

  async function submit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const booking = await api.createBooking(
        {
          companyId,
          customer: form.customer,
          phone: form.phone,
          pickup: form.pickup,
          dropoff: form.dropoff,
          vehicleType: form.type,
          distanceKm: form.distanceKm ? Number(form.distanceKm) : undefined,
          assignMode: mode === "manual" ? "manual" : "auto",
          driverId: mode === "manual" ? chosenDriver : undefined,
          fareAmount: fareAmount ? Number(fareAmount) : undefined,
          fareCurrency,
        },
        currency,
      );
      setSuccess(booking);
      setForm(EMPTY);
      setFareAmount("");
      setChosenDriver(null);
      setPickupPlace(null);
      setDropoffPlace(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (success) {
    return (
      <div className="panel" style={{ maxWidth: 560, margin: "0 auto" }}>
        <div className="success-block">
          <div className="success-route">
            <RouteLine w={420} h={160} dur="3s" />
          </div>
          <div className="success-icon">
            <CheckCircle2 size={28} color={C.green} />
          </div>
          <h3>Booking {success.id} created</h3>
          <p className="muted">
            {success.driver
              ? `Assigned to ${success.driver}. They've been notified.`
              : "No driver assigned yet — it's in the waiting queue."}
            {success.fare?.base > 0 && (
              <>
                {" "}
                Fare {success.fare.formatted}
                {success.quote.currency !== success.fare.currency && (
                  <> (quoted {success.quote.amount} {success.quote.currency})</>
                )}
                .
              </>
            )}
          </p>
          <div className="hero-actions" style={{ justifyContent: "center" }}>
            <button className="btn btn-primary" onClick={() => setSuccess(null)}>
              Create another
            </button>
            <Link className="btn btn-outline-dark" to="/app/bookings">
              View bookings
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="panel-row">
      <div className="panel panel-wide">
        <div className="panel-head">
          <h3>Booking details</h3>
        </div>

        <ErrorNote error={error} />

        <form className="form" onSubmit={submit}>
          <div className="form-grid-2">
            <div>
              <label className="label">Customer name</label>
              <div className="input-wrap">
                <Users size={16} />
                <input
                  className="input"
                  required
                  value={form.customer}
                  onChange={(e) => setForm({ ...form, customer: e.target.value })}
                  placeholder="Ayesha Farooq"
                />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="booking-phone">
                Phone
              </label>
              <PhoneInput
                id="booking-phone"
                required={false}
                placeholder="0321 1234567"
                value={form.phone}
                onChange={(v) => setForm({ ...form, phone: v })}
              />
            </div>
          </div>

          <div className="form-grid-2">
            <div>
              <label className="label" htmlFor="pickup">
                Pickup location
              </label>
              <AddressAutocomplete
                id="pickup"
                required
                pinColor={C.cyan}
                placeholder="DHA Phase 5"
                value={form.pickup}
                onChange={(v) => setForm((f) => ({ ...f, pickup: v }))}
                onSelect={setPickupPlace}
              />
            </div>
            <div>
              <label className="label" htmlFor="dropoff">
                Drop-off location
              </label>
              <AddressAutocomplete
                id="dropoff"
                required
                pinColor={C.coral}
                placeholder="Allama Iqbal Airport"
                value={form.dropoff}
                onChange={(v) => setForm((f) => ({ ...f, dropoff: v }))}
                onSelect={setDropoffPlace}
              />
            </div>
          </div>

          <label className="label">Route &amp; fare</label>
          <RouteMap
            origin={pickupPlace}
            destination={dropoffPlace}
            onRoute={handleRoute}
            fareLabel={fareAmount ? `${fareAmount} ${fareCurrency}` : estimate?.formatted}
          />

          <label className="label">Vehicle type</label>
          <div className="chip-row">
            {VEHICLE_TYPES.map((t) => (
              <button
                type="button"
                key={t}
                className={"chip" + (form.type === t ? " chip-active" : "")}
                onClick={() => setForm({ ...form, type: t })}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="form-grid-3">
            <div>
              <label className="label">Distance (km)</label>
              <div className="input-wrap">
                <input
                  className="input"
                  type="number"
                  min="0"
                  step="0.1"
                  value={form.distanceKm}
                  onChange={(e) => setForm({ ...form, distanceKm: e.target.value })}
                  placeholder="from map"
                />
              </div>
            </div>
            <div>
              <label className="label">Quote currency</label>
              <select
                className="select"
                style={{ width: "100%", padding: "12px" }}
                value={fareCurrency}
                onChange={(e) => setFareCurrency(e.target.value)}
              >
                {currencies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Fare ({fareCurrency})</label>
              <div className="input-wrap">
                <input
                  className="input"
                  type="number"
                  min="0"
                  step="0.01"
                  value={fareAmount}
                  onChange={(e) => setFareAmount(e.target.value)}
                  placeholder={estimate ? String(estimate.amount) : "auto"}
                />
              </div>
            </div>
          </div>
          {estimate && (
            <div className="rate-note">
              Tariff estimate: <strong>{estimate.formatted}</strong> ({estimate.base}{" "}
              {estimate.baseCurrency} stored). Leave the fare blank to use it.
            </div>
          )}

          <label className="label" style={{ marginTop: 18 }}>
            Driver assignment
          </label>
          <div className="assign-toggle">
            <button
              type="button"
              className={"assign-opt" + (mode === "auto" ? " assign-opt-active" : "")}
              onClick={() => setMode("auto")}
            >
              <Zap size={15} /> Auto-assign best waiting driver
            </button>
            <button
              type="button"
              className={"assign-opt" + (mode === "manual" ? " assign-opt-active" : "")}
              onClick={() => setMode("manual")}
            >
              <Users2 size={15} /> Choose driver manually
            </button>
          </div>

          {mode === "manual" && (
            <div className="driver-pick-grid">
              {(waitingDrivers ?? []).length === 0 && (
                <p className="muted">No drivers currently waiting.</p>
              )}
              {(waitingDrivers ?? []).map((d) => (
                <button
                  type="button"
                  key={d.id}
                  className={"driver-pick" + (chosenDriver === d.id ? " driver-pick-active" : "")}
                  onClick={() => setChosenDriver(d.id)}
                >
                  <div className="driver-pick-name">{d.name}</div>
                  <div className="driver-pick-sub">
                    {d.vehicle} · {d.plate} · {d.type}
                  </div>
                  <Stars rating={d.rating} />
                </button>
              ))}
            </div>
          )}

          <button
            className="btn btn-primary btn-lg"
            style={{ marginTop: 22 }}
            type="submit"
            disabled={
              submitting ||
              (mode === "manual" && !chosenDriver) ||
              !validatePhone(form.phone, { required: false }).ok
            }
          >
            <Plus size={16} /> {submitting ? "Creating…" : "Create booking"}
          </button>
        </form>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h3>Waiting drivers</h3>
        </div>
        <ErrorNote error={driversError} onRetry={reload} />
        {loading && <Loading label="Loading drivers…" />}
        <div className="mini-driver-list">
          {(waitingDrivers ?? []).map((d) => (
            <div className="mini-driver-row" key={d.id}>
              <div className="driver-avatar">{initials(d.name)}</div>
              <div style={{ flex: 1 }}>
                <div className="mini-top">
                  <span>{d.name}</span>
                </div>
                <div className="mini-sub">
                  {d.vehicle} · {d.plate}
                </div>
              </div>
              <Stars rating={d.rating} />
            </div>
          ))}
          {!loading && (waitingDrivers ?? []).length === 0 && (
            <p className="muted">All drivers are currently on trips or offline.</p>
          )}
        </div>
      </div>
    </div>
  );
}
