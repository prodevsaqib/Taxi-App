import cors from "cors";
import express from "express";
import { authStatus, requireOperator, requirePlatformAdmin } from "./auth.js";
import { config } from "./config.js";
import { describeConnection, initCosmos, initState, query } from "./cosmos.js";
import authRoutes from "./routes/auth.js";
import bookingRoutes from "./routes/bookings.js";
import currencyRoutes from "./routes/currencies.js";
import driverPortalRoutes from "./routes/driver.js";
import driverRoutes from "./routes/drivers.js";
import planRoutes from "./routes/plans.js";
import statsRoutes from "./routes/stats.js";
import userRoutes from "./routes/users.js";
import { seed } from "./seed.js";

const app = express();
app.set("trust proxy", true);
app.use(
  cors(
    config.corsOrigins.length
      ? { origin: config.corsOrigins, allowedHeaders: ["Content-Type", "Authorization", "X-Admin-Key"] }
      : undefined,
  ),
);
app.use(express.json());

app.get("/", (_req, res) => res.json({ name: "FleetLine API", health: "/api/health" }));

/** GET /api/config — public, browser-safe settings the frontend loads at start-up. */
app.get("/api/config", (_req, res) => {
  res.json({ googleMaps: config.googleMaps });
});

app.get("/api/health", async (_req, res) => {
  try {
    await query("currencies", { query: "SELECT VALUE COUNT(1) FROM c" });
    res.json({
      ok: true,
      cosmos: describeConnection(),
      baseCurrency: config.baseCurrency,
      auth: authStatus(),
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

app.use("/api/auth", authRoutes);
app.use("/api/currencies", currencyRoutes);
app.use("/api/plans", planRoutes);
app.use("/api/drivers", requireOperator, driverRoutes);
app.use("/api/driver", driverPortalRoutes);
app.use("/api/bookings", requireOperator, bookingRoutes);
app.use("/api/stats", requireOperator, statsRoutes);
app.use("/api/users", requireOperator, userRoutes);

app.use((_req, res) => res.status(404).json({ error: "Not found" }));

// eslint-disable-next-line no-unused-vars -- Express identifies error handlers by arity.
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.statusCode || err.code === 404 ? 404 : 500).json({
    error: err.message || "Internal server error",
  });
});

const conn = describeConnection();
console.log(`Cosmos → ${conn.endpoint} / ${conn.database}${conn.emulator ? " (emulator)" : ""}`);

// Listen straight away so the host (Azure App Service) sees a healthy process
// even while Cosmos is still connecting. /api/health reports 503 until it is ready.
app.listen(config.port, () =>
  console.log(`FleetLine API listening on port ${config.port}`),
);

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

startCosmos();
