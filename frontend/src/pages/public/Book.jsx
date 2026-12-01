import { Car, Clock, Phone, ShieldCheck, Zap } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AddressAutocomplete } from "../../components/AddressAutocomplete";
import { Button, Card, Field, Input, Notice, Spinner } from "../../components/kit";
import { PhoneInput } from "../../components/PhoneInput";
import { RouteMap } from "../../components/RouteMap";
import { api } from "../../lib/api";
import { fromLocalInput, money, toLocalInput } from "../../lib/format";
import { setMapsRegion } from "../../lib/googleMaps";
import { validatePhone } from "../../lib/phone";

/** An operator's public, white-labelled booking page: /book/:slug */
export default function Book() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const [op, setOp] = useState(null);
  const [error, setError] = useState(null);
  const [form, setForm] = useState({ pickup: "", dropoff: "", when: "asap", pickupAt: "", vehicleType: "", passengers: 1, luggage: 0, extras: [], customer: "", phone: "", email: "", notes: "", flightNumber: "", acceptTerms: false });
  const [pickupPlace, setPickupPlace] = useState(null);
  const [dropoffPlace, setDropoffPlace] = useState(null);
  const [route, setRoute] = useState(null);
  const [quote, setQuote] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .operator(slug)
      .then((o) => {
        setOp(o);
        setMapsRegion(o.market.mapsRegion);
        setForm((f) => ({ ...f, vehicleType: o.vehicleTypes[0]?.id }));
        document.title = `Book a taxi · ${o.name}`;
      })
      .catch((e) => setError(e.message));
  }, [slug]);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const market = op?.market;
  const pickupIso = form.when === "later" && market ? fromLocalInput(form.pickupAt, market) : null;

  useEffect(() => {
    if (!op || !route) return setQuote(null);
    const t = setTimeout(() => {
      api
        .publicQuote(slug, { distanceKm: route.distanceKm, vehicleType: form.vehicleType, pickup: form.pickup, dropoff: form.dropoff, pickupAt: pickupIso, extras: form.extras })
        .then(setQuote)
        .catch(() => setQuote(null));
    }, 200);
    return () => clearTimeout(t);
  }, [op, slug, route, form.vehicleType, form.pickup, form.dropoff, pickupIso, form.extras]);

  const onRoute = useCallback((r) => setRoute(r), []);

  if (error && !op) {
    return (
      <div className="k-public k-book">
        <div className="k-legal" style={{ textAlign: "center" }}>
          <h1>Booking page not found</h1>
          <p>{error}</p>
        </div>
      </div>
    );
  }
  if (!op) return <Spinner />;

  const phoneOk = validatePhone(form.phone, { required: true, country: market.country }).ok;
  const ready = pickupPlace && dropoffPlace && quote && form.customer && phoneOk && form.acceptTerms && (form.when === "asap" || form.pickupAt);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api.publicBook(slug, {
        customer: form.customer,
        phone: form.phone,
        email: form.email,
        pickup: pickupPlace.address,
        dropoff: dropoffPlace.address,
        pickupLocation: pickupPlace.location,
        dropoffLocation: dropoffPlace.location,
        pickupAt: pickupIso,
        vehicleType: form.vehicleType,
        distanceKm: route?.distanceKm,
        passengers: form.passengers,
        luggage: form.luggage,
        extras: form.extras,
        notes: form.notes,
        flightNumber: form.flightNumber,
        acceptTerms: form.acceptTerms,
      });
      navigate(`/track/${res.trackToken}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="k-public k-book" style={{ "--op-primary": op.primaryColor }}>
      <header className="k-book-head">
        <div className="k-book-head-inner">
          <span className="k-avatar" style={{ width: 44, height: 44, background: "rgba(255,255,255,.18)" }}>
            {op.logoUrl ? <img src={op.logoUrl} alt="" /> : <Car size={20} />}
          </span>
          <div style={{ flex: 1 }}>
            <h1 style={{ fontSize: 22, color: "#fff" }}>{op.name}</h1>
            {op.intro && <p style={{ opacity: 0.85, fontSize: 13.5 }}>{op.intro}</p>}
          </div>
          {op.supportPhone && (
            <a href={`tel:${op.supportPhone}`} className="k-btn k-btn-sm" style={{ background: "rgba(255,255,255,.16)", color: "#fff" }}>
              <Phone size={14} /> Call
            </a>
          )}
        </div>
      </header>
      <form className="k-book-body" onSubmit={submit}>
        <Card title="Where to?">
          <div className="k-stack">
            <Field label="Pick-up">
              <AddressAutocomplete id="b-pickup" value={form.pickup} onChange={(v) => set({ pickup: v })} onSelect={setPickupPlace} placeholder="Street, place or postcode" pinColor="#16a34a" />
            </Field>
            <Field label="Destination">
              <AddressAutocomplete id="b-dropoff" value={form.dropoff} onChange={(v) => set({ dropoff: v })} onSelect={setDropoffPlace} placeholder="Where are you going?" pinColor="#dc2626" />
            </Field>
            <div className="k-seg" role="group">
              <button type="button" aria-pressed={form.when === "asap"} onClick={() => set({ when: "asap" })}>
                <Zap size={13} style={{ verticalAlign: -2 }} /> Now
              </button>
              <button type="button" aria-pressed={form.when === "later"} onClick={() => set({ when: "later", pickupAt: form.pickupAt || toLocalInput(new Date(Date.now() + 2 * 3600_000).toISOString(), market) })}>
                <Clock size={13} style={{ verticalAlign: -2 }} /> Later
              </button>
            </div>
            {form.when === "later" && (
              <Field label="Pick-up date and time">
                <Input type="datetime-local" value={form.pickupAt} min={toLocalInput(null, market)} onChange={(e) => set({ pickupAt: e.target.value })} />
              </Field>
            )}
            {pickupPlace && dropoffPlace && (
              <div style={{ height: 200, borderRadius: 10, overflow: "hidden" }}>
                <RouteMap origin={pickupPlace} destination={dropoffPlace} onRoute={onRoute} />
              </div>
            )}
            {!(pickupPlace && dropoffPlace) && <p className="k-muted k-small">Choose both addresses from the suggestions to see your price.</p>}
          </div>
        </Card>

        <Card title="Choose your car">
          <div className="k-stack">
            <div className="k-choice-grid">
              {op.vehicleTypes.map((v) => (
                <button type="button" key={v.id} className={`k-choice${form.vehicleType === v.id ? " k-choice-on" : ""}`} onClick={() => set({ vehicleType: v.id })}>
                  <strong>{v.id}</strong>
                  <span>
                    Up to {v.seats}
                    {v.accessible ? " · wheelchair" : ""}
                  </span>
                </button>
              ))}
            </div>
            {op.extras.length > 0 && (
              <div className="k-row-wrap">
                {op.extras.map((x) => (
                  <label key={x.id} className="k-check">
                    <input type="checkbox" checked={form.extras.includes(x.id)} onChange={(e) => set({ extras: e.target.checked ? [...form.extras, x.id] : form.extras.filter((i) => i !== x.id) })} />
                    {x.name} (+{money(x.amount, market)})
                  </label>
                ))}
              </div>
            )}
          </div>
        </Card>

        <Card title="Your details">
          <div className="k-form-grid">
            <Field label="Name" required>
              <Input autoComplete="name" value={form.customer} onChange={(e) => set({ customer: e.target.value })} />
            </Field>
            <Field label="Mobile" required hint="We text your driver's details">
              <PhoneInput id="b-phone" country={market.country} value={form.phone} onChange={(v) => set({ phone: v })} />
            </Field>
            <Field label="Email (optional)">
              <Input type="email" autoComplete="email" value={form.email} onChange={(e) => set({ email: e.target.value })} />
            </Field>
            <Field label="Passengers">
              <Input type="number" min={1} max={16} value={form.passengers} onChange={(e) => set({ passengers: e.target.value })} />
            </Field>
            <Field label="Flight number (airport pick-ups)">
              <Input value={form.flightNumber} onChange={(e) => set({ flightNumber: e.target.value.toUpperCase() })} placeholder="e.g. BA117" />
            </Field>
            <Field label="Bags">
              <Input type="number" min={0} max={20} value={form.luggage} onChange={(e) => set({ luggage: e.target.value })} />
            </Field>
            <Field label="Note for the driver" className="k-span-2">
              <Input value={form.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="e.g. house number, child seat needed" />
            </Field>
          </div>
        </Card>

        <Card>
          <div className="k-stack">
            {quote ? (
              <div className="k-fare-lines">
                {quote.lines.map((l, i) => (
                  <div key={i}>
                    <span className="k-muted">{l.label}</span>
                    <span>{money(l.amount, market)}</span>
                  </div>
                ))}
                <div className="k-fare-total">
                  <span>Your price</span>
                  <span>{money(quote.total, market)}</span>
                </div>
              </div>
            ) : (
              <p className="k-muted">Your price appears once both addresses are chosen.</p>
            )}
            <label className="k-check k-small">
              <input type="checkbox" checked={form.acceptTerms} onChange={(e) => set({ acceptTerms: e.target.checked })} />
              <span>
                I agree to {op.name}'s booking terms. My details are used to arrange this journey and are handled under their privacy notice
                {op.privacyEmail ? ` (contact ${op.privacyEmail})` : ""}.
              </span>
            </label>
            {error && <Notice tone="red">{error}</Notice>}
            <Button type="submit" size="lg" loading={busy} disabled={!ready}>
              {form.when === "later" ? "Book for later" : "Book now"}
              {quote ? ` · ${money(quote.total, market)}` : ""}
            </Button>
            <p className="k-muted k-small k-row">
              <ShieldCheck size={14} /> Pay the driver by cash or card.
              {op.licence && ` Licensed by ${op.licence.authority}, operator licence ${op.licence.number}.`}
            </p>
          </div>
        </Card>
        <p className="k-muted k-small" style={{ textAlign: "center" }}>
          Powered by <Link to="/">FleetLine</Link>
        </p>
      </form>
    </div>
  );
}
