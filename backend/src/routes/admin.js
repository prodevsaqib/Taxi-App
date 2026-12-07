import { Router } from "express";
import { audit, auditLog } from "../audit.js";
import { requirePlatformAdmin } from "../auth.js";
import { container, query, readItem } from "../cosmos.js";
import { GATEWAYS, adminGatewayList, gatewaySettings, saveGatewaySettings } from "../gateways.js";
import { MARKETS } from "../markets.js";
import { PLANS, planById, subscriptionOf } from "../plans.js";
import { publicCompany, publicUser } from "../present.js";

/**
 * FleetLine super-admin console: every tenant, their plan and health, and the
 * levers support needs (suspend, change plan, extend a trial). Every route
 * needs the platform ADMIN_KEY.
 */
const router = Router();
router.use((req, _res, next) => {
  req.adminActor = true;
  next();
});
router.use(requirePlatformAdmin);

async function countBy(containerName) {
  const rows = await query(containerName, { query: "SELECT c.companyId, COUNT(1) AS n FROM c GROUP BY c.companyId" });
  return new Map(rows.map((r) => [r.companyId, r.n]));
}

function mrrOf(company) {
  const sub = subscriptionOf(company);
  if (sub.status !== "active" || sub.provider === "comp") return null;
  const plan = planById(sub.plan);
  const currency = MARKETS[company.country]?.currency || "GBP";
  const amount = plan.prices[currency];
  return amount ? { currency, amount } : null;
}

/** GET /api/admin/overview */
router.get("/overview", async (_req, res, next) => {
  try {
    const companies = await query("companies", { query: "SELECT * FROM c" });
    const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
    const statusCounts = {};
    const mrr = {};
    const byCountry = {};
    for (const c of companies) {
      const s = c.suspended ? "suspended" : subscriptionOf(c).status;
      statusCounts[s] = (statusCounts[s] || 0) + 1;
      byCountry[c.country || "PK"] = (byCountry[c.country || "PK"] || 0) + 1;
      const m = mrrOf(c);
      if (m) mrr[m.currency] = (mrr[m.currency] || 0) + m.amount;
    }
    const [bookings30] = await query("bookings", {
      query: "SELECT VALUE COUNT(1) FROM c WHERE c.createdAt >= @since",
      parameters: [{ name: "@since", value: since }],
    });
    res.json({
      tenants: companies.length,
      signups30: companies.filter((c) => c.createdAt >= since).length,
      statusCounts,
      byCountry,
      mrr,
      bookings30,
    });
  } catch (err) {
    next(err);
  }
});

/** GET /api/admin/companies?q= */
router.get("/companies", async (req, res, next) => {
  try {
    const companies = await query("companies", { query: "SELECT * FROM c ORDER BY c.createdAt DESC" });
    const [drivers, bookings, users] = await Promise.all([countBy("drivers"), countBy("bookings"), countBy("users")]);
    const q = String(req.query.q || "").toLowerCase();
    res.json(
      companies
        .filter((c) => !q || `${c.name} ${c.email} ${c.id}`.toLowerCase().includes(q))
        .map((c) => ({
          id: c.id,
          name: c.name,
          email: c.email,
          country: c.country || "PK",
          createdAt: c.createdAt,
          suspended: Boolean(c.suspended),
          subscription: subscriptionOf(c),
          mrr: mrrOf(c),
          drivers: drivers.get(c.id) || 0,
          bookings: bookings.get(c.id) || 0,
          users: users.get(c.id) || 0,
        })),
    );
  } catch (err) {
    next(err);
  }
});

/** GET /api/admin/companies/:id */
router.get("/companies/:id", async (req, res, next) => {
  try {
    const company = await readItem("companies", req.params.id, req.params.id);
    if (!company) return res.status(404).json({ error: "Company not found" });
    const users = await query("users", {
      query: "SELECT * FROM c WHERE c.companyId = @c",
      parameters: [{ name: "@c", value: company.id }],
    });
    res.json({
      company: publicCompany(company),
      subscription: subscriptionOf(company),
      users: users.map(publicUser),
      audit: await auditLog(company.id, { limit: 50 }),
      plans: PLANS.map((p) => ({ id: p.id, name: p.name })),
    });
  } catch (err) {
    next(err);
  }
});

