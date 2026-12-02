import { createHmac, timingSafeEqual } from "node:crypto";
import express, { Router } from "express";
import { audit } from "../audit.js";
import { requireOperator, requireRole } from "../auth.js";
import { loadCompany } from "../company.js";
import { container, readItem } from "../cosmos.js";
import { PLANS, TRIAL_DAYS, planById, planForMarket, subscriptionOf } from "../plans.js";
import { marketOf } from "../markets.js";
import {
  GATEWAYS,
  easypaisaForm,
  jazzcashForm,
  jazzcashVerify,
  methodsFor,
  paypalCapture,
  paypalCreateOrder,
} from "../gateways.js";

/**
 * Subscriptions. Uses Stripe Checkout + Billing Portal when STRIPE_SECRET_KEY
 * is set (test keys `sk_test_…` work end to end with Stripe's test cards).
 * Without a key, billing runs in demo mode: choosing a plan activates it
 * immediately, so the product can be shown without a payment account.
 */
const stripeKey = () => process.env.STRIPE_SECRET_KEY || "";
export const billingMode = () => (stripeKey() ? (stripeKey().startsWith("sk_live") ? "live" : "test") : "demo");
const appUrl = () => (process.env.APP_URL || "http://localhost:5173").replace(/\/$/, "");
const apiUrl = (req) => (process.env.API_URL || `${req.protocol}://${req.get("host")}`).replace(/\/$/, "");

