import cors from "cors";
import express from "express";
import { authStatus, requireOperator, requirePlatformAdmin, requireVerifiedEmail } from "./auth.js";
import { checkSmtp, emailStatus } from "./email.js";
import { applyMarketDefaults, loadCompany } from "./company.js";
import { config } from "./config.js";
import { container, describeConnection, initCosmos, initState, query } from "./cosmos.js";
import { smsConfigured } from "./notify.js";
import { pushStatus } from "./push.js";
import { requireUsableSubscription } from "./plans.js";
import accountRoutes from "./routes/accounts.js";
import adminRoutes from "./routes/admin.js";
import authRoutes, { companyDefaults } from "./routes/auth.js";
import billingRoutes, { billingMode, plansRouter, returnRouter, trialSubscription, webhook } from "./routes/billing.js";
import { countryFromRequest, methodsFor } from "./gateways.js";
import { marketOf } from "./markets.js";
import bookingRoutes, { releaseScheduled } from "./routes/bookings.js";
import currencyRoutes from "./routes/currencies.js";
import driverPortalRoutes from "./routes/driver.js";
import driverRoutes from "./routes/drivers.js";
import lookupRoutes, { flightsConfigured } from "./routes/lookup.js";
import mobileRoutes from "./routes/mobile.js";
import privacyRoutes, { runRetention } from "./routes/privacy.js";
import publicRoutes from "./routes/public.js";
import settingsRoutes from "./routes/settings.js";
import statsRoutes from "./routes/stats.js";
import userRoutes from "./routes/users.js";
import { seed } from "./seed.js";
import { refreshBankHolidays } from "./tariff.js";

// New companies get their market's defaults and a free trial.
companyDefaults.push((doc, body) => ({ ...applyMarketDefaults(doc, body), subscription: trialSubscription(body.plan) }));

