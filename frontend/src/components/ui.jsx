import { AlertCircle, CircleDot, Star } from "lucide-react";
import { C, STATUS_META } from "../theme";

export function Badge({ status }) {
  const m = STATUS_META[status] || STATUS_META.offline;
  return (
    <span className="badge" style={{ color: m.color, background: m.bg }}>
      <CircleDot size={9} style={{ marginRight: 5 }} />
      {m.label}
    </span>
  );
}

export function StatCard({ icon: Icon, label, value, sub, accent }) {
  return (
    <div className="stat-card">
      <div className="stat-card-top">
        <div className="stat-icon" style={{ color: accent }}>
          <Icon size={17} />
        </div>
        {sub && <span className="stat-sub">{sub}</span>}
      </div>
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
    </div>
  );
}

export function Stars({ rating }) {
  return (
    <span className="stars">
      <Star size={13} fill={C.amber} color={C.amber} />
      {rating}
    </span>
  );
}

export function Loading({ label = "Loading…" }) {
  return (
    <div className="state-block">
      <div className="spinner" />
      {label}
    </div>
  );
}

export function ErrorNote({ error, onRetry }) {
  if (!error) return null;
  return (
    <div className="error-block">
      <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
      <div>
        <strong>Something went wrong</strong>
        {error}
        {onRetry && (
          <>
            {" · "}
            <button className="link-btn" onClick={onRetry}>
              Try again
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export function Empty({ children }) {
  return <div className="board-empty" style={{ padding: 40 }}>{children}</div>;
}

/** "Today, 09:12" / "Yesterday, 18:40" / "Sun, Jul 26, 20:30" */
export function formatWhen(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  const time = d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
  return `${dayLabel(d)}, ${time}`;
}

export function dayLabel(date) {
  const d = new Date(date);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = new Date(d);
  start.setHours(0, 0, 0, 0);
  const days = Math.round((today - start) / 86_400_000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

export function timeOnly(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
}

export function initials(name) {
  return String(name || "")
    .split(" ")
    .filter(Boolean)
    .map((s) => s[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}