/** Minimal Stripe REST client (form-encoded, nested keys as a[b][c]). */
async function stripe(method, path, params) {
  const flat = new URLSearchParams();
  const add = (prefix, value) => {
    if (value == null) return;
    if (typeof value === "object") {
      for (const [k, v] of Object.entries(value)) add(prefix ? `${prefix}[${k}]` : k, v);
    } else flat.append(prefix, String(value));
  };
  add("", params);
  const res = await fetch(`https://api.stripe.com/v1${path}${method === "GET" && params ? `?${flat}` : ""}`, {
    method,
    headers: { Authorization: `Bearer ${stripeKey()}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: method === "GET" ? undefined : flat,
    signal: AbortSignal.timeout(15_000),
  });
  const data = await res.json();
  if (!res.ok) throw Object.assign(new Error(data.error?.message || `Stripe ${res.status}`), { statusCode: 502 });
  return data;
}

async function saveSubscription(companyId, patch) {
  const company = await readItem("companies", companyId, companyId);
  if (!company) return null;
  const subscription = { ...(company.subscription || {}), ...patch, updatedAt: new Date().toISOString() };
  const { resource } = await container("companies").items.upsert({ ...company, plan: subscription.plan, subscription });
  return resource;
}

/** New companies start on a free trial of the plan they picked. */
export function trialSubscription(planId) {
  return {
    plan: planById(planId).id,
    status: "trialing",
    provider: null,
    trialEndsAt: new Date(Date.now() + TRIAL_DAYS * 86_400_000).toISOString(),
    startedAt: new Date().toISOString(),
  };
}

export const router = Router();

/** GET /api/plans?country=GB — public price list for a market. */
export const plansRouter = Router();
plansRouter.get("/", async (req, res, next) => {
  try {
    const country = marketOf(req.query.country || "GB").code;
    res.json({
      country,
      currency: marketOf(country).currency,
      trialDays: TRIAL_DAYS,
      plans: PLANS.map((p) => planForMarket(p, country)),
      paymentMethods: await methodsFor(country),
    });
  } catch (err) {
    next(err);
  }
});

router.use(requireOperator);

/** GET /api/billing — current subscription and plan options. */
router.get("/", async (req, res, next) => {
  try {
    const company = await loadCompany(req);
    const sub = subscriptionOf(company);
    res.json({
      mode: billingMode(),
      subscription: sub,
      plan: planForMarket(planById(sub.plan), company.country),
      plans: PLANS.map((p) => planForMarket(p, company.country)),
      trialDays: TRIAL_DAYS,
      paymentMethods: await methodsFor(company.country),
      payments: await recentPayments(company.id),
      canManage: req.auth.role === "owner",
    });
  } catch (err) {
    next(err);
  }
});

/** Payment attempts are kept in the shared records container (type "payment"). */
async function recentPayments(companyId) {
  const { resources } = await container("payments")
    .items.query({
      query:
        "SELECT TOP 10 c.id, c.method, c.plan, c.amount, c.currency, c.tax, c.total, c.status, c.mode, c.createdAt, c.paidAt FROM c WHERE c.companyId = @c ORDER BY c.createdAt DESC",
      parameters: [{ name: "@c", value: companyId }],
    })
    .fetchAll();
  return resources;
}

async function findPayment(txnRef) {
  const { resources } = await container("payments")
    .items.query({ query: "SELECT * FROM c WHERE c.id = @id", parameters: [{ name: "@id", value: String(txnRef || "") }] })
    .fetchAll();
  return resources[0] || null;
}

/** Marks a payment paid and activates the plan it was for (idempotent). */
async function settlePayment(payment, extra = {}) {
  if (payment.status === "paid") return payment;
  const paid = { ...payment, ...extra, status: "paid", paidAt: new Date().toISOString() };
  await container("payments").items.upsert(paid);
  await saveSubscription(payment.companyId, {
    plan: payment.plan,
    status: "active",
    provider: payment.method,
    trialEndsAt: null,
    currentPeriodEnd: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    lastPaymentId: payment.id,
  });
  return paid;
}

async function failPayment(payment, reason) {
  if (payment.status === "paid") return payment;
  const failed = { ...payment, status: "failed", failure: String(reason || "").slice(0, 200), failedAt: new Date().toISOString() };
  await container("payments").items.upsert(failed);
  return failed;
}

/**
 * POST /api/billing/checkout — body { plan, method }. Owner only.
 * The company's currency is fixed by its country, so the price is too. Returns
 * one of: { url } to redirect to, { form } to auto-post to a hosted checkout,
 * or { demo, paymentId } for the simulated payment page when the gateway has
 * no credentials.
 */
router.post("/checkout", requireRole("owner"), async (req, res, next) => {
  try {
    const company = await loadCompany(req);
    const plan = planById(req.body?.plan);
    if (plan.contactSales) return res.status(400).json({ error: "Enterprise plans are set up by our sales team" });
    const priced = planForMarket(plan, company.country);
    const methods = await methodsFor(company.country);
    if (!methods.length) {
      return res.status(503).json({ error: "No payment method is available for your country yet. Contact FleetLine support." });
    }
    const methodId = req.body?.method || methods[0].id;
    if (!methods.some((m) => m.id === methodId)) {
      return res.status(400).json({ error: "That payment method is not available for your country" });
    }
    const gateway = GATEWAYS[methodId];
    const mode = gateway.mode();
    const market = marketOf(company.country);
    const taxRate = market.tax.rate || 0;
    const tax = Math.round(priced.amount * taxRate) / 100;
    const total = Math.round((priced.amount + tax) * 100) / 100;
    const payment = {
      id: `PAY-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      companyId: company.id,
      method: methodId,
      mode,
      plan: plan.id,
      amount: priced.amount,
      currency: priced.currency,
      tax: { name: market.tax.name, rate: taxRate, amount: tax },
      total,
      status: "pending",
      createdAt: new Date().toISOString(),
    };
    await container("payments").items.create(payment);
    await audit(req, "billing.checkout", { plan: plan.id, method: methodId, mode, paymentId: payment.id });

    const description = `FleetLine ${plan.name} (monthly)`;
    if (mode === "demo") {
      return res.json({ demo: true, paymentId: payment.id, method: methodId, total, currency: priced.currency, tax: payment.tax });
    }
    if (methodId === "jazzcash") {
      return res.json({
        form: jazzcashForm({ txnRef: payment.id, amount: total, description, returnUrl: `${apiUrl(req)}/api/billing/return/jazzcash` }),
      });
    }
    if (methodId === "easypaisa") {
      return res.json({ form: easypaisaForm({ txnRef: payment.id, amount: total, returnUrl: `${apiUrl(req)}/api/billing/return/easypaisa` }) });
    }
    if (methodId === "paypal") {
      const order = await paypalCreateOrder({
        txnRef: payment.id,
        amount: total,
        currency: priced.currency,
        description,
        returnUrl: `${apiUrl(req)}/api/billing/return/paypal`,
        cancelUrl: `${appUrl()}/app/billing?checkout=cancelled`,
      });
      await container("payments").items.upsert({ ...payment, providerRef: order.orderId });
      return res.json({ url: order.url });
    }

    // Stripe Checkout (subscription; Stripe adds tax itself when STRIPE_TAX=on).
    const session = await stripe("POST", "/checkout/sessions", {
      mode: "subscription",
      client_reference_id: company.id,
      customer: company.subscription?.customerId || undefined,
      customer_email: company.subscription?.customerId ? undefined : company.email,
      success_url: `${appUrl()}/app/billing?checkout=success`,
      cancel_url: `${appUrl()}/app/billing?checkout=cancelled`,
      line_items: {
        0: {
          quantity: 1,
          price_data: {
            currency: priced.currency.toLowerCase(),
            unit_amount: Math.round(priced.amount * 100),
            recurring: { interval: "month" },
            product_data: { name: description },
            tax_behavior: "exclusive",
          },
        },
      },
      subscription_data: { metadata: { companyId: company.id, plan: plan.id, paymentId: payment.id } },
      metadata: { companyId: company.id, plan: plan.id, paymentId: payment.id },
      automatic_tax: process.env.STRIPE_TAX === "on" ? { enabled: "true" } : undefined,
      tax_id_collection: process.env.STRIPE_TAX === "on" ? { enabled: "true" } : undefined,
      billing_address_collection: "required",
      allow_promotion_codes: "true",
    });
    res.json({ url: session.url });
  } catch (err) {
    next(err);
  }
});

