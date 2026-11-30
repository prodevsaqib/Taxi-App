import cors from "cors";
import express from "express";
import { config } from "./config.js";
import { describeConnection, initCosmos, query } from "./cosmos.js";
import authRoutes from "./routes/auth.js";
import bookingRoutes from "./routes/bookings.js";
import currencyRoutes from "./routes/currencies.js";
import driverPortalRoutes from "./routes/driver.js";
import driverRoutes from "./routes/drivers.js";
import planRoutes from "./routes/plans.js";
import statsRoutes from "./routes/stats.js";
import { seed } from "./seed.js";

// Last Cosmos start-up failure, surfaced on /api/health so it can be diagnosed
// without shell access to the host.
let cosmosInitError = null;

const app = express();
app.use(cors());
app.use(express.json());

app.get("/", (_req, res) => res.json({ name: "FleetLine API", health: "/api/health" }));

app.get("/api/health", async (_req, res) => {
  try {
    await query("currencies", { query: "SELECT VALUE COUNT(1) FROM c" });
    res.json({ ok: true, cosmos: describeConnection(), baseCurrency: config.baseCurrency });
  } catch (err) {
    res.status(503).json({
      ok: false,
      error: cosmosInitError || err.message,
      cosmos: describeConnection(),
    });
  }
});

/** POST /api/seed — (re)load reference and demo data into the emulator. */
app.post("/api/seed", async (_req, res, next) => {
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
app.use("/api/drivers", driverRoutes);
app.use("/api/driver", driverPortalRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api/stats", statsRoutes);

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

initCosmos()
  .then(async () => {
    console.log(`Containers ready: ${conn.containers.join(", ")}`);

    // First run against an empty database: load reference + demo data automatically.
    const [currencyCount] = await query("currencies", { query: "SELECT VALUE COUNT(1) FROM c" });
    if (!currencyCount) {
      console.log("Empty database detected — seeding…");
      await seed({ log: (l) => console.log(l) });
    }
  })
  .catch((err) => {
    console.error("\nCould not reach Cosmos DB.");
    console.error(`  ${err.message}`);
    console.error(
      conn.emulator
        ? "\nIs the Azure Cosmos DB Emulator running? Start it, then restart the API.\n"
        : "\nCheck the COSMOS_ENDPOINT and COSMOS_KEY settings, then restart the API.\n",
    );
  });
