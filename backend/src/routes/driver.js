import { Router } from "express";
import { issueToken, requireDriverToken } from "../auth.js";
import { companyContext } from "../company.js";
import { driverCompliance } from "../compliance.js";
import { container, query, readItem } from "../cosmos.js";
import { verifyPassword } from "../password.js";
import { normalizePhone } from "../phone.js";
import { presentBookings, publicDriver } from "../present.js";
import { loginLimiter } from "../rateLimit.js";
import { changeStatus } from "./bookings.js";
import { findByPhone } from "./drivers.js";

const router = Router();

/**
 * Driver app API (used by the web driver portal and the mobile app). Drivers
 * sign in with phone + PIN; every other route takes the driver and company
 * from the signed token and re-reads the driver from Cosmos.
 */

router.use((req, res, next) => (req.path === "/login" ? next() : requireDriverToken(req, res, next)));

async function requireDriver(req, res) {
  const { driverId, companyId } = req.auth;
  const [driver, company] = await Promise.all([
    readItem("drivers", driverId, companyId),
    readItem("companies", companyId, companyId),
  ]);
  if (!driver || driver.disabled || !company || company.suspended) {
    res.status(401).json({ error: "Please sign in again" });
    return null;
  }
  req.company = company;
  return driver;
}

function driverView(driver, company) {
  return { ...publicDriver(driver), complianceStatus: driverCompliance(driver, company) };
}

/** POST /api/driver/login — body { phone, pin } */
router.post(
  "/login",
  loginLimiter({ perHandle: 5, handleOf: (b) => normalizePhone(b.phone) }),
  async (req, res, next) => {
    try {
      const { phone, pin } = req.body || {};
      if (!normalizePhone(phone) || !pin) {
        return res.status(400).json({ error: "Phone number and PIN are required" });
      }
      const matches = await findByPhone(phone);
      const driver = matches.find((d) => verifyPassword(pin, d.pinSalt, d.pinHash));
      if (!driver) return res.status(401).json({ error: "Invalid phone number or PIN" });

      const company = await readItem("companies", driver.companyId, driver.companyId);
      if (driver.disabled || !company || company.suspended) {
        return res.status(403).json({ error: "Your account is disabled. Contact your operator." });
      }
      res.json({
        token: issueToken({ kind: "driver", driverId: driver.id, companyId: driver.companyId }),
        driver: driverView(driver, company),
        company: { id: company.id, name: company.name, branding: company.branding || null, market: companyContext(company) },
      });
    } catch (err) {
      next(err);
    }
  },
);

/** GET /api/driver/me — the driver's own record and licensing status. */
router.get("/me", async (req, res, next) => {
  try {
    const driver = await requireDriver(req, res);
    if (!driver) return;
    res.json(driverView(driver, req.company));
  } catch (err) {
    next(err);
  }
});

/** PATCH /api/driver/availability — body { online } */
router.patch("/availability", async (req, res, next) => {
  try {
    const driver = await requireDriver(req, res);
    if (!driver) return;
    if (driver.status === "on-trip") {
      return res.status(409).json({ error: "Finish your current trip before changing availability" });
    }
    const online = Boolean(req.body?.online);
    if (online) {
      const check = driverCompliance(driver, req.company);
      if (!check.ok) {
        return res.status(409).json({ error: `You cannot go online: ${check.issues[0]?.message || "licensing documents need attention"}` });
      }
    }
    const { resource } = await container("drivers").items.upsert({
      ...driver,
      status: online ? "waiting" : "offline",
      onlineSince: online ? new Date().toISOString() : null,
      updatedAt: new Date().toISOString(),
    });
    res.json(driverView(resource, req.company));
  } catch (err) {
    next(err);
  }
});

/** POST /api/driver/location — body { lat, lng, heading, speed } from the driver app. */
router.post("/location", async (req, res, next) => {
  try {
    const driver = await requireDriver(req, res);
    if (!driver) return;
    const lat = Number(req.body?.lat);
    const lng = Number(req.body?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      return res.status(400).json({ error: "lat and lng are required" });
    }
    await container("drivers").items.upsert({
      ...driver,
      location: {
        lat,
        lng,
        heading: Number.isFinite(Number(req.body?.heading)) ? Number(req.body.heading) : null,
        speed: Number.isFinite(Number(req.body?.speed)) ? Number(req.body.speed) : null,
        at: new Date().toISOString(),
      },
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/** GET /api/driver/trips?currency= — this driver's active jobs and history. */
router.get("/trips", async (req, res, next) => {
  try {
    const driver = await requireDriver(req, res);
    if (!driver) return;
    const rows = await query("bookings", {
      query:
        "SELECT TOP 100 * FROM c WHERE c.companyId = @companyId AND c.driverId = @driverId ORDER BY c.createdAt DESC",
      parameters: [
        { name: "@companyId", value: driver.companyId },
        { name: "@driverId", value: driver.id },
      ],
    });
    const bookings = await presentBookings(
      rows.map(({ _rid, _self, _etag, _attachments, _ts, ...b }) => b),
      req.query.currency,
    );
    const active = bookings.filter((b) => ["assigned", "arrived", "in-progress"].includes(b.status));
    res.json({
      driver: driverView(driver, req.company),
      active,
      history: bookings.filter((b) => !active.includes(b)),
      completedCount: bookings.filter((b) => b.status === "completed").length,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/driver/trips/:id — body { status, reason }
 * A driver may only move their own job along the ride lifecycle:
 * assigned → arrived → in-progress → completed, or reject / no-show.
 */
const DRIVER_TRANSITIONS = {
  assigned: ["arrived", "in-progress", "waiting"],
  arrived: ["in-progress", "no-show"],
  "in-progress": ["completed"],
};

router.patch("/trips/:id", async (req, res, next) => {
  try {
    const driver = await requireDriver(req, res);
    if (!driver) return;
    const { status, reason } = req.body || {};
    const booking = await readItem("bookings", req.params.id, driver.companyId);
    if (!booking) return res.status(404).json({ error: "Trip not found" });
    if (booking.driverId !== driver.id) return res.status(403).json({ error: "That trip is not assigned to you" });

    const allowed = DRIVER_TRANSITIONS[booking.status] || [];
    if (!allowed.includes(status)) {
      return res.status(409).json({ error: `Cannot move a ${booking.status} trip to ${status}` });
    }
    // "waiting" from the driver means "reject": the job goes back to dispatch.
    const saved = await changeStatus(req, req.company, booking, status, {
      reason: status === "waiting" ? reason || `Rejected by ${driver.name}` : reason,
    });
    const [presented] = await presentBookings([saved], req.query.currency);
    res.json(presented);
  } catch (err) {
    next(err);
  }
});

export default router;
