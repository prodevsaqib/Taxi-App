import { Router } from "express";
import { issueToken, verifyToken } from "../auth.js";
import { companyContext } from "../company.js";
import { query, readItem } from "../cosmos.js";
import { isUsable } from "../plans.js";
import { presentBooking } from "../present.js";
import { loginLimiter } from "../rateLimit.js";
import { quoteFare, tariffOf } from "../tariff.js";
import { createBooking } from "./bookings.js";

/**
 * Public, passenger-facing API behind each operator's booking page
 * (/book/:slug) and the "track my taxi" link sent by SMS. No sign-in; only
 * what a passenger may see leaves here.
 */
const router = Router();

async function companyBySlug(slug) {
  const s = String(slug || "").toLowerCase();
  const rows = await query("companies", {
    query: "SELECT * FROM c WHERE c.id = @s OR c.branding.bookingSlug = @s",
    parameters: [{ name: "@s", value: s }],
  });
  const company = rows[0];
  return company && isUsable(company) && company.onlineBooking?.enabled !== false ? company : null;
}

function publicProfile(company) {
  const t = tariffOf(company);
  return {
    slug: company.branding?.bookingSlug || company.id,
    name: company.branding?.displayName || company.name,
    logoUrl: company.branding?.logoUrl || null,
    primaryColor: company.branding?.primaryColor || "#0f766e",
    accentColor: company.branding?.accentColor || "#f59e0b",
    intro: company.branding?.bookingIntro || null,
    supportPhone: company.branding?.supportPhone || company.phone || null,
    licence: company.licensing?.operatorLicenceNumber
      ? { authority: company.licensing.authority, number: company.licensing.operatorLicenceNumber }
      : null,
    market: companyContext(company),
    vehicleTypes: t.vehicleTypes,
    extras: t.tariff.extras || [],
    privacyEmail: company.privacy?.dpoEmail || company.email,
  };
}

/** GET /api/public/operators/:slug — branding and options for the booking page. */
router.get("/operators/:slug", async (req, res, next) => {
  try {
    const company = await companyBySlug(req.params.slug);
    if (!company) return res.status(404).json({ error: "This booking page is not available" });
    res.json(publicProfile(company));
  } catch (err) {
    next(err);
  }
});

/** POST /api/public/operators/:slug/quote — body { distanceKm, vehicleType, pickup, dropoff, pickupAt, extras } */
router.post("/operators/:slug/quote", async (req, res, next) => {
  try {
    const company = await companyBySlug(req.params.slug);
    if (!company) return res.status(404).json({ error: "This booking page is not available" });
    const q = quoteFare(company, req.body || {});
    res.json({ total: q.total, currency: q.currency, distance: q.distance, distanceUnit: q.distanceUnit, lines: q.lines });
  } catch (err) {
    next(err);
  }
});

/** POST /api/public/operators/:slug/bookings — a passenger books online. */
router.post(
  "/operators/:slug/bookings",
  loginLimiter({ perIp: 20, perHandle: 10, handleOf: (b) => b.phone }),
  async (req, res, next) => {
    try {
      const company = await companyBySlug(req.params.slug);
      if (!company) return res.status(404).json({ error: "This booking page is not available" });
      if (!req.body?.acceptTerms) {
        return res.status(400).json({ error: "Please accept the booking terms and privacy notice" });
      }
      const body = { ...req.body, assignMode: "auto", accountId: null, paymentMethod: req.body.paymentMethod === "card" ? "card" : "cash" };
      const booking = await createBooking(req, company, body, { source: "web", allowFareOverride: false });
      const trackToken = issueToken({ kind: "track", bookingId: booking.id, companyId: company.id });
      res.status(201).json({ id: booking.id, status: booking.status, pickupAt: booking.pickupAt, fare: booking.quoteAmount, currency: booking.quoteCurrency, trackToken });
    } catch (err) {
      next(err);
    }
  },
);

/** GET /api/public/track/:token — the passenger's live view of their booking. */
router.get("/track/:token", async (req, res, next) => {
  try {
    const t = verifyToken(req.params.token);
    if (!t || t.kind !== "track") return res.status(404).json({ error: "This tracking link has expired" });
    const [b, company] = await Promise.all([
      readItem("bookings", t.bookingId, t.companyId),
      readItem("companies", t.companyId, t.companyId),
    ]);
    if (!b || !company) return res.status(404).json({ error: "Booking not found" });
    const driver = b.driverId ? await readItem("drivers", b.driverId, b.companyId) : null;
    const presented = await presentBooking(b);
    res.json({
      operator: publicProfile(company),
      booking: {
        id: b.id,
        status: b.status,
        pickup: b.pickup,
        dropoff: b.dropoff,
        pickupAt: b.pickupAt,
        vehicleType: b.vehicleType,
        fare: presented.fare.formatted,
        driver: b.driver ? { name: b.driver.split(" ")[0], vehicle: b.vehicleDescription, colour: b.vehicleColour, reg: b.vehicleReg, badge: b.driverBadge } : null,
        driverLocation: driver?.location && ["assigned", "arrived"].includes(b.status) ? { lat: driver.location.lat, lng: driver.location.lng, at: driver.location.at } : null,
        pickupLocation: b.pickupLocation,
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