/** POST /api/billing/demo/:paymentId — body { outcome: "paid" | "failed" }. Simulated gateway page. */
router.post("/demo/:paymentId", requireRole("owner"), async (req, res, next) => {
  try {
    const payment = await findPayment(req.params.paymentId);
    if (!payment || payment.companyId !== req.auth.companyId) return res.status(404).json({ error: "Payment not found" });
    if (payment.mode !== "demo") return res.status(400).json({ error: "This payment goes through the real gateway" });
    const done = req.body?.outcome === "failed" ? await failPayment(payment, "Declined on the demo page") : await settlePayment(payment);
    await audit(req, `billing.demo-${done.status}`, { paymentId: payment.id, method: payment.method });
    const company = await readItem("companies", payment.companyId, payment.companyId);
    res.json({ payment: { id: done.id, status: done.status }, subscription: subscriptionOf(company) });
  } catch (err) {
    next(err);
  }
});

/** POST /api/billing/portal — Stripe customer portal (invoices, card, cancel). */
router.post("/portal", requireRole("owner"), async (req, res, next) => {
  try {
    const company = await loadCompany(req);
    if (billingMode() === "demo" || !company.subscription?.customerId) {
      return res.status(400).json({ error: "Card billing is not set up for this account yet" });
    }
    const portal = await stripe("POST", "/billing_portal/sessions", {
      customer: company.subscription.customerId,
      return_url: `${appUrl()}/app/billing`,
    });
    res.json({ url: portal.url });
  } catch (err) {
    next(err);
  }
});

/** POST /api/billing/cancel — demo mode only; Stripe customers cancel in the portal. */
router.post("/cancel", requireRole("owner"), async (req, res, next) => {
  try {
    const company = await loadCompany(req);
    if (company.subscription?.provider === "stripe") {
      return res.status(400).json({ error: "Manage or cancel your card subscription in the billing portal" });
    }
    const saved = await saveSubscription(company.id, { status: "canceled", canceledAt: new Date().toISOString() });
    await audit(req, "billing.cancel", {});
    res.json({ subscription: subscriptionOf(saved) });
  } catch (err) {
    next(err);
  }
});

/** Verifies a Stripe-Signature header (v1 HMAC, 5 minute tolerance). */
function verifyStripeSignature(payload, header, secret) {
  const parts = Object.fromEntries(String(header || "").split(",").map((p) => p.split("=")));
  const t = Number(parts.t);
  if (!t || Math.abs(Date.now() / 1000 - t) > 300 || !parts.v1) return false;
  const expected = createHmac("sha256", secret).update(`${t}.${payload}`).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(parts.v1);
  return a.length === b.length && timingSafeEqual(a, b);
}

const STATUS_MAP = { trialing: "trialing", active: "active", past_due: "past_due", unpaid: "past_due", canceled: "canceled", incomplete: "past_due", incomplete_expired: "canceled", paused: "canceled" };

/** POST /api/billing/webhook — Stripe events (mounted with a raw body parser). */
export const webhook = [
  express.raw({ type: "application/json" }),
  async (req, res) => {
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    const payload = req.body?.toString("utf8") || "";
    if (!secret || !verifyStripeSignature(payload, req.get("stripe-signature"), secret)) {
      return res.status(400).json({ error: "Invalid signature" });
    }
    try {
      const event = JSON.parse(payload);
      const obj = event.data?.object || {};
      if (event.type === "checkout.session.completed" && obj.mode === "subscription") {
        await saveSubscription(obj.client_reference_id || obj.metadata?.companyId, {
          plan: obj.metadata?.plan,
          status: "active",
          provider: "stripe",
          customerId: obj.customer,
          subscriptionId: obj.subscription,
          trialEndsAt: null,
        });
      } else if (event.type.startsWith("customer.subscription.")) {
        const companyId = obj.metadata?.companyId;
        if (companyId) {
          await saveSubscription(companyId, {
            plan: obj.metadata?.plan,
            status: event.type === "customer.subscription.deleted" ? "canceled" : STATUS_MAP[obj.status] || obj.status,
            provider: "stripe",
            customerId: obj.customer,
            subscriptionId: obj.id,
            currentPeriodEnd: obj.current_period_end ? new Date(obj.current_period_end * 1000).toISOString() : null,
            cancelAtPeriodEnd: Boolean(obj.cancel_at_period_end),
          });
        }
      }
      res.json({ received: true });
    } catch (err) {
      console.error("stripe webhook:", err.message);
      res.status(500).json({ error: "Webhook handling failed" });
    }
  },
];