/** PATCH /api/admin/companies/:id — body { suspended, plan, status, extendTrialDays, note } */
router.patch("/companies/:id", async (req, res, next) => {
  try {
    const company = await readItem("companies", req.params.id, req.params.id);
    if (!company) return res.status(404).json({ error: "Company not found" });
    const b = req.body || {};
    const sub = { ...(company.subscription || { plan: company.plan || "growth", status: "active" }) };
    if (b.plan) sub.plan = planById(b.plan).id;
    if (["trialing", "active", "past_due", "canceled"].includes(b.status)) sub.status = b.status;
    if (b.comp === true) Object.assign(sub, { status: "active", provider: "comp" });
    if (Number(b.extendTrialDays) > 0) {
      const from = Math.max(Date.now(), new Date(sub.trialEndsAt || Date.now()).getTime());
      Object.assign(sub, { status: "trialing", trialEndsAt: new Date(from + Number(b.extendTrialDays) * 86_400_000).toISOString() });
    }
    const patch = { subscription: { ...sub, updatedAt: new Date().toISOString() }, plan: sub.plan };
    if (b.suspended !== undefined) {
      patch.suspended = Boolean(b.suspended);
      patch.suspendedReason = b.suspended ? String(b.note || "").slice(0, 200) : null;
    }
    const { resource } = await container("companies").items.upsert({ ...company, ...patch, updatedAt: new Date().toISOString() });
    await audit(req, "admin.company-update", { companyId: company.id, ...b });
    res.json({ company: publicCompany(resource), subscription: subscriptionOf(resource) });
  } catch (err) {
    next(err);
  }
});

/** POST /api/admin/companies/:id/verify-email — support marks every staff email of a tenant verified. */
router.post("/companies/:id/verify-email", async (req, res, next) => {
  try {
    const users = await query("users", { query: "SELECT * FROM c WHERE c.companyId = @c", parameters: [{ name: "@c", value: req.params.id }] });
    if (!users.length) return res.status(404).json({ error: "Company not found" });
    let changed = 0;
    for (const u of users) {
      if (u.emailVerified !== false) continue;
      const { emailVerification, ...rest } = u;
      await container("users").items.upsert({ ...rest, emailVerified: true, emailVerifiedAt: new Date().toISOString(), emailVerifiedBy: "platform-admin" });
      changed += 1;
    }
    await audit(req, "admin.verify-email", { companyId: req.params.id, changed });
    res.json({ verified: changed });
  } catch (err) {
    next(err);
  }
});

/** GET /api/admin/gateways — every payment gateway, whether it is added/enabled, its mode and env status. */
router.get("/gateways", async (_req, res, next) => {
  try {
    res.json(await adminGatewayList());
  } catch (err) {
    next(err);
  }
});

/** PATCH /api/admin/gateways/:id — body { added, enabled, label }. */
router.patch("/gateways/:id", async (req, res, next) => {
  try {
    const id = req.params.id;
    if (!GATEWAYS[id]) return res.status(404).json({ error: "Unknown payment gateway" });
    const current = await gatewaySettings({ force: true });
    const g = { ...current[id] };
    const b = req.body || {};
    if (b.added !== undefined) g.added = Boolean(b.added);
    if (b.enabled !== undefined) g.enabled = Boolean(b.enabled);
    if (!g.added) g.enabled = false;
    if (b.label !== undefined) g.label = String(b.label || "").slice(0, 40);
    g.updatedAt = new Date().toISOString();
    await saveGatewaySettings({ ...current, [id]: g });
    await audit(req, "admin.gateway-update", { gateway: id, added: g.added, enabled: g.enabled });
    res.json((await adminGatewayList()).find((x) => x.id === id));
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/admin/companies/:id — body { confirm: "<company id>" }.
 * Permanently removes a tenant and everything in its partitions.
 */
router.delete("/companies/:id", async (req, res, next) => {
  try {
    const id = req.params.id;
    if (req.body?.confirm !== id) return res.status(400).json({ error: "Type the company id to confirm deletion" });
    const company = await readItem("companies", id, id);
    if (!company) return res.status(404).json({ error: "Company not found" });
    const removed = {};
    for (const name of ["bookings", "drivers", "users", "records"]) {
      const rows = await query(name, { query: "SELECT c.id FROM c WHERE c.companyId = @c", parameters: [{ name: "@c", value: id }] });
      for (const r of rows) await container(name).item(r.id, id).delete();
      removed[name] = rows.length;
    }
    await container("companies").item(id, id).delete();
    await audit(req, "admin.company-delete", { deletedCompanyId: id, removed });
    res.json({ deleted: id, removed });
  } catch (err) {
    next(err);
  }
});

export default router;
