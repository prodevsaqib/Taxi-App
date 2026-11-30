import { Router } from "express";
import { container, query, readItem } from "../cosmos.js";
import { present, resolveCurrency, round, toBase } from "../currency.js";
import { validatePhone } from "../phone.js";
import { presentBooking, presentBookings } from "../present.js";

const router = Router();

const clean = ({ _rid, _self, _etag, _attachments, _ts, ...b }) => b;

/** Tariff in base currency: flag-fall plus per-km, scaled by vehicle class. */
const VEHICLE_MULTIPLIER = { Sedan: 1, SUV: 1.35, Van: 1.6 };
function estimateBase(distanceKm, vehicleType) {
  const km = Number(distanceKm) > 0 ? Number(distanceKm) : 5;
  const multiplier = VEHICLE_MULTIPLIER[vehicleType] ?? 1;
  return round((150 + km * 55) * multiplier, 2);
}

function startOfDaysAgo(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

/** GET /api/bookings/estimate?distanceKm=&vehicleType=&currency= */
router.get("/estimate", async (req, res, next) => {
  try {
    const base = estimateBase(req.query.distanceKm, req.query.vehicleType);
    res.json({ fare: await present(base, req.query.currency) });
  } catch (err) {
    next(err);
  }
});

/** GET /api/bookings?companyId=&currency=&status=&range=today|recent|all&driver=&q= */
router.get("/", async (req, res, next) => {
  try {
    const { companyId } = req.auth;
    const { currency, status, range = "all", driver, q } = req.query;
    if (!companyId) return res.status(400).json({ error: "companyId is required" });

    let sql = "SELECT * FROM c WHERE c.companyId = @companyId";
    const parameters = [{ name: "@companyId", value: companyId }];

    if (status && status !== "all") {
      sql += " AND c.status = @status";
      parameters.push({ name: "@status", value: status });
    }
    if (driver && driver !== "all") {
      sql += " AND c.driver = @driver";
      parameters.push({ name: "@driver", value: driver });
    }
    if (range === "today" || range === "recent") {
      sql += " AND c.createdAt >= @since";
      parameters.push({ name: "@since", value: startOfDaysAgo(range === "today" ? 0 : 1) });
    }
    if (q) {
      sql += " AND (CONTAINS(LOWER(c.customer), @q) OR CONTAINS(LOWER(c.id), @q))";
      parameters.push({ name: "@q", value: String(q).toLowerCase() });
    }
    sql += " ORDER BY c.createdAt DESC";

    const rows = await query("bookings", { query: sql, parameters });
    res.json(await presentBookings(rows.map(clean), currency));
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/bookings — take a booking and optionally dispatch it.
 * Body: { companyId, customer, phone, pickup, dropoff, vehicleType, distanceKm,
 *         assignMode: "auto"|"manual"|"none", driverId, fareAmount, fareCurrency }
 */
router.post("/", async (req, res, next) => {
  try {
    const { companyId } = req.auth;
    const {
      customer,
      phone,
      pickup,
      dropoff,
      vehicleType = "Sedan",
      distanceKm,
      assignMode = "auto",
      driverId,
      fareAmount,
      fareCurrency,
    } = req.body || {};

    if (!companyId || !customer || !pickup || !dropoff) {
      return res
        .status(400)
        .json({ error: "companyId, customer, pickup and dropoff are required" });
    }

    // A passenger contact number is optional, but must be valid when given.
    const phoneCheck = validatePhone(phone, { required: false });
    if (!phoneCheck.ok) return res.status(400).json({ error: phoneCheck.error });

    let driver = null;
    if (assignMode === "manual" && driverId) {
      driver = await readItem("drivers", driverId, companyId);
      if (!driver) return res.status(404).json({ error: "Driver not found" });
      if (driver.status !== "waiting") {
        return res.status(409).json({ error: `${driver.name} is not available` });
      }
    } else if (assignMode === "auto") {
      const waiting = await query("drivers", {
        query:
          "SELECT * FROM c WHERE c.companyId = @companyId AND c.status = 'waiting' AND c.type = @type ORDER BY c.rating DESC",
        parameters: [
          { name: "@companyId", value: companyId },
          { name: "@type", value: vehicleType },
        ],
      });
      driver = waiting[0] || null;
    }

    const km = Number(distanceKm) > 0 ? round(Number(distanceKm), 1) : round(2 + Math.random() * 10, 1);
    const quoteCurrency = await resolveCurrency(fareCurrency);

    // A quoted amount wins; otherwise fall back to the tariff estimate.
    const fareBase =
      Number(fareAmount) > 0
        ? await toBase(fareAmount, quoteCurrency.code)
        : estimateBase(km, vehicleType);

    const status = driver ? "assigned" : "waiting";
    const now = new Date().toISOString();

    const doc = {
      id: `BK-${Date.now().toString(36).toUpperCase()}`,
      companyId,
      customer,
      phone: phone || null,
      pickup,
      dropoff,
      status,
      driver: driver ? driver.name : null,
      driverId: driver ? driver.id : null,
      vehicleType,
      distanceKm: km,
      fareBase: status === "waiting" ? 0 : fareBase,
      quoteCurrency: quoteCurrency.code,
      quoteRateToBase: quoteCurrency.rateToBase,
      quoteAmount:
        status === "waiting" ? 0 : round(fareBase / quoteCurrency.rateToBase, quoteCurrency.decimals),
      createdAt: now,
      updatedAt: now,
    };

    const { resource } = await container("bookings").items.create(doc);
    if (driver) {
      await container("drivers").items.upsert({ ...driver, status: "on-trip", updatedAt: now });
    }
    res.status(201).json(await presentBooking(clean(resource), req.query.currency));
  } catch (err) {
    next(err);
  }
});

/** PATCH /api/bookings/:id/assign?companyId= — body { driverId } */
router.patch("/:id/assign", async (req, res, next) => {
  try {
    const { companyId } = req.auth;
    const { currency } = req.query;
    const { driverId } = req.body || {};
    if (!companyId || !driverId) {
      return res.status(400).json({ error: "companyId and driverId are required" });
    }

    const booking = await readItem("bookings", req.params.id, companyId);
    if (!booking) return res.status(404).json({ error: "Booking not found" });

    const driver = await readItem("drivers", driverId, companyId);
    if (!driver) return res.status(404).json({ error: "Driver not found" });

    const now = new Date().toISOString();
    const cur = await resolveCurrency(booking.quoteCurrency);
    const fareBase = booking.fareBase || estimateBase(booking.distanceKm, booking.vehicleType);

    const { resource } = await container("bookings").items.upsert({
      ...booking,
      status: "assigned",
      driver: driver.name,
      driverId: driver.id,
      fareBase,
      quoteAmount: round(fareBase / cur.rateToBase, cur.decimals),
      updatedAt: now,
    });
    await container("drivers").items.upsert({ ...driver, status: "on-trip", updatedAt: now });

    res.json(await presentBooking(clean(resource), currency));
  } catch (err) {
    next(err);
  }
});

/** PATCH /api/bookings/:id/status?companyId= — body { status } */
router.patch("/:id/status", async (req, res, next) => {
  try {
    const { companyId } = req.auth;
    const { currency } = req.query;
    const { status } = req.body || {};
    const allowed = ["waiting", "assigned", "in-progress", "completed", "cancelled"];
    if (!companyId || !allowed.includes(status)) {
      return res.status(400).json({ error: `companyId and one of ${allowed.join(", ")} required` });
    }

    const booking = await readItem("bookings", req.params.id, companyId);
    if (!booking) return res.status(404).json({ error: "Booking not found" });

    const now = new Date().toISOString();
    const { resource } = await container("bookings").items.upsert({
      ...booking,
      status,
      updatedAt: now,
    });

    // Finishing or cancelling a ride frees the driver up again.
    if (booking.driverId && (status === "completed" || status === "cancelled")) {
      const driver = await readItem("drivers", booking.driverId, companyId);
      if (driver) {
        await container("drivers").items.upsert({
          ...driver,
          status: "waiting",
          trips: status === "completed" ? (driver.trips || 0) + 1 : driver.trips,
          updatedAt: now,
        });
      }
    }
    res.json(await presentBooking(clean(resource), currency));
  } catch (err) {
    next(err);
  }
});

export default router;
