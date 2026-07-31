import { useState } from "react";
import { Car, MapPin, RefreshCw, Search } from "lucide-react";
import { useOutletContext } from "react-router-dom";
import { ErrorNote, Loading, timeOnly } from "../components/ui";
import { api } from "../lib/api";
import { useAsync } from "../lib/useAsync";
import { C, STATUS_META } from "../theme";

const COLUMNS = ["waiting", "assigned", "in-progress", "completed"];

/** What a card can be advanced to from each column. */
const NEXT_STATUS = {
  assigned: { status: "in-progress", label: "Start trip" },
  "in-progress": { status: "completed", label: "Complete" },
};

export default function BookingsBoard() {
  const { companyId, currency } = useOutletContext();
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(null);
  const [actionError, setActionError] = useState(null);

  const bookings = useAsync(
    () => api.bookings({ companyId, currency, range: "today", q: query || undefined }),
    [companyId, currency, query],
  );
  const drivers = useAsync(
    () => api.drivers({ companyId, status: "waiting" }),
    [companyId, bookings.data],
  );

  async function run(id, fn) {
    setBusy(id);
    setActionError(null);
    try {
      await fn();
      await bookings.reload();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusy(null);
    }
  }

  const assign = (bookingId, driverId) =>
    run(bookingId, () => api.assignBooking(bookingId, companyId, driverId, currency));

  const advance = (bookingId, status) =>
    run(bookingId, () => api.setBookingStatus(bookingId, companyId, status, currency));

  const list = bookings.data ?? [];

  return (
    <div>
      <div className="filter-bar">
        <div className="input-wrap input-wrap-inline">
          <Search size={15} />
          <input
            className="input"
            placeholder="Search today's bookings…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <button className="btn btn-outline-dark" style={{ borderColor: C.paperBorder, color: C.textOnLight }} onClick={bookings.reload}>
          <RefreshCw size={14} /> Refresh
        </button>
        <span className="muted small">
          Today's bookings · fares shown in {currency}
        </span>
      </div>

      <ErrorNote error={bookings.error || actionError} onRetry={bookings.reload} />
      {bookings.loading && !bookings.data && <Loading label="Loading board…" />}

      <div className="board">
        {COLUMNS.map((col) => {
          const cards = list.filter((b) => b.status === col);
          return (
            <div className="board-col" key={col}>
              <div className="board-col-head">
                <span style={{ color: STATUS_META[col].color }}>{STATUS_META[col].label}</span>
                <span className="board-count">{cards.length}</span>
              </div>
              <div className="board-col-body">
                {cards.map((b) => (
                  <div className="board-card" key={b.id}>
                    <div className="board-card-top">
                      <span className="mono">{b.id}</span>
                      <span className="muted small">{timeOnly(b.createdAt)}</span>
                    </div>
                    <div className="board-card-name">{b.customer}</div>
                    <div className="board-card-route">
                      <MapPin size={11} color={C.cyan} /> {b.pickup}
                      <br />
                      <MapPin size={11} color={C.coral} /> {b.dropoff}
                    </div>
                    {b.driver && (
                      <div className="board-card-driver">
                        <Car size={12} /> {b.driver}
                      </div>
                    )}
                    {b.fare.base > 0 && (
                      <div className="board-card-fare">
                        {b.fare.formatted}
                        {b.quote.currency !== b.fare.currency && (
                          <span className="muted small">
                            {" "}
                            · quoted {b.quote.currency}
                          </span>
                        )}
                      </div>
                    )}

                    {col === "waiting" && (
                      <select
                        className="mini-select"
                        value=""
                        disabled={busy === b.id}
                        onChange={(e) => e.target.value && assign(b.id, e.target.value)}
                      >
                        <option value="" disabled>
                          {busy === b.id ? "Assigning…" : "Assign driver…"}
                        </option>
                        {(drivers.data ?? []).map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name} · {d.type}
                          </option>
                        ))}
                      </select>
                    )}

                    {NEXT_STATUS[col] && (
                      <button
                        className="btn btn-primary"
                        style={{ width: "100%", marginTop: 8, padding: "7px 10px", fontSize: 12 }}
                        disabled={busy === b.id}
                        onClick={() => advance(b.id, NEXT_STATUS[col].status)}
                      >
                        {busy === b.id ? "Saving…" : NEXT_STATUS[col].label}
                      </button>
                    )}
                  </div>
                ))}
                {cards.length === 0 && <div className="board-empty">Nothing here</div>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
