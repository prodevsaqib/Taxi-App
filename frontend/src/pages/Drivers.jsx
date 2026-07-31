import { useState } from "react";
import { KeyRound, Phone, Search } from "lucide-react";
import { useOutletContext } from "react-router-dom";
import { Badge, Empty, ErrorNote, Loading, Stars, initials } from "../components/ui";
import { api } from "../lib/api";
import { useAsync } from "../lib/useAsync";
import { VEHICLE_TYPES } from "../theme";

const DRIVER_STATUSES = [
  ["waiting", "Waiting"],
  ["on-trip", "On trip"],
  ["offline", "Offline"],
];

export default function Drivers() {
  const { companyId } = useOutletContext();
  const [status, setStatus] = useState("all");
  const [type, setType] = useState("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("rating");
  const [busy, setBusy] = useState(null);
  const [actionError, setActionError] = useState(null);
  // Which driver's PIN form is open, and the digits typed into it.
  const [pinFor, setPinFor] = useState(null);
  const [pinDraft, setPinDraft] = useState("");

  const { data, loading, error, reload } = useAsync(
    () => api.drivers({ companyId, status, type, q: query || undefined, sort }),
    [companyId, status, type, query, sort],
  );

  /** Dispatchers flip drivers between waiting and offline from this board. */
  async function toggleAvailability(driver) {
    setBusy(driver.id);
    setActionError(null);
    try {
      await api.updateDriver(driver.id, companyId, {
        status: driver.status === "offline" ? "waiting" : "offline",
      });
      await reload();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusy(null);
    }
  }

  /** Sets the PIN the driver uses to sign in to the driver portal. */
  async function savePin(driver) {
    if (!/^\d{4}$/.test(pinDraft)) {
      setActionError("PIN must be exactly 4 digits");
      return;
    }
    setBusy(driver.id);
    setActionError(null);
    try {
      await api.setDriverPin(driver.id, companyId, pinDraft);
      setPinFor(null);
      setPinDraft("");
      await reload();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusy(null);
    }
  }

  const drivers = data ?? [];

  return (
    <div>
      <div className="filter-bar">
        <div className="input-wrap input-wrap-inline">
          <Search size={15} />
          <input
            className="input"
            placeholder="Search driver name…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <select className="select" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">All statuses</option>
          {DRIVER_STATUSES.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <select className="select" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="all">All vehicle types</option>
          {VEHICLE_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <select className="select" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="rating">Sort by rating</option>
          <option value="trips">Sort by trips</option>
        </select>
        <span className="muted small">{drivers.length} drivers</span>
      </div>

      <ErrorNote error={error || actionError} onRetry={error ? reload : undefined} />
      {loading && !data && <Loading label="Loading drivers…" />}

      <div className="driver-grid">
        {drivers.map((d) => (
          <div className="driver-card" key={d.id}>
            <div className="driver-card-top">
              <div className="driver-avatar driver-avatar-lg">{initials(d.name)}</div>
              <Badge status={d.status} />
            </div>
            <div className="driver-card-name">{d.name}</div>
            <div className="muted small">
              {d.vehicle} · {d.plate} · {d.type}
            </div>
            <div className="driver-card-row">
              <Stars rating={d.rating} />
              <span className="muted small">{d.trips} trips</span>
            </div>
            <div className="driver-card-row">
              <span className="muted small">
                <Phone size={12} /> {d.phone}
              </span>
            </div>
            <div className="driver-card-actions">
              {d.status !== "on-trip" && (
                <button
                  className="btn btn-outline-dark"
                  style={{
                    flex: 1,
                    borderColor: "var(--paper-border)",
                    color: "var(--text-light)",
                  }}
                  disabled={busy === d.id}
                  onClick={() => toggleAvailability(d)}
                >
                  {busy === d.id
                    ? "Saving…"
                    : d.status === "offline"
                      ? "Bring online"
                      : "Take offline"}
                </button>
              )}
              <button
                className="btn btn-outline-dark"
                style={{ borderColor: "var(--paper-border)", color: "var(--slate-light)" }}
                title={d.hasPin ? "Reset driver app PIN" : "Set a driver app PIN"}
                onClick={() => {
                  setPinFor(pinFor === d.id ? null : d.id);
                  setPinDraft("");
                  setActionError(null);
                }}
              >
                <KeyRound size={14} /> {d.hasPin ? "PIN" : "Set PIN"}
              </button>
            </div>

            {pinFor === d.id && (
              <div className="pin-reset-row">
                <input
                  className="select mono"
                  style={{ width: 92, textAlign: "center", letterSpacing: 3 }}
                  inputMode="numeric"
                  maxLength={4}
                  autoFocus
                  placeholder="0000"
                  value={pinDraft}
                  onChange={(e) => setPinDraft(e.target.value.replace(/\D/g, "").slice(0, 4))}
                  onKeyDown={(e) => e.key === "Enter" && savePin(d)}
                />
                <button
                  className="btn btn-primary"
                  style={{ padding: "8px 14px", fontSize: 12.5 }}
                  disabled={busy === d.id || pinDraft.length !== 4}
                  onClick={() => savePin(d)}
                >
                  {busy === d.id ? "Saving…" : "Save"}
                </button>
              </div>
            )}
          </div>
        ))}
        {!loading && drivers.length === 0 && <Empty>No drivers match these filters.</Empty>}
      </div>
    </div>
  );
}
