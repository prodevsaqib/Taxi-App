import { Router } from "express";
import { audit } from "../audit.js";
import { loadCompany } from "../company.js";
import { cleanCompliance, docsFor, driverCompliance } from "../compliance.js";
import { container, query, readItem } from "../cosmos.js";
import { hashPassword } from "../password.js";
import { candidateE164, normalizePhone, validatePhone } from "../phone.js";
import { publicDriver } from "../present.js";
import { enforceLimit } from "../plans.js";

const router = Router();

/**
 * Phone is the driver's login handle, so it must be unique across companies.
 * Matches the E.164 forms the input could mean, and the legacy local digits.
 */
export async function findByPhone(input) {
  const e164 = candidateE164(input);
  const digits = normalizePhone(input);
  const rows = await query("drivers", {
    query: "SELECT * FROM c WHERE ARRAY_CONTAINS(@e164, c.phoneE164) OR c.phoneDigits = @digits",
    parameters: [
      { name: "@e164", value: e164 },
      { name: "@digits", value: digits },
    ],
  });
  return rows;
}

/** A driver as the dashboard sees it: no credentials, plus licensing status. */
export function presentDriver(d, company) {
  return { ...publicDriver(d), compliance: d.compliance || {}, complianceStatus: driverCompliance(d, company) };
}

const VEHICLE_FIELDS = ["make", "model", "colour", "registration", "year", "seats"];
function cleanVehicle(v = {}) {
  const out = {};
  for (const k of VEHICLE_FIELDS) if (v[k] !== undefined) out[k] = String(v[k]).trim().slice(0, 40);
  if (out.registration) out.registration = out.registration.toUpperCase();
  return out;
}