/** Gateway return URLs. Mounted without sign-in: the gateway sends the shopper back here. */
export const returnRouter = Router();
returnRouter.use(express.urlencoded({ extended: false }));
const back = (res, status) => res.redirect(303, `${appUrl()}/app/billing?checkout=${status}`);

returnRouter.post("/jazzcash", async (req, res) => {
  try {
    const result = jazzcashVerify(req.body);
    const payment = result.authentic ? await findPayment(result.txnRef) : null;
    if (payment?.method !== "jazzcash") return back(res, "failed");
    if (result.ok && result.amount === Math.round(payment.total * 100)) {
      await settlePayment(payment, { providerRef: req.body.pp_RetreivalReferenceNo || null });
      return back(res, "success");
    }
    await failPayment(payment, `JazzCash ${result.code}: ${req.body.pp_ResponseMessage || ""}`);
    back(res, "failed");
  } catch (err) {
    console.error("jazzcash return:", err.message);
    back(res, "failed");
  }
});

/**
 * Easypaisa redirects back with orderRefNumber and status. The redirect alone
 * is not proof of payment, so the payment is marked "processing" and only the
 * Instant Payment Notification (IPN), confirmed against the status API, settles it.
 */
returnRouter.all("/easypaisa", async (req, res) => {
  try {
    const ref = req.body?.orderRefNumber || req.query.orderRefNumber;
    const payment = await findPayment(ref);
    if (payment?.method !== "easypaisa" || payment.mode === "demo") return back(res, "failed");
    const status = String(req.body?.status || req.query.status || "").toLowerCase();
    if (status && status !== "0000" && status !== "success") {
      await failPayment(payment, `Easypaisa ${status}`);
      return back(res, "failed");
    }
    if (payment.status === "pending") await container("payments").items.upsert({ ...payment, status: "processing" });
    back(res, "processing");
  } catch (err) {
    console.error("easypaisa return:", err.message);
    back(res, "failed");
  }
});

returnRouter.all("/easypaisa/ipn", async (req, res) => {
  try {
    const ref = req.body?.orderRefNumber || req.query.orderRefNumber || req.query.order_ref;
    const payment = await findPayment(ref);
    if (payment?.method !== "easypaisa" || payment.mode === "demo") return res.status(404).json({ error: "Unknown order" });
    const statusUrl = process.env.EASYPAISA_STATUS_URL;
    if (!statusUrl) return res.status(202).json({ received: true, settled: false, reason: "EASYPAISA_STATUS_URL not set" });
    const r = await fetch(
      `${statusUrl}?orderRefNumber=${encodeURIComponent(payment.id)}&storeId=${encodeURIComponent(process.env.EASYPAISA_STORE_ID || "")}`,
      { signal: AbortSignal.timeout(15_000) },
    );
    const data = await r.json().catch(() => ({}));
    if (/PAID|SUCCESS/i.test(data.transactionStatus || data.status || "")) {
      await settlePayment(payment, { providerRef: data.transactionId || null });
      return res.json({ received: true, settled: true });
    }
    res.json({ received: true, settled: false });
  } catch (err) {
    console.error("easypaisa ipn:", err.message);
    res.status(500).json({ error: "IPN handling failed" });
  }
});

returnRouter.get("/paypal", async (req, res) => {
  try {
    const capture = await paypalCapture(req.query.token);
    const payment = capture.txnRef ? await findPayment(capture.txnRef) : null;
    if (payment?.method !== "paypal" || payment.providerRef !== req.query.token) return back(res, "failed");
    if (capture.ok) {
      await settlePayment(payment, { providerRef: req.query.token });
      return back(res, "success");
    }
    await failPayment(payment, "PayPal capture was not completed");
    back(res, "failed");
  } catch (err) {
    console.error("paypal return:", err.message);
    back(res, "failed");
  }
});

export default router;

