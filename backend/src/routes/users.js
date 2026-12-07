import { Router } from "express";
import { requireRole } from "../auth.js";
import { container, query, readItem } from "../cosmos.js";
import { hashPassword } from "../password.js";
import { publicUser } from "../present.js";
import { EMAIL_RE, findUserByEmail, normEmail } from "./auth.js";

/**
 * Staff accounts of one operator. Mounted behind requireOperator.
 *
 *   owner      everything, including billing and closing the account
 *   admin      everything except billing
 *   dispatcher bookings and drivers
 */
export const ROLES = ["owner", "admin", "dispatcher"];

const router = Router();

/** GET /api/users — the company's staff. */
router.get("/", async (req, res, next) => {
  try {
    const rows = await query("users", {
      query: "SELECT * FROM c WHERE c.companyId = @companyId ORDER BY c.createdAt",
      parameters: [{ name: "@companyId", value: req.auth.companyId }],
    });
    res.json(rows.map(publicUser));
  } catch (err) {
    next(err);
  }
});

/** POST /api/users — add a staff member. body { name, email, role, password } */
router.post("/", requireRole("owner", "admin"), async (req, res, next) => {
  try {
    const { name, email, role = "dispatcher", password } = req.body || {};
    if (!name || !EMAIL_RE.test(normEmail(email))) {
      return res.status(400).json({ error: "A name and a valid email are required" });
    }
    if (!ROLES.includes(role)) return res.status(400).json({ error: "Unknown role" });
    if (role === "owner" && req.auth.role !== "owner") {
      return res.status(403).json({ error: "Only an owner can add another owner" });
    }
    if (String(password || "").length < 8) {
      return res.status(400).json({ error: "Set a temporary password of at least 8 characters" });
    }
    if (await findUserByEmail(email)) {
      return res.status(409).json({ error: "Someone already uses that email" });
    }
    const { salt, hash } = hashPassword(password);
    const { resource } = await container("users").items.create({
      id: `U-${Date.now().toString(36).toUpperCase()}`,
      companyId: req.auth.companyId,
      email: normEmail(email),
      name,
      role,
      passwordSalt: salt,
      passwordHash: hash,
      createdAt: new Date().toISOString(),
      createdBy: req.auth.userId,
      emailVerified: true,
    });
    res.status(201).json(publicUser(resource));
  } catch (err) {
    next(err);
  }
});

/** PATCH /api/users/:id — change role, name, disable, or reset password. */
router.patch("/:id", requireRole("owner", "admin"), async (req, res, next) => {
  try {
    const user = await readItem("users", req.params.id, req.auth.companyId);
    if (!user) return res.status(404).json({ error: "User not found" });

    const { name, role, disabled, password } = req.body || {};
    const patch = {};
    if (name) patch.name = name;
    if (role !== undefined) {
      if (!ROLES.includes(role)) return res.status(400).json({ error: "Unknown role" });
      if ((role === "owner" || user.role === "owner") && req.auth.role !== "owner") {
        return res.status(403).json({ error: "Only an owner can change an owner" });
      }
      patch.role = role;
    }
    if (disabled !== undefined) {
      if (user.id === req.auth.userId) return res.status(400).json({ error: "You cannot disable yourself" });
      patch.disabled = Boolean(disabled);
    }
    if (password) {
      if (String(password).length < 8) {
        return res.status(400).json({ error: "Passwords need at least 8 characters" });
      }
      const { salt, hash } = hashPassword(password);
      Object.assign(patch, { passwordSalt: salt, passwordHash: hash });
    }

    // Never leave a company without an active owner.
    if ((patch.role && patch.role !== "owner") || patch.disabled) {
      if (user.role === "owner") {
        const owners = await query("users", {
          query:
            "SELECT VALUE COUNT(1) FROM c WHERE c.companyId = @c AND c.role = 'owner' AND NOT (c.disabled = true)",
          parameters: [{ name: "@c", value: req.auth.companyId }],
        });
        if (owners[0] <= 1) return res.status(400).json({ error: "The company needs at least one owner" });
      }
    }

    const { resource } = await container("users").items.upsert({
      ...user,
      ...patch,
      updatedAt: new Date().toISOString(),
    });
    res.json(publicUser(resource));
  } catch (err) {
    next(err);
  }
});

export default router;
