import { Router } from "express";
import { config } from "../config.js";
import { container, query, readItem, upsert } from "../cosmos.js";
import { getCurrency } from "../currency.js";
import { hashPassword, verifyPassword } from "../password.js";
import { validatePhone } from "../phone.js";
import { publicCompany } from "../present.js";

const router = Router();

function slugify(name) {
  return (
    String(name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "company"
  );
}

async function findByEmail(email) {
  const rows = await query("companies", {
    query: "SELECT * FROM c WHERE c.email = @email",
    parameters: [{ name: "@email", value: String(email || "").toLowerCase() }],
  });
  return rows[0] || null;
}

/** POST /api/auth/signup — creates a fleet operator account. */
router.post("/signup", async (req, res, next) => {
  try {
    const { company, email, phone, password, plan, displayCurrency } = req.body || {};
    if (!company || !email || !password) {
      return res.status(400).json({ error: "company, email and password are required" });
    }
    // Company phone is optional, but must be sane when supplied.
    const phoneCheck = validatePhone(phone, { required: false });
    if (!phoneCheck.ok) return res.status(400).json({ error: phoneCheck.error });

    if (await findByEmail(email)) {
      return res.status(409).json({ error: "An account with that email already exists" });
    }
    const currency = (await getCurrency(displayCurrency)) || (await getCurrency(config.baseCurrency));

    let id = slugify(company);
    if (await readItem("companies", id, id)) id = `${id}-${Date.now().toString(36)}`;

    const { salt, hash } = hashPassword(password);
    const doc = await upsert("companies", {
      id,
      name: company,
      email: String(email).toLowerCase(),
      phone: phoneCheck.digits ? phone : null,
      plan: plan || "growth",
      displayCurrency: currency.code,
      baseCurrency: config.baseCurrency,
      passwordSalt: salt,
      passwordHash: hash,
      createdAt: new Date().toISOString(),
    });
    res.status(201).json({ company: publicCompany(doc) });
  } catch (err) {
    next(err);
  }
});

/** POST /api/auth/login */
router.post("/login", async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    const found = await findByEmail(email);
    if (!found || !verifyPassword(password, found.passwordSalt, found.passwordHash)) {
      return res.status(401).json({ error: "Invalid email or password" });
    }
    res.json({ company: publicCompany(found) });
  } catch (err) {
    next(err);
  }
});

/** PATCH /api/auth/company/:id — update profile settings such as display currency. */
router.patch("/company/:id", async (req, res, next) => {
  try {
    const existing = await readItem("companies", req.params.id, req.params.id);
    if (!existing) return res.status(404).json({ error: "Company not found" });

    const patch = {};
    if (req.body?.name) patch.name = req.body.name;
    if (req.body?.plan) patch.plan = req.body.plan;
    if (req.body?.displayCurrency) {
      const cur = await getCurrency(req.body.displayCurrency);
      if (!cur) return res.status(400).json({ error: "Unknown currency" });
      patch.displayCurrency = cur.code;
    }
    const saved = await container("companies")
      .items.upsert({ ...existing, ...patch, updatedAt: new Date().toISOString() })
      .then((r) => r.resource);
    res.json({ company: publicCompany(saved) });
  } catch (err) {
    next(err);
  }
});

export default router;
