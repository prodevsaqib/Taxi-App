import { Router } from "express";
import { container, query, readItem } from "../cosmos.js";
import { hashPassword } from "../password.js";
import { normalizePhone, validatePhone } from "../phone.js";
import { publicDriver } from "../present.js";

const router = Router();

/** Phone is the driver's login handle, so it must be unique across companies. */
export async function findByPhone(phoneDigits) {
  const rows = await query("drivers", {
    query: "SELECT * FROM c WHERE c.phoneDigits = @phone",
    parameters: [{ name: "@phone", value: phoneDigits }],
  });
  return rows[0] || null;
}

// Also removes the PIN hash — never let credentials reach the browser.
const clean = publicDriver;

/** GET /api/drivers?companyId=&status=&type=&q=&sort=rating|trips */
router.get("/", async (req, res, next) => {
  try {
    const { companyId } = req.auth;
    const { status, type, q, sort = "rating" } = req.query;
    if (!companyId) return res.status(400).json({ error: "companyId is required" });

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
      sql += " AND CONTAINS(LOWER(c.name), @q)";
      parameters.push({ name: "@q", value: String(q).toLowerCase() });
    }
    sql += sort === "trips" ? " ORDER BY c.trips DESC" : " ORDER BY c.rating DESC";

    const rows = await query("drivers", { query: sql, parameters });
    res.json(rows.map(clean));
  } catch (err) {
    next(err);
  }
});

/** POST /api/drivers — driver onboarding. */
router.post("/", async (req, res, next) => {
  try {
    const { companyId } = req.auth;
    const { name, phone, email, cnic, vehicle, plate, type, documents, pin } =
      req.body || {};
    if (!companyId || !name) {
      return res.status(400).json({ error: "companyId and name are required" });
    }
    if (!/^\d{4}$/.test(String(pin ?? ""))) {
      return res.status(400).json({ error: "A 4-digit PIN is required so the driver can log in" });
    }

    // Phone is the driver's login handle, so it must be valid and unique.
    const check = validatePhone(phone);
    if (!check.ok) return res.status(400).json({ error: check.error });
    const phoneDigits = check.digits;

    if (await findByPhone(phoneDigits)) {
      return res.status(409).json({ error: "A driver with that phone number already exists" });
    }

    const { salt, hash } = hashPassword(pin);
    const doc = {
      id: `D-${Date.now().toString(36).toUpperCase()}`,
      companyId,
      name,
      phone: phone || null,
      phoneDigits,
      pinSalt: salt,
      pinHash: hash,
      email: email || null,
      cnic: cnic || null,
      vehicle: vehicle || null,
      plate: plate || null,
      type: type || "Sedan",
      rating: 5,
      trips: 0,
      status: "offline",
      documents: documents || { license: false, registration: false, cnicCopy: false },
      createdAt: new Date().toISOString(),
    };
    const { resource } = await container("drivers").items.create(doc);
    res.status(201).json(clean(resource));
  } catch (err) {
    next(err);
  }
});

/** PATCH /api/drivers/:id?companyId= — status/detail updates. */
router.patch("/:id", async (req, res, next) => {
  try {
    const { companyId } = req.auth;
    if (!companyId) return res.status(400).json({ error: "companyId is required" });

    const existing = await readItem("drivers", req.params.id, companyId);
    if (!existing) return res.status(404).json({ error: "Driver not found" });

    // Allowlisted so a client can never post pinHash/pinSalt of its own.
    const allowed = ["name", "phone", "email", "vehicle", "plate", "type", "status", "documents"];
    const patch = Object.fromEntries(
      Object.entries(req.body || {}).filter(([k]) => allowed.includes(k)),
    );
    if (patch.phone !== undefined) {
      const check = validatePhone(patch.phone);
      if (!check.ok) return res.status(400).json({ error: check.error });
      // Changing a number must not collide with another driver's login.
      const clash = await findByPhone(check.digits);
      if (clash && clash.id !== existing.id) {
        return res.status(409).json({ error: "A driver with that phone number already exists" });
      }
      patch.phoneDigits = check.digits;
    }

    const { resource } = await container("drivers").items.upsert({
      ...existing,
      ...patch,
      updatedAt: new Date().toISOString(),
    });
    res.json(clean(resource));
  } catch (err) {
    next(err);
  }
});

/** PUT /api/drivers/:id/pin?companyId= — dispatcher sets or resets a login PIN. */
router.put("/:id/pin", async (req, res, next) => {
  try {
    const { companyId } = req.auth;
    const { pin } = req.body || {};
    if (!companyId) return res.status(400).json({ error: "companyId is required" });
    if (!/^\d{4}$/.test(String(pin ?? ""))) {
      return res.status(400).json({ error: "PIN must be exactly 4 digits" });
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
    res.json(clean(resource));
  } catch (err) {
    next(err);
  }
});

export default router;
