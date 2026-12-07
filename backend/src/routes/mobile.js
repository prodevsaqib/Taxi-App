import { randomUUID } from "node:crypto";
import { Router } from "express";
import { audit } from "../audit.js";
import { config } from "../config.js";
import { checkCode, checkResetCode, exposeCodes, isVerified, newResetCode, newVerification, resendWait, resetEmail, resetWait, sendEmail, verificationEmail } from "../email.js";
import { issueToken, verifyToken } from "../auth.js";
import { companyContext } from "../company.js";
import { container, query, readItem } from "../cosmos.js";
import { hashPassword, verifyPassword } from "../password.js";
import { validatePhone } from "../phone.js";
import { isUsable } from "../plans.js";
import { presentBooking } from "../present.js";
import { loginLimiter } from "../rateLimit.js";
import { KM_PER_MILE, quoteFare, tariffOf } from "../tariff.js";
import { changeStatus, createBooking } from "./bookings.js";

/**
 * Passenger mobile app API, version 1. Mounted at /api/mobile/v1.
 *
 * Every operator gets its own branded app, so each route names the operator by
 * its booking slug: /api/mobile/v1/operators/:slug/… Passenger accounts belong
 * to one operator, like a customer of that taxi firm.
 *
 * Auth: POST …/auth/register or …/auth/login returns { token }. Send it as
 * "Authorization: Bearer <token>". Tokens last 30 days.
 *
 * Errors are always { error: "message for the passenger" } with a 4xx/5xx code.
 */
const router = Router({ mergeParams: true });

const TOKEN_KIND = "passenger";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ROAD_FACTOR = 1.3; // straight line → road distance when the app sends no distance
const OPEN = ["scheduled", "waiting", "assigned", "arrived", "in-progress"];
const PASSENGER_CAN_CANCEL = ["scheduled", "waiting", "assigned"];

const str = (v, max = 200) => (v == null ? "" : String(v).trim().slice(0, max));
const normEmail = (e) => str(e, 120).toLowerCase();
const fail = (status, error) => Object.assign(new Error(error), { statusCode: status });

async function operatorBySlug(slug) {
  const s = String(slug || "").toLowerCase();
  const [company] = await query("companies", {
    query: "SELECT * FROM c WHERE c.id = @s OR c.branding.bookingSlug = @s",
    parameters: [{ name: "@s", value: s }],
  });
  return company && isUsable(company) && company.onlineBooking?.enabled !== false ? company : null;
}

/** Loads the operator named in the URL onto req.company. */
async function withOperator(req, res, next) {
  try {
    req.company = await operatorBySlug(req.params.slug);
    if (!req.company) return res.status(404).json({ error: "This taxi company is not taking app bookings right now" });
    next();
  } catch (err) {
    next(err);
  }
}

/** A signed-in passenger of this operator. Sets req.passenger. */
async function requirePassenger(req, res, next) {
  try {
    const header = req.get("authorization") || "";
    const t = verifyToken(header.startsWith("Bearer ") ? header.slice(7).trim() : "");
    if (!t || t.kind !== TOKEN_KIND || t.companyId !== req.company.id) {
      return res.status(401).json({ error: "Please sign in again" });
    }
    const p = await readItem("passengers", t.passengerId, req.company.id);
    if (!p || p.deletedAt || p.tokenVersion !== t.v) return res.status(401).json({ error: "Please sign in again" });
    req.passenger = p;
    req.auth = { kind: TOKEN_KIND, companyId: req.company.id, passengerId: p.id };
    next();
  } catch (err) {
    next(err);
  }
}

function sessionFor(p, company) {
  return {
    token: issueToken({ kind: TOKEN_KIND, companyId: company.id, passengerId: p.id, v: p.tokenVersion }),
    passenger: publicPassenger(p),
    verificationRequired: !isVerified(p),
  };
}

function publicPassenger(p) {
  return { id: p.id, name: p.name, email: p.email, emailVerified: isVerified(p), phone: p.phone, places: p.places || [], createdAt: p.createdAt };
}

const brandOf = (company) => company.branding?.displayName || company.name;
const notVerified = (res) => res.status(403).json({ error: "Verify your email address before booking", code: "EMAIL_NOT_VERIFIED" });