/** GET /api/drivers?status=&type=&q=&sort=rating|trips&compliance=blocked|expiring */
router.get("/", async (req, res, next) => {
  try {
    const { companyId } = req.auth;
    const { status, type, q, sort = "rating", compliance } = req.query;
    const company = await loadCompany(req);

    let sql = "SELECT * FROM c WHERE c.companyId = @companyId";
    const parameters = [{ name: "@companyId", value: companyId }];
    if (status && status !== "all") {
      sql += " AND c.status = @status";
      parameters.push({ name: "@status", value: status });
    }
    if (type && type !== "all") {
      sql += " AND c.type = @type";
      parameters.push({ name: "@type", value: type });
    }
    if (q) {
      sql += " AND (CONTAINS(LOWER(c.name), @q) OR CONTAINS(LOWER(c.callsign), @q) OR CONTAINS(LOWER(c.plate), @q))";
      parameters.push({ name: "@q", value: String(q).toLowerCase() });
    }
    sql += sort === "trips" ? " ORDER BY c.trips DESC" : " ORDER BY c.rating DESC";

    let rows = (await query("drivers", { query: sql, parameters })).map((d) => presentDriver(d, company));
    if (compliance) rows = rows.filter((d) => d.complianceStatus.status === compliance);
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

/** GET /api/drivers/compliance — licensing overview: what is blocked or expiring. */
router.get("/compliance", async (req, res, next) => {
  try {
    const company = await loadCompany(req);
    const rows = await query("drivers", {
      query: "SELECT * FROM c WHERE c.companyId = @companyId",
      parameters: [{ name: "@companyId", value: req.auth.companyId }],
    });
    const drivers = rows.map((d) => presentDriver(d, company));
    const count = (s) => drivers.filter((d) => d.complianceStatus.status === s).length;
    res.json({
      docTypes: docsFor(company),
      summary: { total: drivers.length, compliant: count("compliant"), expiring: count("expiring"), blocked: count("blocked") },
      drivers: drivers
        .filter((d) => d.complianceStatus.issues.length)
        .map((d) => ({ id: d.id, name: d.name, callsign: d.callsign, status: d.complianceStatus.status, issues: d.complianceStatus.issues })),
    });
  } catch (err) {
    next(err);
  }
});

/** GET /api/drivers/:id */
router.get("/:id", async (req, res, next) => {
  try {
    const company = await loadCompany(req);
    const d = await readItem("drivers", req.params.id, req.auth.companyId);
    if (!d) return res.status(404).json({ error: "Driver not found" });
    res.json(presentDriver(d, company));
  } catch (err) {
    next(err);
  }
});

/** POST /api/drivers — driver onboarding. */
router.post("/", async (req, res, next) => {
  try {
    const { companyId } = req.auth;
    const company = await loadCompany(req);
    const { name, phone, email, cnic, vehicle, plate, type, documents, pin, callsign, compliance, commissionRate } =
      req.body || {};
    if (!name) return res.status(400).json({ error: "Driver name is required" });
    if (!/^\d{4,6}$/.test(String(pin ?? ""))) {
      return res.status(400).json({ error: "A 4 to 6 digit PIN is required so the driver can log in" });
    }
    await enforceLimit(company, "drivers");

    const check = validatePhone(phone, { country: company.country });
    if (!check.ok) return res.status(400).json({ error: check.error });
    if ((await findByPhone(phone)).length) {
      return res.status(409).json({ error: "A driver with that phone number already exists" });
    }

    const { salt, hash } = hashPassword(pin);
    const vehicleObj = typeof vehicle === "object" && vehicle ? cleanVehicle(vehicle) : null;
    const doc = {
      id: `D-${Date.now().toString(36).toUpperCase()}`,
      companyId,
      name: String(name).trim(),
      callsign: callsign ? String(callsign).trim().slice(0, 10) : null,
      phone: phone || null,
      phoneDigits: check.digits,
      phoneE164: check.e164,
      pinSalt: salt,
      pinHash: hash,
      email: email || null,
      cnic: cnic || null,
      vehicle: vehicleObj ? [vehicleObj.make, vehicleObj.model].filter(Boolean).join(" ") || null : vehicle || null,
      vehicleDetails: vehicleObj,
      plate: plate || vehicleObj?.registration || null,
      type: type || company?.vehicleTypes?.[0]?.id || "Saloon",
      commissionRate: Number.isFinite(Number(commissionRate)) ? Number(commissionRate) : null,
      rating: 5,
      trips: 0,
      status: "offline",
      documents: documents || {},
      compliance: cleanCompliance(compliance, company),
      createdAt: new Date().toISOString(),
    };
    const { resource } = await container("drivers").items.create(doc);
    await audit(req, "driver.create", { driverId: doc.id, name: doc.name });
    res.status(201).json(presentDriver(resource, company));
  } catch (err) {
    next(err);
  }
});

/** PATCH /api/drivers/:id — status/detail/compliance updates. */
router.patch("/:id", async (req, res, next) => {
  try {
    const { companyId } = req.auth;
    const company = await loadCompany(req);
    const existing = await readItem("drivers", req.params.id, companyId);
    if (!existing) return res.status(404).json({ error: "Driver not found" });

    // Allowlisted so a client can never post pinHash/pinSalt of its own.
    const allowed = ["name", "phone", "email", "vehicle", "plate", "type", "status", "documents", "callsign", "suspended", "commissionRate", "notes"];
    const patch = Object.fromEntries(Object.entries(req.body || {}).filter(([k]) => allowed.includes(k)));
    if (patch.phone !== undefined) {
      const check = validatePhone(patch.phone, { country: company.country });
      if (!check.ok) return res.status(400).json({ error: check.error });
      const clash = (await findByPhone(patch.phone)).find((d) => d.id !== existing.id);
      if (clash) return res.status(409).json({ error: "A driver with that phone number already exists" });
      patch.phoneDigits = check.digits;
      patch.phoneE164 = check.e164;
    }
    if (req.body?.vehicleDetails) {
      patch.vehicleDetails = { ...(existing.vehicleDetails || {}), ...cleanVehicle(req.body.vehicleDetails) };
      patch.vehicle = [patch.vehicleDetails.make, patch.vehicleDetails.model].filter(Boolean).join(" ") || existing.vehicle;
      if (patch.vehicleDetails.registration) patch.plate = patch.vehicleDetails.registration;
    }
    if (req.body?.compliance) {
      patch.compliance = { ...(existing.compliance || {}), ...cleanCompliance(req.body.compliance, company) };
    }
    if (patch.suspended !== undefined) patch.suspended = Boolean(patch.suspended);

    const next_ = { ...existing, ...patch, updatedAt: new Date().toISOString() };
    // A driver cannot be put on the waiting list while their licensing is not in order.
    if (patch.status === "waiting" && !driverCompliance(next_, company).ok) {
      return res.status(409).json({ error: `${existing.name} cannot go available: licensing documents need attention` });
    }
    const { resource } = await container("drivers").items.upsert(next_);
    if (patch.compliance || patch.suspended !== undefined) {
      await audit(req, "driver.compliance", { driverId: existing.id, suspended: patch.suspended });
    }
    res.json(presentDriver(resource, company));
  } catch (err) {
    next(err);
  }
});

/** PUT /api/drivers/:id/pin — dispatcher sets or resets a login PIN. */
router.put("/:id/pin", async (req, res, next) => {
  try {
    const { companyId } = req.auth;
    const company = await loadCompany(req);
    const { pin } = req.body || {};
    if (!/^\d{4,6}$/.test(String(pin ?? ""))) {
      return res.status(400).json({ error: "PIN must be 4 to 6 digits" });
    }
    const existing = await readItem("drivers", req.params.id, companyId);
    if (!existing) return res.status(404).json({ error: "Driver not found" });

    const { salt, hash } = hashPassword(pin);
    const { resource } = await container("drivers").items.upsert({
      ...existing,
      pinSalt: salt,
      pinHash: hash,
      updatedAt: new Date().toISOString(),
    });
    await audit(req, "driver.pin-reset", { driverId: existing.id });
    res.json(presentDriver(resource, company));
  } catch (err) {
    next(err);
  }
});

export default router;
