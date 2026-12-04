import { Router } from "express";
import { audit } from "../audit.js";
import { loadCompany } from "../company.js";
import { driverCompliance } from "../compliance.js";
import { container, query, readItem } from "../cosmos.js";
import { getCurrency, present, round, toBase } from "../currency.js";
import { notifyPassenger } from "../notify.js";
import { pushToPassenger } from "../push.js";
import { validatePhone } from "../phone.js";
import { presentBooking, presentBookings } from "../present.js";
import { quoteFare, startOfLocalDay, tariffOf } from "../tariff.js";

const router = Router();

const clean = ({ _rid, _self, _etag, _attachments, _ts, ...b }) => b;

/**
 * Booking lifecycle.
 *
 *   scheduled  pre-booked, not yet released to dispatch
 *   waiting    needs a driver
 *   assigned   driver allocated, on the way
 *   arrived    driver at pick-up
 *   in-progress passenger on board
 *   completed / cancelled / no-show
 */
export const STATUSES = ["scheduled", "waiting", "assigned", "arrived", "in-progress", "completed", "cancelled", "no-show"];
const OPEN = ["scheduled", "waiting", "assigned", "arrived", "in-progress"];
const FREES_DRIVER = ["completed", "cancelled", "no-show"];

/** Bookings this far ahead (minutes) are held as "scheduled" instead of dispatched now. */
const PREBOOK_THRESHOLD_MIN = 30;

const str = (v, max = 200) => (v == null ? null : String(v).trim().slice(0, max) || null);

