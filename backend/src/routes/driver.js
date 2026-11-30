import { Router } from "express";
import { issueToken, requireDriverToken } from "../auth.js";
import { container, query, readItem } from "../cosmos.js";
import { loginLimiter } from "../rateLimit.js";
import { verifyPassword } from "../password.js";
import { normalizePhone } from "../phone.js";
import { presentBookings, publicDriver } from "../present.js";
import { findByPhone } from "./drivers.js";

const router = Router();

/**
 * Driver-facing endpoints. Drivers sign in with their phone number and a
 * 4-digit PIN set by their dispatcher.
 *
 * Login returns a signed driver token. Every other route takes the driver and
 * company from that token, re-reads the driver from Cosmos and checks that the
 * record it is about to touch belongs to them.
 */

// Everything except /login needs a driver token.
router.use((req, res, next) => (req.path === "/login" ? next() : requireDriverToken(req, res, next)));

async function requireDriver(req, res) {
  const { driverId, companyId } = req.auth;
  const driver = await readItem("drivers", driverId, companyId);
  if (!driver || driver.disabled) {
    res.status(401).json({ error: "Please sign in again" });
    return null;
  }
  return driver;
}

/** POST /api/driver/login — body { phone, pin } */
router.post("/login", loginLimiter({ perHandle: 5, handleOf: (b) => normalizePhone(b.phone) }), async (req, res, next) => {
  try {
    const { phone, pin } = req.body || {};
    const phoneDigits = normalizePhone(phone);
    if (!phoneDigits || !pin) {
      return res.status(400).json({ error: "Phone number and PIN are required" });
    }

    const driver = await findByPhone(phoneDigits);
    if (!driver || !verifyPassword(pin, driver.pinSalt, driver.pinHash)) {
      return res.status(401).json({ error: "Invalid phone number or PIN" });
    }

    const company = await readItem("companies", driver.companyId, driver.companyId);
    if (driver.disabled || company?.suspended) {
      return res.status(403).json({ error: "Your account is disabled. Contact your operator." });
    }
    res.json({
      token: issueToken({ kind: "driver", driverId: driver.id, companyId: driver.companyId }),
      driver: publicDriver(driver),
      company: company ? { id: company.id, name: company.name } : null,
    });
  } catch (err) {
    next(err);
  }
});

/** GET /api/driver/me?driverId=&companyId= — refresh the driver's own record. */
router.get("/me", async (req, res, next) => {
  try {
    const driver = await requireDriver(req, res);
    if (!driver) return;
    res.json(publicDriver(driver));
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/driver/availability — body { driverId, companyId, online }
 * Drivers set their own availability rather than waiting on a dispatcher.
 */
router.patch("/availability", async (req, res, next) => {
  try {
    const driver = await requireDriver(req, res);
    if (!driver) return;

    // Mid-trip availability is owned by the trip, not the driver.
    if (driver.status === "on-trip") {
      return res
        .status(409)
        .json({ error: "Finish your current trip before changing availability" });
    }

    const { resource } = await container("drivers").items.upsert({
      ...driver,
      status: req.body?.online ? "waiting" : "offline",
      updatedAt: new Date().toISOString(),
    });
    res.json(publicDriver(resource));
  } catch (err) {
    next(err);
  }
});

/** GET /api/driver/trips?driverId=&companyId=&currency= — this driver's rides. */
router.get("/trips", async (req, res, next) => {
  try {
    const driver = await requireDriver(req, res);
    if (!driver) return;

    const rows = await query("bookings", {
      query:
        "SELECT * FROM c WHERE c.companyId = @companyId AND c.driverId = @driverId ORDER BY c.createdAt DESC",
      parameters: [
        { name: "@companyId", value: driver.companyId },
        { name: "@driverId", value: driver.id },
      ],
    });

    const bookings = await presentBookings(
      rows.map(({ _rid, _self, _etag, _attachments, _ts, ...b }) => b),
      req.query.currency,
    );
    const active = bookings.filter((b) => ["assigned", "in-progress"].includes(b.status));
    const completed = bookings.filter((b) => b.status === "completed");

    res.json({
      driver: publicDriver(driver),
      active,
      history: bookings.filter((b) => !active.includes(b)),
      completedCount: completed.length,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/driver/trips/:id — body { driverId, companyId, status }
 * A driver may only advance their own trip, and only along the real ride
 * lifecycle: assigned → in-progress → completed.
 */
const DRIVER_TRANSITIONS = { assigned: ["in-progress"], "in-progress": ["completed"] };

router.patch("/trips/:id", async (req, res, next) => {
  try {
    const driver = await requireDriver(req, res);
    if (!driver) return;

    const { status } = req.body || {};
    const booking = await readItem("bookings", req.params.id, driver.companyId);
    if (!booking) return res.status(404).json({ error: "Trip not found" });
    if (booking.driverId !== driver.id) {
      return res.status(403).json({ error: "That trip is not assigned to you" });
    }

    const allowed = DRIVER_TRANSITIONS[booking.status] || [];
    if (!allowed.includes(status)) {
      return res.status(409).json({
        error: `Cannot move a ${booking.status} trip to ${status}`,
      });
    }

    const now = new Date().toISOString();
    const { resource } = await container("bookings").items.upsert({
      ...booking,
      status,
      updatedAt: now,
    });

    // Completing frees the driver and counts the trip.
    if (status === "completed") {
      await container("drivers").items.upsert({
        ...driver,
        status: "waiting",
        trips: (driver.trips || 0) + 1,
        updatedAt: now,
      });
    }

    const [presented] = await presentBookings([resource], req.query.currency);
    res.json(presented);
  } catch (err) {
    next(err);
  }
});

export default router;