const app = express();
app.set("trust proxy", true);
app.disable("x-powered-by");
app.use(
  cors(
    config.corsOrigins.length
      ? { origin: config.corsOrigins, allowedHeaders: ["Content-Type", "Authorization", "X-Admin-Key"] }
      : undefined,
  ),
);
app.use((_req, res, next) => {
  res.set("X-Content-Type-Options", "nosniff");
  res.set("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});

// Stripe needs the raw body to verify its signature, so mount before express.json().
app.post("/api/billing/webhook", ...webhook);
// Payment gateways post the shopper back form-encoded, without a FleetLine token.
app.use("/api/billing/return", returnRouter);
app.use(express.json({ limit: "200kb" }));

app.get("/", (_req, res) => res.json({ name: "FleetLine API", health: "/api/health" }));

/** GET /api/config — public, browser-safe settings the frontend loads at start-up. */
app.get("/api/config", (_req, res) => {
  res.json({
    googleMaps: config.googleMaps,
    billingMode: billingMode(),
    integrations: { sms: smsConfigured(), flights: flightsConfigured() },
  });
});

/**
 * GET /api/geo?tz=Asia/Karachi — the visitor's market, its currency and the
 * payment methods the super admin has enabled there. Pricing pages use this so
 * Pakistan sees PKR with JazzCash/Easypaisa and the UK/US see GBP/USD with
 * Stripe/PayPal. ?country= overrides (for testing and the country switcher on
 * the pricing page).
 */
app.get("/api/geo", async (req, res, next) => {
  try {
    const forced = ["GB", "US", "PK"].includes(String(req.query.country || "").toUpperCase());
    const guess = forced ? { country: String(req.query.country).toUpperCase(), source: "chosen" } : countryFromRequest(req);
    const market = marketOf(guess?.country || "GB");
    res.json({
      country: market.code,
      detected: Boolean(guess),
      source: guess?.source || "default",
      currency: market.currency,
      locale: market.locale,
      dialCode: market.dialCode,
      paymentMethods: await methodsFor(market.code),
    });
  } catch (err) {
    next(err);
  }
});

app.get("/api/health", async (_req, res) => {
  try {
    await query("currencies", { query: "SELECT VALUE COUNT(1) FROM c" });
    res.json({
      ok: true,
      cosmos: describeConnection(),
      baseCurrency: config.baseCurrency,
      auth: authStatus(),
      integrations: { billing: billingMode(), sms: smsConfigured(), flights: flightsConfigured(), push: pushStatus(), email: emailStatus() },
    });
  } catch (err) {
    // Start-up failed earlier (e.g. Cosmos was misconfigured): try again in the
    // background, so fixing Cosmos does not need an API restart.
    if (initState.error) startCosmos();
    res.status(503).json({
      ok: false,
      error: initState.error || err.message,
      startup: initState.stage,
      cosmos: describeConnection(),
    });
  }
});

/** POST /api/seed — (re)load reference and demo data. Platform admin only. */
app.post("/api/seed", requirePlatformAdmin, async (_req, res, next) => {
  try {
    const lines = [];
    const result = await seed({ log: (l) => lines.push(l.trim()) });
    res.json({ ok: true, ...result, log: lines });
  } catch (err) {
    next(err);
  }
});

const operator = [requireOperator, requireVerifiedEmail, requireUsableSubscription(loadCompany)];
const verifiedOperator = [requireOperator, requireVerifiedEmail];

// Public
app.use("/api/auth", authRoutes);
app.use("/api/currencies", currencyRoutes);
app.use("/api/plans", plansRouter);
app.use("/api/public", publicRoutes);
app.use("/api/lookup", lookupRoutes);
// Passenger mobile app (see docs/mobile-api.md)
app.use("/api/mobile/v1/operators/:slug", mobileRoutes);

// Drivers (own token)
app.use("/api/driver", driverPortalRoutes);

// Operators
app.use("/api/billing", ...verifiedOperator, billingRoutes);
app.use("/api/drivers", ...operator, driverRoutes);
app.use("/api/bookings", ...operator, bookingRoutes);
app.use("/api/accounts", ...operator, accountRoutes);
app.use("/api/stats", ...verifiedOperator, statsRoutes);
app.use("/api/users", ...operator, userRoutes);
app.use("/api/settings", ...verifiedOperator, settingsRoutes);
app.use("/api/privacy", ...verifiedOperator, privacyRoutes);

// FleetLine staff
app.use("/api/admin", adminRoutes);

app.use((_req, res) => res.status(404).json({ error: "Not found" }));

// eslint-disable-next-line no-unused-vars -- Express identifies error handlers by arity.
app.use((err, _req, res, _next) => {
  const status = err.statusCode || (err.code === 404 ? 404 : err.type === "entity.parse.failed" ? 400 : 500);
  if (status >= 500) console.error(err);
  res.status(status).json({
    error: status >= 500 && !config.isLocal ? "Something went wrong. Please try again." : err.message || "Internal server error",
  });
});

const conn = describeConnection();
console.log(`Cosmos → ${conn.endpoint} / ${conn.database}${conn.emulator ? " (emulator)" : ""}`);

// Listen straight away so the host (Azure App Service) sees a healthy process
// even while Cosmos is still connecting. /api/health reports 503 until it is ready.
app.listen(config.port, () => console.log(`FleetLine API listening on port ${config.port}`));

let starting = null;

/** Connects to Cosmos, creates what is missing and seeds an empty database. Safe to call again. */
function startCosmos() {
  starting ??= initCosmos()
    .then(async () => {
      console.log(`Containers ready: ${conn.containers.join(", ")}`);

      // First run against an empty database: load reference + demo data automatically.
      const [currencyCount] = await query("currencies", { query: "SELECT VALUE COUNT(1) FROM c" });
      if (!currencyCount) {
        initState.stage = "seeding demo data";
        console.log("Empty database detected — seeding…");
        await seed({ log: (l) => console.log(l) });
        initState.stage = "ready";
      }
      await backfillCompanyCountries();
      startBackgroundJobs();
    })
    .catch((err) => {
      // initCosmos() records its own failures; anything else (e.g. seeding) is recorded here.
      if (!err.fromCosmosInit) initState.error = `${initState.stage}: ${err.message}`;
      console.error("\nCould not reach Cosmos DB.");
      console.error(`  ${initState.error}`);
      console.error(
        conn.emulator
          ? "\nIs the Azure Cosmos DB Emulator running? Start it, then retry.\n"
          : "\nCheck the COSMOS_ENDPOINT and COSMOS_KEY settings, then retry.\n",
      );
    })
    .finally(() => {
      starting = null;
    });
  return starting;
}

/**
 * Companies that signed up before countries existed get one from the currency
 * they were using, so a Pakistani operator is not treated as a UK one.
 * Only adds missing fields.
 */
async function backfillCompanyCountries() {
  const legacy = await query("companies", {
    query: "SELECT * FROM c WHERE NOT IS_DEFINED(c.country) OR IS_NULL(c.country)",
  });
  for (const c of legacy) {
    const country = { GBP: "GB", USD: "US" }[c.displayCurrency] || "PK";
    await container("companies").items.upsert(applyMarketDefaults({ ...c, country }));
  }
  if (legacy.length) console.log(`Set a country on ${legacy.length} existing compan${legacy.length === 1 ? "y" : "ies"}`);
}

let jobsStarted = false;

/** Releases pre-bookings to dispatch, refreshes bank holidays and applies data retention. */
function startBackgroundJobs() {
  if (jobsStarted) return;
  jobsStarted = true;
  const safely = (name, fn) => () => fn().catch((err) => console.error(`${name} failed:`, err.message));
  const release = safely("release scheduled", releaseScheduled);
  const daily = safely("daily jobs", async () => {
    await refreshBankHolidays();
    await runRetention();
  });
  release();
  daily();
  setInterval(release, 60_000).unref();
  setInterval(daily, 24 * 3600_000).unref();
}

startCosmos();
// Check the SMTP login once at start-up (sends nothing); the result is on /api/health.
checkSmtp();
