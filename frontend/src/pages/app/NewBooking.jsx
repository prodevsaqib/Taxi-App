import { CheckCircle2, Clock, Plane, Plus, Trash2, Zap } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useOutletContext } from "react-router-dom";
import { AddressAutocomplete } from "../../components/AddressAutocomplete";
import { Button, Card, Field, Input, Notice, PageHeader, Select, useToast } from "../../components/kit";
import { PhoneInput } from "../../components/PhoneInput";
import { RouteMap } from "../../components/RouteMap";
import { api } from "../../lib/api";
import { fromLocalInput, money, toLocalInput } from "../../lib/format";
import { validatePhone } from "../../lib/phone";

const POSTCODE = /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i;
const AIRPORT = /airport|heathrow|gatwick|stansted|luton|terminal/i;

const EMPTY = {
  customer: "",
  phone: "",
  email: "",
  pickup: "",
  dropoff: "",
  vias: [],
  when: "asap",
  pickupAt: "",
  vehicleType: "",
  passengers: 1,
  luggage: 0,
  extras: [],
  flightNumber: "",
  notes: "",
  accountId: "",
  paymentMethod: "cash",
  reference: "",
  assignMode: "auto",
  driverId: "",
  fareOverride: "",
};

export default function NewBooking() {
  const { company, market } = useOutletContext();
  const toast = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState({ ...EMPTY, vehicleType: market.vehicleTypes?.[0]?.id || "Saloon" });
  const [pickupPlace, setPickupPlace] = useState(null);
  const [dropoffPlace, setDropoffPlace] = useState(null);
  const [route, setRoute] = useState(null);
  const [quote, setQuote] = useState(null);
  const [settings, setSettings] = useState(null);
  const [accounts, setAccounts] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(null);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  useEffect(() => {
    api.settings().then(setSettings).catch(() => {});
    api.accounts().then((a) => setAccounts(a.filter((x) => x.active !== false))).catch(() => {});
    api.drivers({ status: "waiting" }).then(setDrivers).catch(() => {});
  }, [done]);

  const pickupIso = form.when === "later" ? fromLocalInput(form.pickupAt, market) : null;

  // Live quote from the operator's tariff.
  useEffect(() => {
    const t = setTimeout(() => {
      api
        .estimate({
          distanceKm: route?.distanceKm || "",
          vehicleType: form.vehicleType,
          pickup: form.pickup,
          dropoff: form.dropoff,
          pickupAt: pickupIso || "",
          extras: form.extras.join(","),
        })
        .then((r) => setQuote(r.quote))
        .catch(() => setQuote(null));
    }, 250);
    return () => clearTimeout(t);
  }, [route?.distanceKm, form.vehicleType, form.pickup, form.dropoff, pickupIso, form.extras]);

  const onRoute = useCallback((r) => setRoute(r), []);

  /** A full UK postcode typed without picking a suggestion still gets coordinates. */
  async function resolvePostcode(value, setPlace) {
    if (!POSTCODE.test(value.trim())) return;
    try {
      const pc = await api.postcode(value.trim());
      setPlace({ address: `${pc.postcode}${pc.district ? `, ${pc.district}` : ""}`, location: { lat: pc.lat, lng: pc.lng } });
    } catch {
      /* not a known postcode: keep the text */
    }
  }

  const account = accounts.find((a) => a.id === form.accountId);
  const extrasList = settings?.tariff?.extras || [];
  const showFlight = AIRPORT.test(form.pickup) || AIRPORT.test(form.dropoff) || form.flightNumber;
  const discount = account?.discountPercent ? quote?.total * (account.discountPercent / 100) : 0;
  const total = form.fareOverride ? Number(form.fareOverride) : quote ? quote.total - (discount || 0) : null;
  const phoneOk = validatePhone(form.phone, { required: false, country: market.country }).ok;
  const ready = form.customer.trim() && form.pickup.trim() && form.dropoff.trim() && phoneOk && (form.when === "asap" || form.pickupAt);

  async function submit(e) {
    e.preventDefault();
    if (!ready) return;
    setSaving(true);
    setError(null);
    try {
      const b = await api.createBooking({
        customer: form.customer,
        phone: form.phone,
        email: form.email,
        pickup: pickupPlace?.address || form.pickup,
        dropoff: dropoffPlace?.address || form.dropoff,
        vias: form.vias.filter(Boolean),
        pickupLocation: pickupPlace?.location || null,
        dropoffLocation: dropoffPlace?.location || null,
        pickupAt: pickupIso,
        vehicleType: form.vehicleType,
        distanceKm: route?.distanceKm,
        durationMin: route?.minutes,
        passengers: form.passengers,
        luggage: form.luggage,
        extras: form.extras,
        flightNumber: form.flightNumber,
        notes: form.notes,
        accountId: form.accountId || null,
        paymentMethod: form.accountId ? "account" : form.paymentMethod,
        reference: form.reference,
        assignMode: form.assignMode,
        driverId: form.driverId || null,
        fareAmount: form.fareOverride || undefined,
        source: "phone",
      });
      setDone(b);
      toast(`${b.id} booked${b.driver ? ` · ${b.driver} allocated` : ""}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  function again() {
    setDone(null);
    setForm({ ...EMPTY, vehicleType: form.vehicleType });
    setPickupPlace(null);
    setDropoffPlace(null);
    setRoute(null);
  }

  if (done) {
    return (
      <div className="k-page" style={{ maxWidth: 640 }}>
        <Card>
          <div className="k-stack" style={{ alignItems: "center", textAlign: "center", padding: "10px 0" }}>
            <CheckCircle2 size={44} color="#16a34a" />
            <h2>Booking {done.id} confirmed</h2>
            <p className="k-muted">
              {done.status === "scheduled"
                ? "Pre-booked. It will be released to dispatch automatically before pick-up."
                : done.driver
                  ? `${done.driver} (${done.vehicleReg}) has been allocated.`
                  : "No driver was free, so it is in the dispatch queue."}
              {done.passengerPhoneE164 ? " The passenger has been sent a confirmation text." : ""}
            </p>
            <div className="k-plan-price" style={{ fontSize: 28 }}>
              {done.fare?.formatted}
            </div>
            <div className="k-row-wrap" style={{ justifyContent: "center" }}>
              <Button icon={Plus} onClick={again}>
                Take another booking
              </Button>
              <Button variant="secondary" onClick={() => navigate("/app")}>
                Back to dispatch
              </Button>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <form className="k-page" onSubmit={submit}>
      <PageHeader title="New booking" subtitle="Take a phone or walk-in booking. Fares come from your tariff; you can override them." />
      {error && <Notice tone="red">{error}</Notice>}

      <div className="k-grid-2" style={{ alignItems: "start" }}>
        <div className="k-stack">
          <Card title="Journey">
            <div className="k-stack">
              <Field label="Pick-up" required hint="Address, place or full postcode">
                <AddressAutocomplete
                  id="pickup"
                  value={form.pickup}
                  onChange={(v) => {
                    set({ pickup: v });
                    setPickupPlace(null);
                  }}
                  onSelect={setPickupPlace}
                  placeholder="e.g. King's Cross or N1C 4QP"
                  pinColor="#16a34a"
                />
              </Field>
              {form.vias.map((v, i) => (
                <div className="k-row" key={i}>
                  <Field label={`Via ${i + 1}`} className="k-grow" >
                    <Input value={v} onChange={(e) => set({ vias: form.vias.map((x, j) => (j === i ? e.target.value : x)) })} placeholder="Stop on the way" />
                  </Field>
                  <button type="button" className="k-icon-btn" style={{ marginTop: 20 }} aria-label="Remove stop" onClick={() => set({ vias: form.vias.filter((_, j) => j !== i) })}>
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
              {form.vias.length < 3 && (
                <button type="button" className="k-link k-small" style={{ alignSelf: "flex-start" }} onClick={() => set({ vias: [...form.vias, ""] })}>
                  + Add a stop
                </button>
              )}
              <Field label="Destination" required>
                <AddressAutocomplete
                  id="dropoff"
                  value={form.dropoff}
                  onChange={(v) => {
                    set({ dropoff: v });
                    setDropoffPlace(null);
                  }}
                  onSelect={setDropoffPlace}
                  placeholder="e.g. Heathrow Terminal 5"
                  pinColor="#dc2626"
                />
              </Field>
              <div className="k-row-wrap k-small k-muted">
                {!pickupPlace && POSTCODE.test(form.pickup.trim()) && (
                  <button type="button" className="k-link" onClick={() => resolvePostcode(form.pickup, setPickupPlace)}>
                    Look up pick-up postcode
                  </button>
                )}
                {!dropoffPlace && POSTCODE.test(form.dropoff.trim()) && (
                  <button type="button" className="k-link" onClick={() => resolvePostcode(form.dropoff, setDropoffPlace)}>
                    Look up destination postcode
                  </button>
                )}
              </div>

              <Field label="When">
                <div className="k-seg" role="group">
                  <button type="button" aria-pressed={form.when === "asap"} onClick={() => set({ when: "asap" })}>
                    <Zap size={13} style={{ verticalAlign: -2 }} /> ASAP
                  </button>
                  <button type="button" aria-pressed={form.when === "later"} onClick={() => set({ when: "later", pickupAt: form.pickupAt || toLocalInput(new Date(Date.now() + 3600_000).toISOString(), market) })}>
                    <Clock size={13} style={{ verticalAlign: -2 }} /> Pre-book
                  </button>
                </div>
              </Field>
              {form.when === "later" && (
                <Field label={`Pick-up date and time (${market.timezone})`} required>
                  <Input type="datetime-local" value={form.pickupAt} min={toLocalInput(null, market)} onChange={(e) => set({ pickupAt: e.target.value })} />
                </Field>
              )}
              {showFlight && (
                <Field label="Flight number" hint="We track the flight so the driver arrives when it lands">
                  <div className="k-row">
                    <Plane size={16} className="k-muted" />
                    <Input value={form.flightNumber} onChange={(e) => set({ flightNumber: e.target.value.toUpperCase() })} placeholder="e.g. BA117" maxLength={8} />
                  </div>
                </Field>
              )}
            </div>
          </Card>

          <Card title="Passenger">
            <div className="k-form-grid">
              <Field label="Name" required>
                <Input value={form.customer} onChange={(e) => set({ customer: e.target.value })} placeholder="Passenger name" autoComplete="off" />
              </Field>
              <Field label="Mobile" hint="For booking and driver texts">
                <PhoneInput id="booking-phone" required={false} country={market.country} value={form.phone} onChange={(v) => set({ phone: v })} placeholder={market.country === "GB" ? "07911 123456" : ""} />
              </Field>
              <Field label="Passengers">
                <Input type="number" min={1} max={16} value={form.passengers} onChange={(e) => set({ passengers: e.target.value })} />
              </Field>
              <Field label="Bags">
                <Input type="number" min={0} max={20} value={form.luggage} onChange={(e) => set({ luggage: e.target.value })} />
              </Field>
              <Field label="Notes for the driver" className="k-span-2">
                <textarea className="k-input" value={form.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="e.g. Meet in arrivals with name board, wheelchair user" />
              </Field>
            </div>
          </Card>
        </div>

        <div className="k-stack">
          <Card title="Route" padded={false}>
            <div style={{ height: 240 }}>
              <RouteMap origin={pickupPlace} destination={dropoffPlace} onRoute={onRoute} fareLabel={total != null ? money(total, market) : undefined} />
            </div>
          </Card>

          <Card title="Vehicle and extras">
            <div className="k-stack">
              <div className="k-choice-grid">
                {(settings?.vehicleTypes || market.vehicleTypes || []).map((v) => (
                  <button type="button" key={v.id} className={`k-choice${form.vehicleType === v.id ? " k-choice-on" : ""}`} onClick={() => set({ vehicleType: v.id })}>
                    <strong>{v.id}</strong>
                    <span>
                      {v.seats} seats{v.accessible ? " · wheelchair" : ""}
                    </span>
                  </button>
                ))}
              </div>
              {extrasList.length > 0 && (
                <div className="k-row-wrap">
                  {extrasList.map((x) => (
                    <label key={x.id} className="k-check">
                      <input
                        type="checkbox"
                        checked={form.extras.includes(x.id)}
                        onChange={(e) => set({ extras: e.target.checked ? [...form.extras, x.id] : form.extras.filter((id) => id !== x.id) })}
                      />
                      {x.name} (+{money(x.amount, market)})
                    </label>
                  ))}
                </div>
              )}
            </div>
          </Card>

          <Card title="Payment and dispatch">
            <div className="k-form-grid">
              <Field label="Account customer">
                <Select
                  value={form.accountId}
                  onChange={(e) => set({ accountId: e.target.value })}
                  options={[{ value: "", label: "None (pays the driver)" }, ...accounts.map((a) => ({ value: a.id, label: `${a.name}${a.discountPercent ? ` (−${a.discountPercent}%)` : ""}` }))]}
                />
              </Field>
              {form.accountId ? (
                <Field label="Reference / PO" hint={account?.poRequired ? "Required by this account" : undefined}>
                  <Input value={form.reference} onChange={(e) => set({ reference: e.target.value })} />
                </Field>
              ) : (
                <Field label="Payment">
                  <Select value={form.paymentMethod} onChange={(e) => set({ paymentMethod: e.target.value })} options={[{ value: "cash", label: "Cash to driver" }, { value: "card", label: "Card (in car / link)" }]} />
                </Field>
              )}
              <Field label="Dispatch">
                <Select
                  value={form.assignMode}
                  onChange={(e) => set({ assignMode: e.target.value })}
                  options={[
                    { value: "auto", label: "Auto: nearest licensed driver" },
                    { value: "manual", label: "Choose a driver" },
                    { value: "none", label: "Hold in queue" },
                  ]}
                />
              </Field>
              {form.assignMode === "manual" && (
                <Field label="Driver">
                  <Select
                    value={form.driverId}
                    onChange={(e) => set({ driverId: e.target.value })}
                    options={[
                      { value: "", label: drivers.length ? "Pick a driver" : "No drivers available" },
                      ...drivers.filter((d) => d.complianceStatus?.ok !== false).map((d) => ({ value: d.id, label: `${d.callsign ? `${d.callsign} · ` : ""}${d.name} · ${d.type}` })),
                    ]}
                  />
                </Field>
              )}
            </div>
          </Card>

          <Card title="Fare">
            <div className="k-stack">
              {quote ? (
                <div className="k-fare-lines">
                  {quote.lines.map((l, i) => (
                    <div key={i}>
                      <span className="k-muted">{l.label}</span>
                      <span>{money(l.amount, market)}</span>
                    </div>
                  ))}
                  {discount > 0 && (
                    <div>
                      <span className="k-muted">Account discount ({account.discountPercent}%)</span>
                      <span>−{money(discount, market)}</span>
                    </div>
                  )}
                  <div className="k-fare-total">
                    <span>{form.fareOverride ? "Agreed price" : "Quoted fare"}</span>
                    <span>{money(total, market)}</span>
                  </div>
                  {!route && <span className="k-muted k-small">Pick both addresses from the list (or a postcode) to price by distance.</span>}
                </div>
              ) : (
                <span className="k-muted">Enter the journey to see the fare.</span>
              )}
              <Field label="Override price" hint="Leave empty to use the tariff">
                <Input type="number" min={0} step="0.5" value={form.fareOverride} onChange={(e) => set({ fareOverride: e.target.value })} placeholder={quote ? String(quote.total) : ""} />
              </Field>
              <Button type="submit" size="lg" className="k-btn-block" loading={saving} disabled={!ready}>
                {form.when === "later" ? "Confirm pre-booking" : "Book and dispatch"}
                {total != null ? ` · ${money(total, market)}` : ""}
              </Button>
              {company.subscription?.status === "trial_expired" && (
                <Notice tone="red">
                  Your trial has ended. <Link to="/app/billing">Choose a plan</Link> to take bookings.
                </Notice>
              )}
            </div>
          </Card>
        </div>
      </div>
    </form>
  );
}
