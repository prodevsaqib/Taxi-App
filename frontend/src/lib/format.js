/**
 * Formatting in the operator's own market: currency, time zone, locale and
 * distance unit all come from company.market (sent by the API).
 */

const DEFAULT = { currency: "GBP", locale: "en-GB", timezone: "Europe/London", distanceUnit: "mi" };

export function marketOf(company) {
  return { ...DEFAULT, ...(company?.market || {}) };
}

export function money(amount, market = DEFAULT, opts = {}) {
  const m = { ...DEFAULT, ...market };
  if (amount == null || Number.isNaN(Number(amount))) return "—";
  return new Intl.NumberFormat(m.locale, {
    style: "currency",
    currency: opts.currency || m.currency,
    maximumFractionDigits: opts.whole ? 0 : 2,
    minimumFractionDigits: opts.whole ? 0 : 2,
  }).format(Number(amount));
}

export function time(iso, market = DEFAULT) {
  if (!iso) return "";
  const m = { ...DEFAULT, ...market };
  return new Intl.DateTimeFormat(m.locale, { timeZone: m.timezone, hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

function dayKey(d, tz) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/** "Today 09:12", "Tomorrow 06:30", "Fri 5 Dec 14:00" in the operator's time zone. */
export function when(iso, market = DEFAULT) {
  if (!iso) return "—";
  const m = { ...DEFAULT, ...market };
  const d = new Date(iso);
  const k = dayKey(d, m.timezone);
  const today = dayKey(new Date(), m.timezone);
  const tomorrow = dayKey(new Date(Date.now() + 86_400_000), m.timezone);
  const yesterday = dayKey(new Date(Date.now() - 86_400_000), m.timezone);
  const t = time(iso, m);
  if (k === today) return `Today ${t}`;
  if (k === tomorrow) return `Tomorrow ${t}`;
  if (k === yesterday) return `Yesterday ${t}`;
  return `${new Intl.DateTimeFormat(m.locale, { timeZone: m.timezone, weekday: "short", day: "numeric", month: "short" }).format(d)} ${t}`;
}

export function date(iso, market = DEFAULT) {
  if (!iso) return "—";
  const m = { ...DEFAULT, ...market };
  return new Intl.DateTimeFormat(m.locale, { timeZone: m.timezone, day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));
}

/** "4 min ago", "in 2 h" */
export function relative(iso) {
  if (!iso) return "";
  const diff = (new Date(iso).getTime() - Date.now()) / 60_000;
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat("en-GB", { numeric: "auto" });
  if (abs < 1) return "just now";
  if (abs < 60) return rtf.format(Math.round(diff), "minute");
  if (abs < 48 * 60) return rtf.format(Math.round(diff / 60), "hour");
  return rtf.format(Math.round(diff / 1440), "day");
}

export function distance(km, market = DEFAULT) {
  if (km == null || km === "") return "—";
  const m = { ...DEFAULT, ...market };
  const value = m.distanceUnit === "mi" ? Number(km) / 1.609344 : Number(km);
  return `${value.toFixed(1)} ${m.distanceUnit}`;
}

/** Value for <input type="datetime-local"> in the operator's zone. */
export function toLocalInput(iso, market = DEFAULT) {
  const m = { ...DEFAULT, ...market };
  const d = iso ? new Date(iso) : new Date();
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: m.timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(d)
      .map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

/** Converts a datetime-local value typed in the operator's zone to an ISO instant. */
export function fromLocalInput(value, market = DEFAULT) {
  if (!value) return null;
  const m = { ...DEFAULT, ...market };
  const asUtc = new Date(`${value}:00Z`);
  // Offset of the zone at that moment, found by formatting the guess back.
  const back = toLocalInput(asUtc.toISOString(), m);
  const drift = new Date(`${back}:00Z`).getTime() - asUtc.getTime();
  return new Date(asUtc.getTime() - drift).toISOString();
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

export const STATUS = {
  scheduled: { label: "Pre-booked", tone: "violet" },
  waiting: { label: "Needs driver", tone: "red" },
  assigned: { label: "Driver en route", tone: "amber" },
  arrived: { label: "Arrived", tone: "blue" },
  "in-progress": { label: "On board", tone: "teal" },
  completed: { label: "Completed", tone: "green" },
  cancelled: { label: "Cancelled", tone: "gray" },
  "no-show": { label: "No show", tone: "gray" },
  // drivers
  offline: { label: "Offline", tone: "gray" },
  "on-trip": { label: "On job", tone: "amber" },
  available: { label: "Available", tone: "green" },
  // compliance
  compliant: { label: "Licensed", tone: "green" },
  expiring: { label: "Expiring", tone: "amber" },
  blocked: { label: "Blocked", tone: "red" },
  // billing
  trialing: { label: "Free trial", tone: "violet" },
  active: { label: "Active", tone: "green" },
  past_due: { label: "Payment due", tone: "amber" },
  canceled: { label: "Cancelled", tone: "gray" },
  trial_expired: { label: "Trial ended", tone: "red" },
  suspended: { label: "Suspended", tone: "red" },
  unpaid: { label: "Unpaid", tone: "amber" },
  paid: { label: "Paid", tone: "green" },
  void: { label: "Void", tone: "gray" },
};

/** Driver status as dispatch says it: "waiting" means available. */
export const driverStatusKey = (s) => (s === "waiting" ? "available" : s);
