import { Router } from "express";
import { issueToken, requireOperator } from "../auth.js";
import { config } from "../config.js";
import { container, query, readItem, upsert } from "../cosmos.js";
import { getCurrency } from "../currency.js";
import { hashPassword, verifyPassword } from "../password.js";
import { validatePhone } from "../phone.js";
import { publicCompany, publicUser } from "../present.js";
import { loginLimiter } from "../rateLimit.js";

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

export const normEmail = (e) => String(e || "").trim().toLowerCase();
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function findUserByEmail(email) {
  const rows = await query("users", {
    query: "SELECT * FROM c WHERE c.email = @email",
    parameters: [{ name: "@email", value: normEmail(email) }],
  });
  return rows[0] || null;
}

async function findLegacyCompany(email) {
  const rows = await query("companies", {
    query: "SELECT * FROM c WHERE c.email = @email AND IS_DEFINED(c.passwordHash)",
    parameters: [{ name: "@email", value: normEmail(email) }],
  });
  return rows[0] || null;
}

/**
 * Accounts created before staff users existed kept the password on the company
 * document. On their first sign-in they become the company's owner user.
 */
async function migrateLegacyOwner(company) {
  const user = await upsert("users", {
    id: `U-${company.id}`,
    companyId: company.id,
    email: normEmail(company.email),
    name: company.contactName || company.name,
    role: "owner",
    passwordSalt: company.passwordSalt,
    passwordHash: company.passwordHash,
    createdAt: company.createdAt || new Date().toISOString(),
  });
  const { passwordSalt: _s, passwordHash: _h, ...rest } = company;
  await container("companies").items.upsert(rest);
  return user;
}

/** The signed-in response every operator login shares. */
export function session(user, company) {
  return {
    token: issueToken({ kind: "operator", companyId: company.id, userId: user.id, role: user.role }),
    user: publicUser(user),
    company: publicCompany(company),
  };
}

/** Hook for later stages (country defaults, trial, tariffs) to fill a new company. */
export const companyDefaults = [];

/** POST /api/auth/signup — creates a fleet operator account and its owner. */
router.post(
  "/signup",
  loginLimiter({ perIp: 10, handleOf: (b) => normEmail(b.email) }),
  async (req, res, next) => {
    try {
      const { company, email, phone, password, plan, displayCurrency, name, country } = req.body || {};
      if (!company || !email || !password) {
        return res.status(400).json({ error: "Company name, email and password are required" });
      }
      if (!EMAIL_RE.test(normEmail(email))) {
        return res.status(400).json({ error: "Enter a valid email address" });
      }
      if (String(password).length < 8) {
        return res.status(400).json({ error: "Use a password of at least 8 characters" });
      }
      const phoneCheck = validatePhone(phone, { required: false, country });
      if (!phoneCheck.ok) return res.status(400).json({ error: phoneCheck.error });

      if ((await findUserByEmail(email)) || (await findLegacyCompany(email))) {
        return res.status(409).json({ error: "An account with that email already exists" });
      }
      const currency = (await getCurrency(displayCurrency)) || (await getCurrency(config.baseCurrency));

      let id = slugify(company);
      if (await readItem("companies", id, id)) id = `${id}-${Date.now().toString(36)}`;

      const now = new Date().toISOString();
      let companyDoc = {
        id,
        name: company,
        email: normEmail(email),
        phone: phoneCheck.digits ? phone : null,
        country: country || null,
        plan: plan || "growth",
        displayCurrency: currency.code,
        baseCurrency: config.baseCurrency,
        createdAt: now,
      };
      for (const fill of companyDefaults) companyDoc = await fill(companyDoc, req.body || {});
      companyDoc = await upsert("companies", companyDoc);

      const { salt, hash } = hashPassword(password);
      const user = await upsert("users", {
        id: `U-${Date.now().toString(36).toUpperCase()}`,
        companyId: id,
        email: normEmail(email),
        name: name || company,
        role: "owner",
        passwordSalt: salt,
        passwordHash: hash,
        createdAt: now,
      });
      res.status(201).json(session(user, companyDoc));
    } catch (err) {
      next(err);
    }
  },
);