function profile(company) {
  const t = tariffOf(company);
  return {
    slug: company.branding?.bookingSlug || company.id,
    name: company.branding?.displayName || company.name,
    logoUrl: company.branding?.logoUrl || null,
    primaryColor: company.branding?.primaryColor || "#0f766e",
    accentColor: company.branding?.accentColor || "#f59e0b",
    supportPhone: company.branding?.supportPhone || company.phone || null,
    licence: company.licensing?.operatorLicenceNumber ? { authority: company.licensing.authority, number: company.licensing.operatorLicenceNumber } : null,
    market: companyContext(company),
    vehicleTypes: t.vehicleTypes,
    extras: t.tariff.extras || [],
    paymentMethods: ["cash", "card"],
    // Drivers do not sign up in the passenger app: the company adds them in its
    // dashboard and they sign in to the driver app with their mobile and PIN.
    drivers: { selfSignup: false, signIn: "phone-and-pin", joinText: `To drive for ${company.branding?.displayName || company.name}, contact the office${company.branding?.supportPhone || company.phone ? ` on ${company.branding?.supportPhone || company.phone}` : ""}. They will give you a PIN for the driver app.` },
    emailVerificationRequired: true,
    prebookDaysAhead: 30,
    privacyEmail: company.privacy?.dpoEmail || company.email,
  };
}