function toRad(d) {
  return (d * Math.PI) / 180;
}
function distanceKm(a, b) {
  if (!a?.lat || !b?.lat) return null;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function point(p) {
  const lat = Number(p?.lat);
  const lng = Number(p?.lng);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

/** The driver and vehicle licence details a PHV booking record must show. */
function driverSnapshot(driver) {
  const c = driver.compliance || {};
  return {
    driver: driver.name,
    driverId: driver.id,
    driverCallsign: driver.callsign || null,
    driverBadge: c.phvDriverLicence?.number || null,
    vehicleReg: driver.plate || driver.vehicleDetails?.registration || null,
    vehicleDescription: driver.vehicle || null,
    vehicleColour: driver.vehicleDetails?.colour || null,
    vehiclePlate: c.phvVehicleLicence?.number || null,
  };
}

/**
 * Best available driver for a job: available, licensed, right vehicle class;
 * nearest to the pick-up when locations are known, otherwise best rated.
 */
async function pickDriver(company, booking) {
  const rows = await query("drivers", {
    query: "SELECT * FROM c WHERE c.companyId = @companyId AND c.status = 'waiting' AND c.type = @type",
    parameters: [
      { name: "@companyId", value: company.id },
      { name: "@type", value: booking.vehicleType },
    ],
  });
  const eligible = rows.filter((d) => driverCompliance(d, company).ok && !d.suspended);
  const pickupAt = booking.pickupLocation;
  return (
    eligible
      .map((d) => ({ d, km: distanceKm(pickupAt, d.location) }))
      .sort((a, b) => {
        if (a.km != null && b.km != null) return a.km - b.km;
        if (a.km != null) return -1;
        if (b.km != null) return 1;
        return (b.d.rating || 0) - (a.d.rating || 0);
      })[0]?.d || null
  );
}

function historyEntry(req, status, note) {
  return { at: new Date().toISOString(), status, by: req.auth?.userId || req.auth?.driverId || "system", note: note || null };
}

async function setDriverStatus(companyId, driverId, status, extra = {}) {
  const driver = await readItem("drivers", driverId, companyId);
  if (!driver) return null;
  const { resource } = await container("drivers").items.upsert({ ...driver, ...extra(driver), status, updatedAt: new Date().toISOString() });
  return resource;
}

/** Formats a fare for messages. */
function money(amount, company) {
  const { currency, market } = tariffOf(company);
  return new Intl.NumberFormat(market.locale, { style: "currency", currency }).format(amount || 0);
}

function whenText(b, company) {
  if (b.asap) return "now";
  return new Intl.DateTimeFormat(tariffOf(company).market.locale, {
    timeZone: tariffOf(company).timezone,
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(b.pickupAt));
}

/** GET /api/bookings/estimate?distanceKm=&vehicleType=&pickup=&dropoff=&pickupAt=&extras=a,b&currency= */
router.get("/estimate", async (req, res, next) => {
  try {
    const company = await loadCompany(req);
    const quote = quoteFare(company, {
      distanceKm: req.query.distanceKm,
      vehicleType: req.query.vehicleType,
      pickup: req.query.pickup,
      dropoff: req.query.dropoff,
      pickupAt: req.query.pickupAt || undefined,
      extras: String(req.query.extras || "").split(",").filter(Boolean),
    });
    const base = await toBase(quote.total, quote.currency);
    res.json({ quote, fare: await present(base, quote.currency) });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/bookings?status=&range=today|recent|upcoming|all|custom&from=&to=&driver=&q=&accountId=&currency=
 */
router.get("/", async (req, res, next) => {
  try {
    const { companyId } = req.auth;
    const company = await loadCompany(req);
    const { timezone } = tariffOf(company);
    const { status, range = "all", driver, q, accountId, from, to, limit } = req.query;

    let sql = "SELECT * FROM c WHERE c.companyId = @companyId";
    const parameters = [{ name: "@companyId", value: companyId }];

    if (status === "open") {
      sql += " AND ARRAY_CONTAINS(@open, c.status)";
      parameters.push({ name: "@open", value: OPEN });
    } else if (status && status !== "all") {
      sql += " AND c.status = @status";
      parameters.push({ name: "@status", value: status });
    }
    if (driver && driver !== "all") {
      sql += " AND (c.driver = @driver OR c.driverId = @driver)";
      parameters.push({ name: "@driver", value: driver });
    }
    if (accountId) {
      sql += " AND c.accountId = @accountId";
      parameters.push({ name: "@accountId", value: accountId });
    }
    if (range === "today" || range === "recent") {
      sql += " AND (c.createdAt >= @since OR c.pickupAt >= @since)";
      parameters.push({ name: "@since", value: startOfLocalDay(timezone, range === "today" ? 0 : 1) });
    } else if (range === "upcoming") {
      sql += " AND c.pickupAt >= @now";
      parameters.push({ name: "@now", value: new Date(Date.now() - 3600_000).toISOString() });
    } else if (range === "custom") {
      if (from) {
        sql += " AND c.createdAt >= @from";
        parameters.push({ name: "@from", value: new Date(from).toISOString() });
      }
      if (to) {
        sql += " AND c.createdAt < @to";
        parameters.push({ name: "@to", value: new Date(new Date(to).getTime() + 86_400_000).toISOString() });
      }
    }
    if (q) {
      sql +=
        " AND (CONTAINS(LOWER(c.customer), @q) OR CONTAINS(LOWER(c.id), @q) OR CONTAINS(LOWER(c.pickup), @q) OR CONTAINS(LOWER(c.dropoff), @q) OR CONTAINS(c.phone, @q))";
      parameters.push({ name: "@q", value: String(q).toLowerCase() });
    }
    sql += range === "upcoming" ? " ORDER BY c.pickupAt ASC" : " ORDER BY c.createdAt DESC";
    if (limit) sql = sql.replace("SELECT *", `SELECT TOP ${Math.min(1000, Number(limit) || 100)} *`);

    const rows = await query("bookings", { query: sql, parameters });
    res.json(await presentBookings(rows.map(clean)));
  } catch (err) {
    next(err);
  }
});

/** GET /api/bookings/export.csv — booking records for licensing audits and accounts. */
router.get("/export.csv", async (req, res, next) => {
  try {
    const company = await loadCompany(req);
    const { timezone } = tariffOf(company);
    const from = req.query.from ? new Date(req.query.from).toISOString() : startOfLocalDay(timezone, 30);
    const to = req.query.to ? new Date(new Date(req.query.to).getTime() + 86_400_000).toISOString() : new Date(Date.now() + 86_400_000 * 365).toISOString();
    const rows = await query("bookings", {
      query: "SELECT * FROM c WHERE c.companyId = @c AND c.createdAt >= @from AND c.createdAt < @to ORDER BY c.createdAt",
      parameters: [
        { name: "@c", value: company.id },
        { name: "@from", value: from },
        { name: "@to", value: to },
      ],
    });
    const cols = [
      ["Booking ref", "id"], ["Booked at", "createdAt"], ["Booked by", "bookedByName"], ["Source", "source"],
      ["Pick-up time", "pickupAt"], ["Passenger", "customer"], ["Passenger phone", "phone"], ["Pick-up", "pickup"],
      ["Destination", "dropoff"], ["Vehicle type", "vehicleType"], ["Driver", "driver"], ["Driver badge", "driverBadge"],
      ["Vehicle reg", "vehicleReg"], ["Vehicle plate", "vehiclePlate"], ["Fare quoted", "quoteAmount"], ["Currency", "quoteCurrency"],
      ["Payment", "paymentMethod"], ["Account", "accountName"], ["Status", "status"], ["Completed at", "completedAt"],
    ];
    const esc = (v) => {
      const s = v == null ? "" : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csv = [cols.map((c) => c[0]).join(","), ...rows.map((r) => cols.map(([, k]) => esc(r[k])).join(","))].join("\n");
    await audit(req, "bookings.export", { from, to, rows: rows.length });
    res.set("Content-Type", "text/csv; charset=utf-8");
    res.set("Content-Disposition", `attachment; filename="bookings-${company.id}-${from.slice(0, 10)}.csv"`);
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

/** GET /api/bookings/:id */
router.get("/:id", async (req, res, next) => {
  try {
    const b = await readItem("bookings", req.params.id, req.auth.companyId);
    if (!b) return res.status(404).json({ error: "Booking not found" });
    res.json(await presentBooking(clean(b)));
  } catch (err) {
    next(err);
  }
});

/**
 * Creates a booking from any channel (dispatcher, web widget, driver app).
 * Shared by POST /api/bookings and the public booking widget.
 */
export async function createBooking(req, company, body, { source = "dispatcher", allowFareOverride = true, extra = {} } = {}) {
  const {
    customer,
    phone,
    email,
    pickup,
    dropoff,
    vias,
    vehicleType,
    distanceKm,
    durationMin,
    assignMode = "auto",
    driverId,
    fareAmount,
    pickupAt,
    passengers,
    luggage,
    extras,
    notes,
    flightNumber,
    accountId,
    paymentMethod,
    pickupLocation,
    dropoffLocation,
    reference,
  } = body || {};

  const fail = (status, error) => Object.assign(new Error(error), { statusCode: status });
  if (!customer || !pickup || !dropoff) throw fail(400, "Passenger name, pick-up and destination are required");

  const phoneCheck = validatePhone(phone, { required: source === "web", country: company.country });
  if (!phoneCheck.ok) throw fail(400, phoneCheck.error);

  const t = tariffOf(company);
  const vehicle = t.vehicleTypes.find((v) => v.id === vehicleType) || t.vehicleTypes[0];

  // Pick-up time: blank or past = ASAP.
  const when = pickupAt ? new Date(pickupAt) : null;
  if (pickupAt && Number.isNaN(when.getTime())) throw fail(400, "Pick-up time is not a valid date");
  const asap = !when || when.getTime() <= Date.now() + 5 * 60_000;
  const pickupIso = asap ? new Date().toISOString() : when.toISOString();
  const prebooked = !asap && when.getTime() > Date.now() + PREBOOK_THRESHOLD_MIN * 60_000;

  // Corporate account.
  let account = null;
  if (accountId) {
    account = await readItem("accounts", accountId, company.id);
    if (!account || account.active === false) throw fail(400, "That account is not active");
  }

  const km = Number(distanceKm) > 0 ? round(Number(distanceKm), 2) : null;
  const quote = quoteFare(company, {
    distanceKm: km,
    vehicleType: vehicle.id,
    pickup,
    dropoff,
    pickupAt: pickupIso,
    extras: Array.isArray(extras) ? extras : [],
  });
  let total = quote.total;
  if (account?.discountPercent) total = round(total * (1 - Number(account.discountPercent) / 100), 2);
  const overridden = allowFareOverride && Number(fareAmount) > 0 && Number(fareAmount) !== total;
  if (overridden) total = round(Number(fareAmount), 2);

  // VAT on fares, when the operator charges it (UK operators acting as principal).
  const tax = company.tax?.chargeOnFares && company.tax?.rate
    ? { name: company.tax.name || "VAT", rate: company.tax.rate, amount: round((total * company.tax.rate) / (100 + company.tax.rate), 2), included: true }
    : null;

  const currency = (await getCurrency(t.currency)) || (await getCurrency(company.displayCurrency));
  const now = new Date().toISOString();
  const user = req.auth?.userId ? await readItem("users", req.auth.userId, company.id) : null;

  const doc = {
    id: `BK-${Date.now().toString(36).toUpperCase()}${Math.floor(Math.random() * 36).toString(36).toUpperCase()}`,
    companyId: company.id,
    source,
    reference: str(reference, 40),
    customer: str(customer, 80),
    phone: phone ? str(phone, 30) : null,
    passengerPhoneE164: phoneCheck.e164 || null,
    email: str(email, 120),
    pickup: str(pickup, 200),
    dropoff: str(dropoff, 200),
    vias: Array.isArray(vias) ? vias.map((v) => str(v, 200)).filter(Boolean).slice(0, 5) : [],
    pickupLocation: point(pickupLocation),
    dropoffLocation: point(dropoffLocation),
    pickupAt: pickupIso,
    asap,
    status: prebooked ? "scheduled" : "waiting",
    vehicleType: vehicle.id,
    passengers: Math.max(1, Math.min(16, Number(passengers) || 1)),
    luggage: Math.max(0, Math.min(20, Number(luggage) || 0)),
    extras: Array.isArray(extras) ? extras.slice(0, 10) : [],
    notes: str(notes, 500),
    flightNumber: str(flightNumber, 10)?.toUpperCase().replace(/\s+/g, "") || null,
    accountId: account?.id || null,
    accountName: account?.name || null,
    paymentMethod: account ? "account" : ["cash", "card", "account"].includes(paymentMethod) ? paymentMethod : "cash",
    distanceKm: km,
    durationMin: Number(durationMin) > 0 ? Math.round(Number(durationMin)) : null,
    fareLines: quote.lines,
    fareOverridden: overridden,
    tax,
    quoteCurrency: currency.code,
    quoteRateToBase: currency.rateToBase,
    quoteAmount: total,
    fareBase: round(total * currency.rateToBase, 2),
    driver: null,
    driverId: null,
    bookedBy: req.auth?.userId || null,
    bookedByName: user?.name || (source === "web" ? "Online booking" : source === "app" ? "Passenger app" : null),
    history: [historyEntry(req, prebooked ? "scheduled" : "waiting", `Booked via ${source}`)],
    createdAt: now,
    updatedAt: now,
    ...extra,
  };

  // Dispatch straight away unless it is a pre-booking.
  let driver = null;
  if (!prebooked) {
    if (assignMode === "manual" && driverId) {
      driver = await readItem("drivers", driverId, company.id);
      if (!driver) throw fail(404, "Driver not found");
      const check = driverCompliance(driver, company);
      if (!check.ok) throw fail(409, `${driver.name} cannot be dispatched: ${check.issues[0]?.message || "licensing"}`);
      if (driver.status !== "waiting") throw fail(409, `${driver.name} is not available`);
    } else if (assignMode === "auto") {
      driver = await pickDriver(company, doc);
    }
  }
  if (driver) {
    Object.assign(doc, driverSnapshot(driver), { status: "assigned", assignedAt: now });
    doc.history.push(historyEntry(req, "assigned", `Allocated to ${driver.name}`));
  }

  const { resource } = await container("bookings").items.create(doc);
  if (driver) await setDriverStatus(company.id, driver.id, "on-trip", () => ({ currentBookingId: doc.id }));

  await notifyPassenger("confirmed", resource, company, { when: whenText(resource, company), fare: money(total, company) });
  if (driver) await notifyPassenger("assigned", resource, company);
  await audit(req, "booking.create", { bookingId: doc.id, source });
  return resource;
}

/** POST /api/bookings — take a booking and optionally dispatch it. */
router.post("/", async (req, res, next) => {
  try {
    const company = await loadCompany(req);
    const booking = await createBooking(req, company, req.body, { source: req.body?.source === "phone" ? "phone" : "dispatcher" });
    res.status(201).json(await presentBooking(clean(booking)));
  } catch (err) {
    next(err);
  }
});

/** PATCH /api/bookings/:id — edit details of a booking that has not started. */
router.patch("/:id", async (req, res, next) => {
  try {
    const company = await loadCompany(req);
    const b = await readItem("bookings", req.params.id, company.id);
    if (!b) return res.status(404).json({ error: "Booking not found" });
    if (!["scheduled", "waiting", "assigned"].includes(b.status)) {
      return res.status(409).json({ error: "Only bookings that have not started can be edited" });
    }
    const editable = ["customer", "phone", "email", "pickup", "dropoff", "notes", "flightNumber", "passengers", "luggage", "paymentMethod", "reference"];
    const patch = {};
    for (const k of editable) if (req.body?.[k] !== undefined) patch[k] = req.body[k];
    if (patch.phone !== undefined) {
      const check = validatePhone(patch.phone, { required: false, country: company.country });
      if (!check.ok) return res.status(400).json({ error: check.error });
      patch.passengerPhoneE164 = check.e164 || null;
    }
    if (req.body?.pickupAt) {
      const when = new Date(req.body.pickupAt);
      if (Number.isNaN(when.getTime())) return res.status(400).json({ error: "Pick-up time is not a valid date" });
      patch.pickupAt = when.toISOString();
      patch.asap = when.getTime() <= Date.now() + 5 * 60_000;
      if (b.status === "waiting" && when.getTime() > Date.now() + PREBOOK_THRESHOLD_MIN * 60_000) patch.status = "scheduled";
    }
    if (Number(req.body?.fareAmount) > 0) {
      patch.quoteAmount = round(Number(req.body.fareAmount), 2);
      patch.fareBase = round(patch.quoteAmount * (b.quoteRateToBase || 1), 2);
      patch.fareOverridden = true;
    }
    const { resource } = await container("bookings").items.upsert({
      ...b,
      ...patch,
      history: [...(b.history || []), historyEntry(req, b.status, "Booking edited")],
      updatedAt: new Date().toISOString(),
    });
    await audit(req, "booking.edit", { bookingId: b.id, fields: Object.keys(patch) });
    res.json(await presentBooking(clean(resource)));
  } catch (err) {
    next(err);
  }
});

/** PATCH /api/bookings/:id/assign — body { driverId } (empty driverId = auto) */
router.patch("/:id/assign", async (req, res, next) => {
  try {
    const company = await loadCompany(req);
    const booking = await readItem("bookings", req.params.id, company.id);
    if (!booking) return res.status(404).json({ error: "Booking not found" });
    if (!["scheduled", "waiting", "assigned"].includes(booking.status)) {
      return res.status(409).json({ error: `A ${booking.status} booking cannot be reassigned` });
    }

    let driver;
    if (req.body?.driverId) {
      driver = await readItem("drivers", req.body.driverId, company.id);
      if (!driver) return res.status(404).json({ error: "Driver not found" });
      const check = driverCompliance(driver, company);
      if (!check.ok) {
        return res.status(409).json({ error: `${driver.name} cannot be dispatched: ${check.issues[0]?.message || "licensing"}` });
      }
      if (driver.status === "on-trip" && driver.currentBookingId !== booking.id && !req.body.force) {
        return res.status(409).json({ error: `${driver.name} is on another job`, canForce: true });
      }
    } else {
      driver = await pickDriver(company, booking);
      if (!driver) return res.status(409).json({ error: `No available, licensed ${booking.vehicleType} driver right now` });
    }

    // Free the previous driver when reallocating.
    if (booking.driverId && booking.driverId !== driver.id) {
      await setDriverStatus(company.id, booking.driverId, "waiting", () => ({ currentBookingId: null }));
    }
    const now = new Date().toISOString();
    const { resource } = await container("bookings").items.upsert({
      ...booking,
      ...driverSnapshot(driver),
      status: "assigned",
      assignedAt: now,
      history: [...(booking.history || []), historyEntry(req, "assigned", `Allocated to ${driver.name}`)],
      updatedAt: now,
    });
    await setDriverStatus(company.id, driver.id, "on-trip", () => ({ currentBookingId: booking.id }));
    await notifyPassenger("assigned", resource, company);
    await audit(req, "booking.assign", { bookingId: booking.id, driverId: driver.id });
    res.json(await presentBooking(clean(resource)));
  } catch (err) {
    next(err);
  }
});

/**
 * Moves a booking to a new status, freeing/counting the driver and texting the
 * passenger. Shared by the dashboard and the driver app.
 */
export async function changeStatus(req, company, booking, status, { reason } = {}) {
  const now = new Date().toISOString();
  const patch = { status, updatedAt: now };
  if (status === "completed") patch.completedAt = now;
  if (status === "arrived") patch.arrivedAt = now;
  if (status === "in-progress") patch.startedAt = now;
  if (status === "cancelled" || status === "no-show") {
    patch.cancelledAt = now;
    patch.cancelReason = str(reason, 200);
  }
  if (status === "waiting") Object.assign(patch, { driver: null, driverId: null, driverCallsign: null, driverBadge: null, vehicleReg: null, vehiclePlate: null });
  // Waiting time charged from arrival to passenger on board.
  if (status === "in-progress" && booking.arrivedAt) {
    const waitingMinutes = Math.floor((Date.now() - new Date(booking.arrivedAt).getTime()) / 60_000);
    if (waitingMinutes > 0 && !booking.fareOverridden) {
      const requote = quoteFare(company, {
        distanceKm: booking.distanceKm,
        vehicleType: booking.vehicleType,
        pickup: booking.pickup,
        dropoff: booking.dropoff,
        pickupAt: booking.pickupAt,
        extras: booking.extras,
        waitingMinutes,
      });
      if (requote.total > booking.quoteAmount) {
        patch.waitingMinutes = waitingMinutes;
        patch.fareLines = requote.lines;
        patch.quoteAmount = requote.total;
        patch.fareBase = round(requote.total * (booking.quoteRateToBase || 1), 2);
      }
    }
  }

  const { resource } = await container("bookings").items.upsert({
    ...booking,
    ...patch,
    history: [...(booking.history || []), historyEntry(req, status, reason)],
  });

  if (booking.driverId && (FREES_DRIVER.includes(status) || status === "waiting")) {
    await setDriverStatus(company.id, booking.driverId, "waiting", (d) => ({
      currentBookingId: null,
      trips: status === "completed" ? (d.trips || 0) + 1 : d.trips,
    }));
  }
  if (["arrived", "completed", "cancelled"].includes(status)) await notifyPassenger(status, resource, company);
  else if (["in-progress", "no-show"].includes(status)) pushToPassenger(status, resource, company);
  await audit(req, `booking.${status}`, { bookingId: booking.id });
  return resource;
}

/** PATCH /api/bookings/:id/status — body { status, reason } */
router.patch("/:id/status", async (req, res, next) => {
  try {
    const company = await loadCompany(req);
    const { status, reason } = req.body || {};
    if (!STATUSES.includes(status)) {
      return res.status(400).json({ error: `Status must be one of ${STATUSES.join(", ")}` });
    }
    const booking = await readItem("bookings", req.params.id, company.id);
    if (!booking) return res.status(404).json({ error: "Booking not found" });
    if (["completed", "cancelled", "no-show"].includes(booking.status) && status !== booking.status) {
      return res.status(409).json({ error: `This booking is already ${booking.status}` });
    }
    const saved = await changeStatus(req, company, booking, status, { reason });
    res.json(await presentBooking(clean(saved)));
  } catch (err) {
    next(err);
  }
});

export default router;

/**
 * Background job: releases pre-bookings to dispatch shortly before pick-up
 * (company setting dispatch.releaseMinutes, default 20) and auto-allocates
 * a driver when one is free.
 */
export async function releaseScheduled() {
  const horizon = new Date(Date.now() + 120 * 60_000).toISOString();
  const due = await query("bookings", {
    query: "SELECT * FROM c WHERE c.status = 'scheduled' AND c.pickupAt <= @horizon",
    parameters: [{ name: "@horizon", value: horizon }],
  });
  const companies = new Map();
  for (const b of due) {
    if (!companies.has(b.companyId)) companies.set(b.companyId, await readItem("companies", b.companyId, b.companyId));
    const company = companies.get(b.companyId);
    if (!company) continue;
    const releaseMinutes = Number(company.dispatch?.releaseMinutes ?? 20);
    if (new Date(b.pickupAt).getTime() - Date.now() > releaseMinutes * 60_000) continue;

    const req = { auth: { kind: "system", companyId: company.id } };
    const driver = company.dispatch?.autoAllocate === false ? null : await pickDriver(company, b);
    const now = new Date().toISOString();
    const next = driver
      ? { ...b, ...driverSnapshot(driver), status: "assigned", assignedAt: now, history: [...(b.history || []), historyEntry(req, "assigned", `Released and allocated to ${driver.name}`)], updatedAt: now }
      : { ...b, status: "waiting", history: [...(b.history || []), historyEntry(req, "waiting", "Released to dispatch")], updatedAt: now };
    await container("bookings").items.upsert(next);
    if (driver) {
      await setDriverStatus(company.id, driver.id, "on-trip", () => ({ currentBookingId: b.id }));
      await notifyPassenger("assigned", next, company);
    }
  }
}
