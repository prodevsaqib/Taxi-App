import { marketOf } from "./markets.js";

/**
 * Fare engine. Works in the company's own currency and distance unit, so a UK
 * operator prices in pounds per mile and a Pakistani one in rupees per km.
 *
 *   fare = max(minimum, base + distance × perUnit) × vehicle multiplier
 *          × the largest matching surcharge multiplier
 *          + airport fees + extras + chargeable waiting time
 *
 * A fixed price (e.g. "Town centre → Heathrow £65") replaces the metered part.
 */

export const KM_PER_MILE = 1.609344;

/** England & Wales bank holidays, used until the GOV.UK feed has been read. */
const FALLBACK_BANK_HOLIDAYS = [
  "2026-01-01", "2026-04-03", "2026-04-06", "2026-05-04", "2026-05-25", "2026-08-31", "2026-12-25", "2026-12-28",
  "2027-01-01", "2027-03-26", "2027-03-29", "2027-05-03", "2027-05-31", "2027-08-30", "2027-12-27", "2027-12-28",
];
/** Bank holidays by GOV.UK division: england-and-wales, scotland, northern-ireland. */
const bankHolidays = { "england-and-wales": new Set(FALLBACK_BANK_HOLIDAYS) };
let bankHolidaysLoadedAt = 0;