function point(p) {
  const lat = Number(p?.lat);
  const lng = Number(p?.lng);
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

function haversineKm(a, b) {
  const R = 6371;
  const rad = (d) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Road distance in km: what the app measured, or an estimate from the two points. */
function journeyKm(body) {
  if (Number(body?.distanceKm) > 0) return Math.min(1000, Number(body.distanceKm));
  const a = point(body?.pickupLocation);
  const b = point(body?.dropoffLocation);
  if (!a || !b) throw fail(400, "Send pickupLocation and dropoffLocation (lat, lng) or distanceKm");
  return Math.max(0.5, Math.round(haversineKm(a, b) * ROAD_FACTOR * 100) / 100);
}

const PHASE = {
  scheduled: "scheduled",
  waiting: "finding_driver",
  assigned: "driver_on_way",
  arrived: "driver_arrived",
  "in-progress": "on_trip",
  completed: "completed",
  cancelled: "cancelled",
  "no-show": "no_show",
};

const PHASE_TEXT = {
  scheduled: "Booked",
  finding_driver: "Finding your driver",
  driver_on_way: "Driver on the way",
  driver_arrived: "Your driver is here",
  on_trip: "On your way",
  completed: "Completed",
  cancelled: "Cancelled",
  no_show: "Marked as no-show",
};

/** A booking as the passenger app sees it: no staff notes, no other passengers' data. */
async function rideView(b, company, { withDriverLocation = false } = {}) {
  const presented = await presentBooking(b);
  const phase = PHASE[b.status] || b.status;
  let driverLocation = null;
  let etaMinutes = null;
  if (withDriverLocation && b.driverId && ["assigned", "arrived", "in-progress"].includes(b.status)) {
    const d = await readItem("drivers", b.driverId, company.id);
    const fresh = d?.location && Date.now() - new Date(d.location.at || 0).getTime() < 10 * 60_000;
    if (fresh) {
      driverLocation = { lat: d.location.lat, lng: d.location.lng, heading: d.location.heading ?? null, at: d.location.at };
      const target = b.status === "in-progress" ? b.dropoffLocation : b.pickupLocation;
      if (target) etaMinutes = Math.max(1, Math.round((haversineKm(driverLocation, target) * ROAD_FACTOR) / 0.4)); // ~24 km/h in town
    }
  }
  const unit = tariffOf(company).distanceUnit;
  return {
    id: b.id,
    status: b.status,
    phase,
    phaseText: PHASE_TEXT[phase] || b.status,
    pickup: { address: b.pickup, location: b.pickupLocation || null },
    dropoff: { address: b.dropoff, location: b.dropoffLocation || null },
    vias: b.vias || [],
    pickupAt: b.pickupAt,
    asap: Boolean(b.asap),
    vehicleType: b.vehicleType,
    passengers: b.passengers,
    luggage: b.luggage,
    notes: b.notes || "",
    flightNumber: b.flightNumber || null,
    paymentMethod: b.paymentMethod,
    distance: b.distanceKm ? { value: Math.round((unit === "mi" ? b.distanceKm / KM_PER_MILE : b.distanceKm) * 10) / 10, unit } : null,
    fare: { amount: presented.fare.amount, currency: b.quoteCurrency, formatted: presented.fare.formatted, lines: b.fareLines || [] },
    driver: b.driver
      ? {
          firstName: String(b.driver).split(" ")[0],
          callsign: b.driverCallsign || null,
          badge: b.driverBadge || null,
          vehicle: b.vehicleDescription || null,
          colour: b.vehicleColour || null,
          registration: b.vehicleReg || null,
        }
      : null,
    driverLocation,
    etaMinutes,
    canCancel: PASSENGER_CAN_CANCEL.includes(b.status),
    rating: b.passengerRating || null,
    createdAt: b.createdAt,
    completedAt: b.completedAt || null,
    cancelledAt: b.cancelledAt || null,
  };
}

async function myBooking(req) {
  const b = await readItem("bookings", req.params.id, req.company.id);
  if (!b || b.passengerId !== req.passenger.id) throw fail(404, "Booking not found");
  return b;
}

router.use(withOperator);

/** GET /operators/:slug — branding, vehicles, extras, currency and units for the app. Public. */
router.get("/", (req, res) => res.json(profile(req.company)));

/** POST /operators/:slug/quote — body { pickupLocation, dropoffLocation | distanceKm, pickupAt?, extras? }. Public. */
router.post("/quote", (req, res, next) => {
  try {
    const distanceKm = journeyKm(req.body);
    const t = tariffOf(req.company);
    const base = { distanceKm, pickup: str(req.body?.pickup), dropoff: str(req.body?.dropoff), pickupAt: req.body?.pickupAt, extras: Array.isArray(req.body?.extras) ? req.body.extras : [] };
    const options = t.vehicleTypes.map((v) => {
      const q = quoteFare(req.company, { ...base, vehicleType: v.id });
      return {
        vehicleType: v.id,
        seats: v.seats,
        accessible: Boolean(v.accessible),
        total: q.total,
        formatted: new Intl.NumberFormat(t.market.locale, { style: "currency", currency: q.currency }).format(q.total),
        lines: q.lines,
        surcharge: q.surcharge || null,
      };
    });
    const unit = t.distanceUnit;
    res.json({
      currency: t.currency,
      distance: { value: Math.round((unit === "mi" ? distanceKm / KM_PER_MILE : distanceKm) * 10) / 10, unit },
      distanceKm,
      options,
    });
  } catch (err) {
    next(err);
  }
});

/* ---------------------------- Accounts ---------------------------- */

async function findPassenger(companyId, email) {
  const [p] = await query("passengers", {
    query: "SELECT * FROM c WHERE c.companyId = @c AND c.email = @e AND NOT IS_DEFINED(c.deletedAt)",
    parameters: [
      { name: "@c", value: companyId },
      { name: "@e", value: email },
    ],
  });
  return p || null;
}

/** POST /operators/:slug/auth/register — body { name, email, phone, password } */
router.post("/auth/register", loginLimiter({ perIp: 10, handleOf: (b) => normEmail(b.email) }), async (req, res, next) => {
  try {
    const { name, phone, password } = req.body || {};
    const email = normEmail(req.body?.email);
    if (!str(name)) return res.status(400).json({ error: "Enter your name" });
    if (!EMAIL_RE.test(email)) return res.status(400).json({ error: "Enter a valid email address" });
    if (String(password || "").length < 8) return res.status(400).json({ error: "Use a password of at least 8 characters" });
    const check = validatePhone(phone, { country: req.company.country });
    if (!check.ok) return res.status(400).json({ error: check.error });
    if (await findPassenger(req.company.id, email)) return res.status(409).json({ error: "You already have an account. Sign in instead." });
    const { salt, hash } = hashPassword(password);
    const now = new Date().toISOString();
    const pending = newVerification({
      id: `P-${randomUUID()}`,
      companyId: req.company.id,
      name: str(name, 80),
      email,
      phone: str(phone, 30),
      phoneE164: check.e164 || null,
      passwordSalt: salt,
      passwordHash: hash,
      tokenVersion: 1,
      places: [],
      devices: [],
      createdAt: now,
      updatedAt: now,
    });
    const p = pending.doc;
    await container("passengers").items.create(p);
    await sendEmail(req.company.id, { to: email, ...verificationEmail(pending.code, brandOf(req.company)), kind: "verify-email" });
    await audit(req, "passenger.register", { companyId: req.company.id, passengerId: p.id });
    res.status(201).json({ ...sessionFor(p, req.company), verificationRequired: true, ...(exposeCodes() ? { devCode: pending.code } : {}) });
  } catch (err) {
    next(err);
  }
});

/** POST /operators/:slug/auth/login — body { email, password } */
router.post("/auth/login", loginLimiter({ handleOf: (b) => normEmail(b.email) }), async (req, res, next) => {
  try {
    const p = await findPassenger(req.company.id, normEmail(req.body?.email));
    if (!p || !verifyPassword(req.body?.password, p.passwordSalt, p.passwordHash)) {
      return res.status(401).json({ error: "Wrong email or password" });
    }
    res.json(sessionFor(p, req.company));
  } catch (err) {
    next(err);
  }
});

/** POST /operators/:slug/auth/forgot-password — body { email }. Same answer whether or not the account exists. */
router.post("/auth/forgot-password", loginLimiter({ perIp: 10, perHandle: 3, handleOf: (b) => normEmail(b.email) }), async (req, res, next) => {
  try {
    const p = await findPassenger(req.company.id, normEmail(req.body?.email));
    if (p && !resetWait(p)) {
      const r = newResetCode(p);
      await container("passengers").items.upsert(r.doc);
      await sendEmail(req.company.id, { to: p.email, ...resetEmail(r.code, brandOf(req.company)), kind: "password-reset" });
      if (exposeCodes()) return res.json({ sent: true, devCode: r.code });
    }
    res.json({ sent: true });
  } catch (err) {
    next(err);
  }
});

/** POST /operators/:slug/auth/reset-password — body { email, code, newPassword }. Signs in; other sessions end. */
router.post("/auth/reset-password", loginLimiter({ perIp: 20, perHandle: 8, handleOf: (b) => normEmail(b.email) }), async (req, res, next) => {
  try {
    if (String(req.body?.newPassword || "").length < 8) return res.status(400).json({ error: "Use a password of at least 8 characters" });
    const p = await findPassenger(req.company.id, normEmail(req.body?.email));
    if (!p) return res.status(400).json({ error: "That code is not right", code: "INVALID_CODE" });
    const result = checkResetCode(p, req.body?.code);
    if (!result.ok) {
      if (result.doc !== p) await container("passengers").items.upsert(result.doc);
      return res.status(400).json({ error: result.error, code: "INVALID_CODE" });
    }
    const { salt, hash } = hashPassword(req.body.newPassword);
    const saved = { ...result.doc, passwordSalt: salt, passwordHash: hash, tokenVersion: (p.tokenVersion || 1) + 1, updatedAt: new Date().toISOString() };
    await container("passengers").items.upsert(saved);
    res.json(sessionFor(saved, req.company));
  } catch (err) {
    next(err);
  }
});

/* ------------------------- Address search ------------------------- */

/**
 * Google Places (New) through the server, so the app ships no Google key. Uses
 * GOOGLE_PLACES_SERVER_KEY (a key restricted by API, not by website), else
 * GOOGLE_MAPS_API_KEY. Pass the same sessionToken (any random string, e.g. a
 * UUID) to autocomplete and details for one search, so Google bills it as one.
 */
const placesKey = () => process.env.GOOGLE_PLACES_SERVER_KEY || config.googleMaps.apiKey;
const searchLimit = loginLimiter({ perIp: 300, perHandle: 300, handleOf: () => "" });

async function google(path, { method = "GET", body, fields }) {
  if (!placesKey()) throw fail(503, "Address search is not set up on the server");
  const res = await fetch(`https://places.googleapis.com/v1/${path}`, {
    method,
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": placesKey(), "X-Goog-FieldMask": fields },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(8_000),
  }).catch(() => null);
  if (!res) throw fail(503, "Address search is not responding. Try again.");
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error("places:", res.status, json.error?.message);
    throw fail(res.status === 400 || res.status === 404 ? 404 : 503, res.status === 404 ? "Place not found" : "Address search is unavailable right now");
  }
  return json;
}

/** GET /operators/:slug/places/autocomplete?q=&lat=&lng=&sessionToken= → { suggestions: [{ placeId, title, subtitle }] } */
router.get("/places/autocomplete", searchLimit, async (req, res, next) => {
  try {
    const q = str(req.query.q, 120);
    if (q.length < 2) return res.json({ suggestions: [] });
    const region = companyContext(req.company).mapsRegion;
    const here = point({ lat: req.query.lat, lng: req.query.lng });
    const json = await google("places:autocomplete", {
      method: "POST",
      fields: "suggestions.placePrediction.placeId,suggestions.placePrediction.structuredFormat",
      body: {
        input: q,
        sessionToken: str(req.query.sessionToken, 100) || undefined,
        includedRegionCodes: region ? [region.toLowerCase()] : undefined,
        regionCode: region ? region.toLowerCase() : undefined,
        languageCode: "en",
        locationBias: here ? { circle: { center: { latitude: here.lat, longitude: here.lng }, radius: 50000 } } : undefined,
      },
    });
    res.json({
      suggestions: (json.suggestions || [])
        .map((s) => s.placePrediction)
        .filter(Boolean)
        .map((p) => ({ placeId: p.placeId, title: p.structuredFormat?.mainText?.text || "", subtitle: p.structuredFormat?.secondaryText?.text || "" })),
    });
  } catch (err) {
    next(err);
  }
});

/** GET /operators/:slug/places/:placeId?sessionToken= → { placeId, name, address, lat, lng, types } */
router.get("/places/:placeId", searchLimit, async (req, res, next) => {
  try {
    const id = String(req.params.placeId || "");
    if (!/^[A-Za-z0-9_-]{10,300}$/.test(id)) return res.status(400).json({ error: "That place id is not valid" });
    const token = str(req.query.sessionToken, 100);
    const p = await google(`places/${id}${token ? `?sessionToken=${encodeURIComponent(token)}` : ""}`, { fields: "id,displayName,formattedAddress,location,types" });
    res.json({ placeId: p.id, name: p.displayName?.text || "", address: p.formattedAddress || "", lat: p.location?.latitude ?? null, lng: p.location?.longitude ?? null, types: p.types || [] });
  } catch (err) {
    next(err);
  }
});

router.use(["/me", "/bookings", "/devices", "/auth/logout-all", "/auth/verify-email", "/auth/resend-verification"], requirePassenger);

/** POST /operators/:slug/auth/verify-email — body { code } → { passenger } */
router.post("/auth/verify-email", loginLimiter({ perIp: 30, perHandle: 10, handleOf: () => "" }), async (req, res, next) => {
  try {
    const result = checkCode(req.passenger, req.body?.code);
    if (result.doc !== req.passenger) await container("passengers").items.upsert(result.doc);
    if (!result.ok) return res.status(400).json({ error: result.error, code: "INVALID_CODE" });
    res.json({ passenger: publicPassenger(result.doc) });
  } catch (err) {
    next(err);
  }
});

/** POST /operators/:slug/auth/resend-verification — a new code, at most once a minute. */
router.post("/auth/resend-verification", async (req, res, next) => {
  try {
    const p = req.passenger;
    if (isVerified(p)) return res.json({ sent: false, alreadyVerified: true });
    const wait = resendWait(p);
    if (wait) return res.status(429).set("Retry-After", String(wait)).json({ error: `Wait ${wait} seconds before asking for another code` });
    const fresh = newVerification(p);
    await container("passengers").items.upsert(fresh.doc);
    await sendEmail(req.company.id, { to: p.email, ...verificationEmail(fresh.code, brandOf(req.company)), kind: "verify-email" });
    res.json({ sent: true, ...(exposeCodes() ? { devCode: fresh.code } : {}) });
  } catch (err) {
    next(err);
  }
});

/** GET /operators/:slug/me */
router.get("/me", (req, res) => res.json(publicPassenger(req.passenger)));

/** PATCH /operators/:slug/me — body { name?, phone?, currentPassword + newPassword? } */
router.patch("/me", async (req, res, next) => {
  try {
    const p = { ...req.passenger, updatedAt: new Date().toISOString() };
    const b = req.body || {};
    if (b.name !== undefined) {
      if (!str(b.name)) return res.status(400).json({ error: "Enter your name" });
      p.name = str(b.name, 80);
    }
    if (b.phone !== undefined) {
      const check = validatePhone(b.phone, { country: req.company.country });
      if (!check.ok) return res.status(400).json({ error: check.error });
      Object.assign(p, { phone: str(b.phone, 30), phoneE164: check.e164 || null });
    }
    if (b.newPassword !== undefined) {
      if (!verifyPassword(b.currentPassword, p.passwordSalt, p.passwordHash)) return res.status(400).json({ error: "Your current password is not right" });
      if (String(b.newPassword).length < 8) return res.status(400).json({ error: "Use a password of at least 8 characters" });
      const { salt, hash } = hashPassword(b.newPassword);
      Object.assign(p, { passwordSalt: salt, passwordHash: hash, tokenVersion: (p.tokenVersion || 1) + 1 });
    }
    await container("passengers").items.upsert(p);
    res.json({ passenger: publicPassenger(p), ...(b.newPassword !== undefined ? sessionFor(p, req.company) : {}) });
  } catch (err) {
    next(err);
  }
});

/** POST /operators/:slug/auth/logout-all — ends every session of this passenger. */
router.post("/auth/logout-all", async (req, res, next) => {
  try {
    await container("passengers").items.upsert({ ...req.passenger, tokenVersion: (req.passenger.tokenVersion || 1) + 1, devices: [] });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /operators/:slug/me — body { password }. Deletes the account (app
 * stores require this). Past bookings stay as licensing records, keeping the
 * name and phone as the licence requires; open bookings must be cancelled first.
 */
router.delete("/me", async (req, res, next) => {
  try {
    if (!verifyPassword(req.body?.password, req.passenger.passwordSalt, req.passenger.passwordHash)) {
      return res.status(400).json({ error: "Enter your password to delete your account" });
    }
    const open = await query("bookings", {
      query: "SELECT VALUE COUNT(1) FROM c WHERE c.companyId = @c AND c.passengerId = @p AND ARRAY_CONTAINS(@open, c.status)",
      parameters: [
        { name: "@c", value: req.company.id },
        { name: "@p", value: req.passenger.id },
        { name: "@open", value: OPEN },
      ],
    });
    if (open[0] > 0) return res.status(409).json({ error: "Cancel or finish your open bookings before deleting your account" });
    await container("passengers").item(req.passenger.id, req.company.id).delete();
    await audit(req, "passenger.delete", { passengerId: req.passenger.id });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

/** PUT /operators/:slug/places — body { places: [{ label, address, lat, lng }] } (home, work, favourites; up to 10). */
router.put("/places", requirePassenger, async (req, res, next) => {
  try {
    const places = (Array.isArray(req.body?.places) ? req.body.places : [])
      .slice(0, 10)
      .map((x) => ({ label: str(x.label, 30), address: str(x.address, 200), ...(point(x) || {}) }))
      .filter((x) => x.label && x.address && x.lat != null);
    await container("passengers").items.upsert({ ...req.passenger, places, updatedAt: new Date().toISOString() });
    res.json({ places });
  } catch (err) {
    next(err);
  }
});

/** POST /operators/:slug/devices — body { pushToken, platform } — registers a phone for ride notifications. */
router.post("/devices", async (req, res, next) => {
  try {
    const token = str(req.body?.pushToken, 300);
    if (!token) return res.status(400).json({ error: "pushToken is required" });
    const platform = ["ios", "android", "web"].includes(req.body?.platform) ? req.body.platform : "unknown";
    const devices = [{ pushToken: token, platform, at: new Date().toISOString() }, ...(req.passenger.devices || []).filter((d) => d.pushToken !== token)].slice(0, 5);
    await container("passengers").items.upsert({ ...req.passenger, devices });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/* ---------------------------- Rides ---------------------------- */

/**
 * POST /operators/:slug/bookings — body { pickup, pickupLocation, dropoff, dropoffLocation,
 * distanceKm?, vehicleType, pickupAt? (ISO; blank = now), passengers?, luggage?, extras?,
 * notes?, flightNumber?, paymentMethod? ("cash" | "card") }
 */
router.post("/bookings", loginLimiter({ perIp: 30, perHandle: 20, handleOf: () => "" }), async (req, res, next) => {
  try {
    if (!isVerified(req.passenger)) return notVerified(res);
    const b = req.body || {};
    if (!point(b.pickupLocation) || !point(b.dropoffLocation)) throw fail(400, "Choose your pick-up and destination from the list");
    const distanceKm = journeyKm(b);
    const booking = await createBooking(
      req,
      req.company,
      {
        customer: req.passenger.name,
        phone: req.passenger.phone,
        email: req.passenger.email,
        pickup: b.pickup,
        dropoff: b.dropoff,
        pickupLocation: b.pickupLocation,
        dropoffLocation: b.dropoffLocation,
        distanceKm,
        vehicleType: b.vehicleType,
        pickupAt: b.pickupAt,
        passengers: b.passengers,
        luggage: b.luggage,
        extras: b.extras,
        notes: b.notes,
        flightNumber: b.flightNumber,
        paymentMethod: b.paymentMethod === "card" ? "card" : "cash",
        assignMode: "auto",
      },
      { source: "app", allowFareOverride: false, extra: { passengerId: req.passenger.id } },
    );
    res.status(201).json(await rideView(booking, req.company, { withDriverLocation: true }));
  } catch (err) {
    next(err);
  }
});

/** GET /operators/:slug/bookings?scope=active|upcoming|past&limit= */
router.get("/bookings", async (req, res, next) => {
  try {
    const scope = ["active", "upcoming", "past"].includes(req.query.scope) ? req.query.scope : "all";
    let sql = "SELECT * FROM c WHERE c.companyId = @c AND c.passengerId = @p";
    if (scope === "active") sql += " AND ARRAY_CONTAINS(@live, c.status)";
    if (scope === "upcoming") sql += " AND c.status = 'scheduled'";
    if (scope === "past") sql += " AND NOT ARRAY_CONTAINS(@open, c.status)";
    sql += scope === "upcoming" ? " ORDER BY c.pickupAt ASC" : " ORDER BY c.createdAt DESC";
    const rows = await query("bookings", {
      query: sql,
      parameters: [
        { name: "@c", value: req.company.id },
        { name: "@p", value: req.passenger.id },
        { name: "@live", value: ["waiting", "assigned", "arrived", "in-progress"] },
        { name: "@open", value: OPEN },
      ],
    });
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
    res.json(await Promise.all(rows.slice(0, limit).map((b) => rideView(b, req.company))));
  } catch (err) {
    next(err);
  }
});

/** GET /operators/:slug/bookings/:id — includes the driver's live position and ETA while they are on the way. Poll every 5–10 s. */
router.get("/bookings/:id", async (req, res, next) => {
  try {
    res.json(await rideView(await myBooking(req), req.company, { withDriverLocation: true }));
  } catch (err) {
    next(err);
  }
});

/** POST /operators/:slug/bookings/:id/cancel — body { reason? }. Only before the driver arrives. */
router.post("/bookings/:id/cancel", async (req, res, next) => {
  try {
    const b = await myBooking(req);
    if (!PASSENGER_CAN_CANCEL.includes(b.status)) {
      return res.status(409).json({ error: b.status === "arrived" ? "Your driver is already here. Call the office to cancel." : "This booking can no longer be cancelled" });
    }
    const saved = await changeStatus(req, req.company, b, "cancelled", { reason: str(req.body?.reason, 150) || "Cancelled by passenger in the app" });
    res.json(await rideView(saved, req.company));
  } catch (err) {
    next(err);
  }
});

/** POST /operators/:slug/bookings/:id/rating — body { stars: 1-5, comment? }. Completed rides only. */
router.post("/bookings/:id/rating", async (req, res, next) => {
  try {
    const b = await myBooking(req);
    if (b.status !== "completed") return res.status(409).json({ error: "You can rate a ride once it is finished" });
    const stars = Math.round(Number(req.body?.stars));
    if (!(stars >= 1 && stars <= 5)) return res.status(400).json({ error: "Give 1 to 5 stars" });
    const passengerRating = { stars, comment: str(req.body?.comment, 500), at: new Date().toISOString() };
    const { resource } = await container("bookings").items.upsert({ ...b, passengerRating });
    res.json(await rideView(resource, req.company));
  } catch (err) {
    next(err);
  }
});

export default router;