/** POST /api/auth/login — body { email, password } */
router.post(
  "/login",
  loginLimiter({ handleOf: (b) => normEmail(b.email) }),
  async (req, res, next) => {
    try {
      const { email, password } = req.body || {};
      let user = await findUserByEmail(email);

      if (!user) {
        const legacy = await findLegacyCompany(email);
        if (legacy && verifyPassword(password, legacy.passwordSalt, legacy.passwordHash)) {
          user = await migrateLegacyOwner(legacy);
        }
      }
      if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
        return res.status(401).json({ error: "Invalid email or password" });
      }
      if (user.disabled) return res.status(403).json({ error: "This user has been disabled" });

      const company = await readItem("companies", user.companyId, user.companyId);
      if (!company) return res.status(401).json({ error: "Invalid email or password" });
      if (company.suspended) {
        return res.status(403).json({ error: "This account is suspended. Contact FleetLine support." });
      }
      await container("users").items.upsert({ ...user, lastLoginAt: new Date().toISOString() });
      res.json(session(user, company));
    } catch (err) {
      next(err);
    }
  },
);

/** GET /api/auth/me — the signed-in user and their company, refreshed. */
router.get("/me", requireOperator, async (req, res, next) => {
  try {
    const [user, company] = await Promise.all([
      readItem("users", req.auth.userId, req.auth.companyId),
      readItem("companies", req.auth.companyId, req.auth.companyId),
    ]);
    if (!user || !company || user.disabled || company.suspended) {
      return res.status(401).json({ error: "Please sign in again" });
    }
    res.json({ user: publicUser(user), company: publicCompany(company) });
  } catch (err) {
    next(err);
  }
});

/** Company fields only an owner or admin may change. Later stages add to this. */
export const OWNER_FIELDS = ["name", "phone", "address", "website"];

/** PATCH /api/auth/company — update the signed-in company's profile. */
router.patch(["/company", "/company/:id"], requireOperator, async (req, res, next) => {
  try {
    const id = req.auth.companyId;
    const existing = await readItem("companies", id, id);
    if (!existing) return res.status(404).json({ error: "Company not found" });

    const patch = {};
    // Any staff member may switch the dashboard's display currency.
    if (req.body?.displayCurrency) {
      const cur = await getCurrency(req.body.displayCurrency);
      if (!cur) return res.status(400).json({ error: "Unknown currency" });
      patch.displayCurrency = cur.code;
    }
    const touched = OWNER_FIELDS.filter((k) => req.body?.[k] !== undefined);
    if (touched.length && !["owner", "admin"].includes(req.auth.role)) {
      return res.status(403).json({ error: "Only an owner or admin can change company details" });
    }
    for (const k of touched) patch[k] = req.body[k];

    const saved = await container("companies")
      .items.upsert({ ...existing, ...patch, updatedAt: new Date().toISOString() })
      .then((r) => r.resource);
    res.json({ company: publicCompany(saved) });
  } catch (err) {
    next(err);
  }
});

/** POST /api/auth/password — change your own password. */
router.post("/password", requireOperator, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    const user = await readItem("users", req.auth.userId, req.auth.companyId);
    if (!user || !verifyPassword(currentPassword, user.passwordSalt, user.passwordHash)) {
      return res.status(400).json({ error: "Your current password is not right" });
    }
    if (String(newPassword || "").length < 8) {
      return res.status(400).json({ error: "Use a password of at least 8 characters" });
    }
    const { salt, hash } = hashPassword(newPassword);
    await container("users").items.upsert({
      ...user,
      passwordSalt: salt,
      passwordHash: hash,
      updatedAt: new Date().toISOString(),
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
