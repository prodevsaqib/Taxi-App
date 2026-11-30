import { query } from "./cosmos.js";
import { marketOf } from "./markets.js";

/**
 * FleetLine subscription plans. Priced per market in local currency (not FX
 * converted), monthly, excluding VAT/sales tax. UK dispatch platforms mostly
 * sell per vehicle on quotes; FleetLine publishes flat tiers so a small
 * operator can start without a sales call.
 */
export const TRIAL_DAYS = 14;

export const PLANS = [
  {
    id: "starter",
    name: "Starter",
    tagline: "For small private hire fleets getting off paper",
    prices: { GBP: 49, USD: 59, PKR: 9999 },
    limits: { drivers: 10, users: 3 },
    features: [
      "Up to 10 drivers, 3 staff logins",
      "Dispatch console with live map",
      "Driver app and passenger SMS",
      "Fare engine: per-mile, night, bank holiday",
      "PHV licence and document expiry tracking",
      "Booking records kept for licensing audits",
    ],
    order: 1,
  },
  {
    id: "growth",
    name: "Growth",
    tagline: "For busy operators taking account work",
    prices: { GBP: 149, USD: 179, PKR: 29999 },
    limits: { drivers: 40, users: 10 },
    features: [
      "Everything in Starter",
      "Up to 40 drivers, 10 staff logins",
      "Corporate accounts and monthly invoices",
      "Online booking widget on your website",
      "Flight tracking for airport pick-ups",
      "Fixed prices and airport tariffs",
      "Driver statements and commission",
    ],
    featured: true,
    order: 2,
  },
  {
    id: "pro",
    name: "Pro",
    tagline: "For multi-site fleets and white-label brands",
    prices: { GBP: 349, USD: 419, PKR: 69999 },
    limits: { drivers: 150, users: 50 },
    features: [
      "Everything in Growth",
      "Up to 150 drivers, 50 staff logins",
      "White-label booking pages in your brand",
      "Advanced reports and data export",
      "API access",
      "Priority support",
    ],
    order: 3,
  },
  {
    id: "enterprise",
    name: "Enterprise",
    tagline: "Large fleets, councils and franchise networks",
    prices: { GBP: null, USD: null, PKR: null },
    limits: { drivers: Infinity, users: Infinity },
    features: ["Unlimited drivers and staff", "Dedicated onboarding", "Custom integrations", "SLA"],
    contactSales: true,
    order: 4,
  },
];

export function planById(id) {
  return PLANS.find((p) => p.id === id) || PLANS[1];
}

/** A plan priced for one market's currency. */
export function planForMarket(plan, country) {
  const market = marketOf(country);
  const price = plan.prices[market.currency];
  return {
    id: plan.id,
    name: plan.name,
    tagline: plan.tagline,
    features: plan.features,
    featured: Boolean(plan.featured),
    contactSales: Boolean(plan.contactSales),
    order: plan.order,
    limits: { drivers: Number.isFinite(plan.limits.drivers) ? plan.limits.drivers : null, users: Number.isFinite(plan.limits.users) ? plan.limits.users : null },
    currency: market.currency,
    amount: price,
    formatted: price == null ? "Contact us" : new Intl.NumberFormat(market.locale, { style: "currency", currency: market.currency, maximumFractionDigits: 0 }).format(price),
    interval: "month",
    taxNote: market.code === "GB" ? "+ VAT" : market.code === "US" ? "+ applicable tax" : "+ tax",
  };
}

/** The subscription as stored on a company, with trial expiry worked out. */
export function subscriptionOf(company) {
  const sub = company?.subscription || {};
  // Companies created before billing existed are treated as active.
  if (!company?.subscription) return { plan: company?.plan || "growth", status: "active", legacy: true };
  const status =
    sub.status === "trialing" && sub.trialEndsAt && new Date(sub.trialEndsAt) < new Date() ? "trial_expired" : sub.status;
  return { ...sub, status };
}

export function isUsable(company) {
  return ["active", "trialing", "past_due"].includes(subscriptionOf(company).status) && !company?.suspended;
}

export class PlanLimitError extends Error {
  constructor(message) {
    super(message);
    this.statusCode = 402;
  }
}

/** Throws a 402 when adding one more `kind` (drivers/users) would exceed the plan. */
export async function enforceLimit(company, kind) {
  if (!isUsable(company)) {
    throw new PlanLimitError("Your subscription is not active. Choose a plan under Billing to continue.");
  }
  const plan = planById(subscriptionOf(company).plan);
  const limit = plan.limits[kind];
  if (!Number.isFinite(limit)) return;
  const container = kind === "drivers" ? "drivers" : "users";
  const [count] = await query(container, {
    query: "SELECT VALUE COUNT(1) FROM c WHERE c.companyId = @c",
    parameters: [{ name: "@c", value: company.id }],
  });
  if (count >= limit) {
    throw new PlanLimitError(`Your ${plan.name} plan allows ${limit} ${kind}. Upgrade under Billing to add more.`);
  }
}

/** Middleware: blocks changes (not reads) when the subscription has lapsed. */
export function requireUsableSubscription(loadCompany) {
  return async (req, res, next) => {
    if (req.method === "GET") return next();
    try {
      const company = await loadCompany(req);
      if (!company) return res.status(401).json({ error: "Please sign in again" });
      if (!isUsable(company)) {
        return res.status(402).json({
          error: company.suspended
            ? "This account is suspended. Contact FleetLine support."
            : "Your free trial has ended. Choose a plan under Billing to keep dispatching.",
        });
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}
