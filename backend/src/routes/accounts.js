import { Router } from "express";
import { audit } from "../audit.js";
import { requireRole } from "../auth.js";
import { loadCompany } from "../company.js";
import { container, query, readItem } from "../cosmos.js";
import { getCurrency, format } from "../currency.js";
import { tariffOf } from "../tariff.js";

/**
 * Corporate (account) customers and their monthly invoices. Account jobs are
 * not paid in the car: they are invoiced to the business at month end, which
 * is how most UK private hire operators earn their steadiest revenue.
 */
const router = Router();
const str = (v, max = 200) => (v == null ? null : String(v).trim().slice(0, max) || null);
const clean = ({ _rid, _self, _etag, _attachments, _ts, ...r }) => r;

function cleanAccount(b = {}) {
  return {
    name: str(b.name, 100),
    contactName: str(b.contactName, 80),
    email: str(b.email, 120),
    phone: str(b.phone, 30),
    billingAddress: str(b.billingAddress, 300),
    paymentTermsDays: Math.max(0, Math.min(90, Number(b.paymentTermsDays ?? 30) || 0)),
    discountPercent: Math.max(0, Math.min(50, Number(b.discountPercent) || 0)),
    poRequired: Boolean(b.poRequired),
    notes: str(b.notes, 500),
    active: b.active !== false,
  };
}

/** GET /api/accounts */
router.get("/", async (req, res, next) => {
  try {
    const rows = await query("accounts", {
      query: "SELECT * FROM c WHERE c.companyId = @c ORDER BY c.name",
      parameters: [{ name: "@c", value: req.auth.companyId }],
    });
    res.json(rows.map(clean));
  } catch (err) {
    next(err);
  }
});

/** POST /api/accounts */
router.post("/", requireRole("owner", "admin"), async (req, res, next) => {
  try {
    const data = cleanAccount(req.body);
    if (!data.name) return res.status(400).json({ error: "Account name is required" });
    const { resource } = await container("accounts").items.create({
      id: `AC-${Date.now().toString(36).toUpperCase()}`,
      companyId: req.auth.companyId,
      ...data,
      createdAt: new Date().toISOString(),
    });
    await audit(req, "account.create", { accountId: resource.id });
    res.status(201).json(clean(resource));
  } catch (err) {
    next(err);
  }
});

/** PATCH /api/accounts/:id */
router.patch("/:id", requireRole("owner", "admin"), async (req, res, next) => {
  try {
    const existing = await readItem("accounts", req.params.id, req.auth.companyId);
    if (!existing) return res.status(404).json({ error: "Account not found" });
    const data = cleanAccount({ ...existing, ...req.body });
    const { resource } = await container("accounts").items.upsert({ ...existing, ...data, updatedAt: new Date().toISOString() });
    res.json(clean(resource));
  } catch (err) {
    next(err);
  }
});

/** GET /api/accounts/invoices/list — all invoices. */
router.get("/invoices/list", async (req, res, next) => {
  try {
    const rows = await query("invoices", {
      query: "SELECT * FROM c WHERE c.companyId = @c ORDER BY c.issuedAt DESC",
      parameters: [{ name: "@c", value: req.auth.companyId }],
    });
    res.json(rows.map(clean));
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/accounts/:id/invoices — body { from, to }
 * Bills every completed, uninvoiced account job in the period.
 */
router.post("/:id/invoices", requireRole("owner", "admin"), async (req, res, next) => {
  try {
    const company = await loadCompany(req);
    const account = await readItem("accounts", req.params.id, company.id);
    if (!account) return res.status(404).json({ error: "Account not found" });
    const from = req.body?.from ? new Date(req.body.from) : new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1);
    const to = req.body?.to ? new Date(new Date(req.body.to).getTime() + 86_400_000) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);

    const jobs = await query("bookings", {
      query:
        "SELECT * FROM c WHERE c.companyId = @c AND c.accountId = @a AND c.status = 'completed' AND NOT IS_DEFINED(c.invoiceId) AND c.pickupAt >= @from AND c.pickupAt < @to ORDER BY c.pickupAt",
      parameters: [
        { name: "@c", value: company.id },
        { name: "@a", value: account.id },
        { name: "@from", value: from.toISOString() },
        { name: "@to", value: to.toISOString() },
      ],
    });
    if (!jobs.length) return res.status(400).json({ error: "No completed, uninvoiced jobs for this account in that period" });

    const { currency } = tariffOf(company);
    const cur = await getCurrency(currency);
    const gross = Math.round(jobs.reduce((s, j) => s + Number(j.quoteAmount || 0), 0) * 100) / 100;
    const vatRate = company.tax?.registered ? Number(company.tax.rate || 0) : 0;
    const vat = vatRate ? Math.round(((gross * vatRate) / (100 + vatRate)) * 100) / 100 : 0;

    const [count] = await query("invoices", {
      query: "SELECT VALUE COUNT(1) FROM c WHERE c.companyId = @c",
      parameters: [{ name: "@c", value: company.id }],
    });
    const now = new Date();
    const invoice = {
      id: `INV-${String(count + 1).padStart(5, "0")}-${company.id.slice(0, 6).toUpperCase()}`,
      number: count + 1,
      companyId: company.id,
      accountId: account.id,
      accountName: account.name,
      billingAddress: account.billingAddress,
      periodFrom: from.toISOString().slice(0, 10),
      periodTo: new Date(to.getTime() - 86_400_000).toISOString().slice(0, 10),
      currency,
      lines: jobs.map((j) => ({
        bookingId: j.id,
        date: j.pickupAt,
        passenger: j.customer,
        route: `${j.pickup} → ${j.dropoff}`,
        reference: j.reference || null,
        amount: j.quoteAmount,
      })),
      total: gross,
      vat: { rate: vatRate, amount: vat, number: company.tax?.number || null },
      net: Math.round((gross - vat) * 100) / 100,
      totalFormatted: cur ? format(gross, cur) : String(gross),
      issuedAt: now.toISOString(),
      dueAt: new Date(now.getTime() + (account.paymentTermsDays || 30) * 86_400_000).toISOString(),
      status: "unpaid",
    };
    await container("invoices").items.create(invoice);
    for (const j of jobs) await container("bookings").items.upsert({ ...j, invoiceId: invoice.id });
    await audit(req, "invoice.create", { invoiceId: invoice.id, accountId: account.id, jobs: jobs.length });
    res.status(201).json(invoice);
  } catch (err) {
    next(err);
  }
});

/** PATCH /api/accounts/invoices/:id — body { status: "paid"|"unpaid"|"void" } */
router.patch("/invoices/:id", requireRole("owner", "admin"), async (req, res, next) => {
  try {
    const inv = await readItem("invoices", req.params.id, req.auth.companyId);
    if (!inv) return res.status(404).json({ error: "Invoice not found" });
    const status = ["paid", "unpaid", "void"].includes(req.body?.status) ? req.body.status : inv.status;
    const { resource } = await container("invoices").items.upsert({
      ...inv,
      status,
      paidAt: status === "paid" ? new Date().toISOString() : null,
    });
    // Voiding releases the jobs so they can be billed again.
    if (status === "void") {
      for (const line of inv.lines) {
        const b = await readItem("bookings", line.bookingId, inv.companyId);
        if (b?.invoiceId === inv.id) {
          const { invoiceId: _i, ...rest } = b;
          await container("bookings").items.upsert(rest);
        }
      }
    }
    res.json(clean(resource));
  } catch (err) {
    next(err);
  }
});

export default router;
