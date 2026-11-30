import { createHmac, timingSafeEqual } from "node:crypto";
import express, { Router } from "express";
import { audit } from "../audit.js";
import { requireOperator, requireRole } from "../auth.js";
import { loadCompany } from "../company.js";
import { container, readItem } from "../cosmos.js";
import { PLANS, TRIAL_DAYS, planById, planForMarket, subscriptionOf } from "../plans.js";
import { marketOf } from "../markets.js";

/**
 * Subscriptions. Uses Stripe Checkout + Billing Portal when STRIPE_SECRET_KEY
 * is set (test keys `sk_test_…` work end to end with Stripe's test cards).
 * Without a key, billing runs in demo mode: choosing a plan activates it
 * immediately, so the product can be shown without a payment account.
 */
const stripeKey = () => process.env.STRIPE_SECRET_KEY || "";
export const billingMode = () => (stripeKey() ? (stripeKey().startsWith("sk_live") ? "live" : "test") : "demo");
const appUrl = () => (process.env.APP_URL || "http://localhost:5173").replace(/\/$/, "");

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
plansRouter.get("/", (req, res) => {
  const country = req.query.country || "GB";
  res.json({
    country: marketOf(country).code,
    trialDays: TRIAL_DAYS,
    plans: PLANS.map((p) => planForMarket(p, country)),
  });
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
      canManage: req.auth.role === "owner",
    });
  } catch (err) {
    next(err);
  }
});

/** POST /api/billing/checkout — body { plan }. Owner only. Returns { url } or the activated subscription. */
router.post("/checkout", requireRole("owner"), async (req, res, next) => {
  try {
    const company = await loadCompany(req);
    const plan = planById(req.body?.plan);
    if (plan.contactSales) return res.status(400).json({ error: "Enterprise plans are set up by our sales team" });
    const priced = planForMarket(plan, company.country);

    if (billingMode() === "demo") {
      const saved = await saveSubscription(company.id, {
        plan: plan.id,
        status: "active",
        provider: "demo",
        currentPeriodEnd: new Date(Date.now() + 30 * 86_400_000).toISOString(),
        trialEndsAt: null,
      });
      await audit(req, "billing.subscribe", { plan: plan.id, mode: "demo" });
      return res.json({ activated: true, subscription: subscriptionOf(saved) });
    }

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
            product_data: { name: `FleetLine ${plan.name}` },
            tax_behavior: "exclusive",
          },
        },
      },
      subscription_data: { metadata: { companyId: company.id, plan: plan.id } },
      metadata: { companyId: company.id, plan: plan.id },
      automatic_tax: process.env.STRIPE_TAX === "on" ? { enabled: "true" } : undefined,
      tax_id_collection: process.env.STRIPE_TAX === "on" ? { enabled: "true" } : undefined,
      billing_address_collection: "required",
      allow_promotion_codes: "true",
    });
    await audit(req, "billing.checkout", { plan: plan.id });
    res.json({ url: session.url });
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

export default router;