/** Refreshes UK bank holidays from GOV.UK at most once a day. Never throws. */
export async function refreshBankHolidays() {
  if (Date.now() - bankHolidaysLoadedAt < 24 * 3600 * 1000) return;
  bankHolidaysLoadedAt = Date.now();
  try {
    const res = await fetch("https://www.gov.uk/bank-holidays.json", { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return;
    const data = await res.json();
    for (const division of ["england-and-wales", "scotland", "northern-ireland"]) {
      const dates = (data[division]?.events || []).map((e) => e.date);
      if (dates.length) bankHolidays[division] = new Set(dates);
    }
  } catch {
    // Offline or blocked: keep the built-in list.
  }
}

/** Local date/time parts of an instant in a time zone. */
export function localParts(when, timezone) {
  const d = when ? new Date(when) : new Date();
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone || "Europe/London",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      weekday: "short",
    })
      .formatToParts(d)
      .map((p) => [p.type, p.value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    monthDay: `${parts.month}-${parts.day}`,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
    weekday: parts.weekday,
  };
}

/** Start of "today" in a time zone, as a UTC ISO string. */
export function startOfLocalDay(timezone, daysAgo = 0) {
  const now = new Date();
  const { minutes } = localParts(now, timezone);
  const seconds = now.getUTCSeconds();
  const start = new Date(now.getTime() - (minutes * 60 + seconds) * 1000 - now.getUTCMilliseconds());
  start.setTime(start.getTime() - daysAgo * 24 * 3600 * 1000);
  return start.toISOString();
}

const toMinutes = (hhmm) => {
  const [h, m] = String(hhmm || "0:0").split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};

function inWindow(minutes, start, end) {
  const s = toMinutes(start);
  const e = toMinutes(end);
  return s <= e ? minutes >= s && minutes < e : minutes >= s || minutes < e;
}

export const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

/** The company's effective tariff and vehicle list, falling back to its market defaults. */
export function tariffOf(company) {
  const market = marketOf(company?.country);
  return {
    market,
    tariff: { ...market.tariff, ...(company?.tariff || {}) },
    vehicleTypes: company?.vehicleTypes?.length ? company.vehicleTypes : market.vehicleTypes,
    distanceUnit: company?.distanceUnit || market.distanceUnit,
    timezone: company?.timezone || market.timezone,
    currency: company?.currency || market.currency,
  };
}

const norm = (s) => String(s || "").toLowerCase();

function matchesPlace(place, pattern) {
  if (!pattern) return false;
  const p = norm(pattern).trim();
  const text = norm(place);
  // Postcode district ("SW1A", "M1") or a word in the address.
  return text.includes(p) || text.replace(/\s+/g, "").includes(p.replace(/\s+/g, ""));
}

/**
 * Prices a journey. Returns an itemised quote in the company currency.
 * input: { distanceKm, vehicleType, pickup, dropoff, pickupAt, waitingMinutes, extras: [ids] }
 */
export function quoteFare(company, input = {}) {
  const { tariff, vehicleTypes, distanceUnit, timezone, currency } = tariffOf(company);
  const km = Number(input.distanceKm) > 0 ? Number(input.distanceKm) : 0;
  const distance = distanceUnit === "mi" ? km / KM_PER_MILE : km;
  const vehicle = vehicleTypes.find((v) => v.id === input.vehicleType) || vehicleTypes[0];
  const lines = [];

  // 1. Fixed price for a known route wins over the meter, in either direction.
  const fixed = (tariff.fixedPrices || []).find(
    (f) =>
      (matchesPlace(input.pickup, f.from) && matchesPlace(input.dropoff, f.to)) ||
      (f.bothWays !== false && matchesPlace(input.pickup, f.to) && matchesPlace(input.dropoff, f.from)),
  );

  let journey;
  if (fixed) {
    journey = Number(fixed.prices?.[vehicle?.id] ?? fixed.price ?? 0);
    lines.push({ label: `Fixed price: ${fixed.name || `${fixed.from} → ${fixed.to}`}`, amount: round2(journey) });
  } else {
    const metered = Number(tariff.baseFare || 0) + distance * Number(tariff.perUnit || 0);
    const base = Math.max(metered, Number(tariff.minimumFare || 0));
    lines.push({
      label: `${round2(distance)} ${distanceUnit} @ ${tariff.perUnit}/${distanceUnit} + ${tariff.baseFare} base${metered < base ? " (minimum fare)" : ""}`,
      amount: round2(base),
    });
    journey = base;
    if (vehicle && Number(vehicle.multiplier || 1) !== 1) {
      const extra = journey * (Number(vehicle.multiplier) - 1);
      lines.push({ label: `${vehicle.id} (×${vehicle.multiplier})`, amount: round2(extra) });
      journey += extra;
    }
  }

  // 2. Time-based surcharges: the single largest one applies.
  const when = localParts(input.pickupAt, timezone);
  const matching = (tariff.surcharges || []).filter((s) => {
    if (s.kind === "time") return inWindow(when.minutes, s.start, s.end);
    if (s.kind === "bankHoliday") {
      const division = company?.bankHolidayRegion || "england-and-wales";
      return (bankHolidays[division] || bankHolidays["england-and-wales"]).has(when.date);
    }
    if (s.kind === "dates") return (s.dates || []).includes(when.monthDay);
    return false;
  });
  const surcharge = matching.sort((a, b) => b.multiplier - a.multiplier)[0];
  if (surcharge && Number(surcharge.multiplier) > 1) {
    const extra = journey * (Number(surcharge.multiplier) - 1);
    lines.push({ label: `${surcharge.name} (×${surcharge.multiplier})`, amount: round2(extra) });
    journey += extra;
  }

  // 3. Airport fees, once per airport touched.
  for (const fee of tariff.airportFees || []) {
    if (matchesPlace(input.pickup, fee.match) || matchesPlace(input.dropoff, fee.match)) {
      lines.push({ label: fee.name, amount: round2(fee.amount) });
      journey += Number(fee.amount || 0);
    }
  }

  // 4. Extras the passenger asked for.
  for (const id of input.extras || []) {
    const extra = (tariff.extras || []).find((e) => e.id === id);
    if (extra) {
      lines.push({ label: extra.name, amount: round2(extra.amount) });
      journey += Number(extra.amount || 0);
    }
  }

  // 5. Waiting time beyond the free allowance.
  const chargeableWait = Math.max(0, Number(input.waitingMinutes || 0) - Number(tariff.freeWaitingMinutes || 0));
  if (chargeableWait > 0) {
    const amount = chargeableWait * Number(tariff.perWaitingMinute || 0);
    lines.push({ label: `Waiting ${chargeableWait} min`, amount: round2(amount) });
    journey += amount;
  }

  return {
    currency,
    total: round2(journey),
    distance: round2(distance),
    distanceUnit,
    vehicleType: vehicle?.id || input.vehicleType || null,
    fixedPrice: Boolean(fixed),
    surcharge: surcharge ? surcharge.name : null,
    lines,
  };
}
