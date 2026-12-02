import { Router } from "express";
import { audit, auditLog } from "../audit.js";
import { requireRole } from "../auth.js";
import { loadCompany } from "../company.js";
import { container, query } from "../cosmos.js";
import { validatePhone } from "../phone.js";
import { publicDriver, publicUser } from "../present.js";

/**
 * UK GDPR tooling for operators (the data controller for their passengers):
 * subject access requests, erasure, retention, full data export and the audit
 * trail. FleetLine acts as their processor.
 *
 * Erasure meets licensing: TfL and councils require booking records to be kept
 * (12 months minimum), so personal details on bookings inside the retention
 * period are kept and the request is recorded; older ones are anonymised now.
 */
const router = Router();
const clean = ({ _rid, _self, _etag, _attachments, _ts, ...r }) => r;

export const DEFAULT_RETENTION_MONTHS = 24;
const ANON = "[erased]";

function retentionMonths(company) {
  return Math.max(12, Number(company?.privacy?.retentionMonths || company?.licensing?.recordRetentionMonths || DEFAULT_RETENTION_MONTHS));
}

async function findPassengerBookings(company, { phone, email }) {
  const e164 = phone ? validatePhone(phone, { required: false, country: company.country }).e164 : null;
  if (!e164 && !email) return [];
  return query("bookings", {
    query: "SELECT * FROM c WHERE c.companyId = @c AND ((IS_DEFINED(c.passengerPhoneE164) AND c.passengerPhoneE164 = @p) OR (IS_DEFINED(c.email) AND LOWER(c.email) = @e))",
    parameters: [
      { name: "@c", value: company.id },
      { name: "@p", value: e164 || "__none__" },
      { name: "@e", value: String(email || "__none__").toLowerCase() },
    ],
  });
}

function anonymise(b) {
  return {
    ...b,
    customer: ANON,
    phone: null,
    passengerPhoneE164: null,
    email: null,
    notes: null,
    erasedAt: new Date().toISOString(),
  };
}

router.use(requireRole("owner", "admin"));

/** GET /api/privacy/audit?action= — who did what. */
router.get("/audit", async (req, res, next) => {
  try {
    res.json(await auditLog(req.auth.companyId, { limit: req.query.limit, action: req.query.action }));
  } catch (err) {
    next(err);
  }
});

/** GET /api/privacy/subject?phone=&email= — subject access request: everything held on a passenger. */
router.get("/subject", async (req, res, next) => {
  try {
    const company = await loadCompany(req);
    const bookings = await findPassengerBookings(company, req.query);
    const messages = bookings.length
      ? await query("messages", {
          query: "SELECT * FROM c WHERE c.companyId = @c AND ARRAY_CONTAINS(@ids, c.bookingId)",
          parameters: [
            { name: "@c", value: company.id },
            { name: "@ids", value: bookings.map((b) => b.id) },
          ],
        })
      : [];
    await audit(req, "privacy.subject-access", { phone: Boolean(req.query.phone), email: Boolean(req.query.email), found: bookings.length });
    res.json({
      controller: { name: company.name, email: company.email },
      generatedAt: new Date().toISOString(),
      bookings: bookings.map(clean).map(({ fareBase, quoteRateToBase, ...b }) => b),
      messages: messages.map(clean),
    });
  } catch (err) {
    next(err);
  }
});

/** POST /api/privacy/erase — body { phone, email } — right to erasure. */
router.post("/erase", async (req, res, next) => {
  try {
    const company = await loadCompany(req);
    const bookings = await findPassengerBookings(company, req.body || {});
    const cutoff = new Date();
    cutoff.setMonth(cutoff.getMonth() - Math.max(12, Number(company?.licensing?.recordRetentionMonths || 12)));
    let erased = 0;
    let retained = 0;
    for (const b of bookings) {
      if (b.createdAt < cutoff.toISOString()) {
        await container("bookings").items.upsert(anonymise(b));
        erased += 1;
      } else {
        await container("bookings").items.upsert({ ...b, erasureRequestedAt: new Date().toISOString() });
        retained += 1;
      }
    }
    await audit(req, "privacy.erase", { erased, retained });
    res.json({
      erased,
      retained,
      message: retained
        ? `${retained} booking record(s) are inside the licensing retention period, so they are kept and will be anonymised automatically when it ends.`
        : "All matching records were anonymised.",
    });
  } catch (err) {
    next(err);
  }
});

/** GET /api/privacy/export — the operator's full data (portability / leaving FleetLine). Owner only. */
router.get("/export", requireRole("owner"), async (req, res, next) => {
  try {
    const companyId = req.auth.companyId;
    const byCompany = (name) =>
      query(name, { query: "SELECT * FROM c WHERE c.companyId = @c", parameters: [{ name: "@c", value: companyId }] });
    const [company, users, drivers, bookings, accounts, invoices] = await Promise.all([
      loadCompany(req),
      byCompany("users"),
      byCompany("drivers"),
      byCompany("bookings"),
      byCompany("accounts"),
      byCompany("invoices"),
    ]);
    await audit(req, "privacy.full-export", { bookings: bookings.length });
    res.set("Content-Disposition", `attachment; filename="fleetline-export-${companyId}.json"`);
    res.json({
      exportedAt: new Date().toISOString(),
      company: clean(company),
      users: users.map(publicUser),
      drivers: drivers.map(publicDriver),
      bookings: bookings.map(clean),
      accounts: accounts.map(clean),
      invoices: invoices.map(clean),
    });
  } catch (err) {
    next(err);
  }
});

/** PUT /api/privacy/settings — body { retentionMonths, dpoEmail } */
router.put("/settings", async (req, res, next) => {
  try {
    const company = await loadCompany(req);
    const privacy = {
      retentionMonths: Math.max(12, Math.min(84, Number(req.body?.retentionMonths) || DEFAULT_RETENTION_MONTHS)),
      dpoEmail: String(req.body?.dpoEmail || "").trim().slice(0, 120) || null,
    };
    const { resource } = await container("companies").items.upsert({ ...company, privacy });
    await audit(req, "privacy.settings", privacy);
    res.json({ privacy: resource.privacy });
  } catch (err) {
    next(err);
  }
});

/**
 * Anonymises passenger details on bookings older than each company's retention
 * period. Runs at start-up and daily.
 */
export async function runRetention() {
  const companies = await query("companies", { query: "SELECT c.id, c.privacy, c.licensing FROM c" });
  let total = 0;
  for (const company of companies) {
    const cutoff = new Date();
    cutoff.setMonth(cutoff.getMonth() - retentionMonths(company));
    const old = await query("bookings", {
      query: "SELECT * FROM c WHERE c.companyId = @c AND c.createdAt < @cutoff AND NOT IS_DEFINED(c.erasedAt)",
      parameters: [
        { name: "@c", value: company.id },
        { name: "@cutoff", value: cutoff.toISOString() },
      ],
    });
    for (const b of old) await container("bookings").items.upsert(anonymise(b));
    total += old.length;
  }
  if (total) console.log(`Retention: anonymised ${total} old booking(s)`);
  return total;
}

export default router;
