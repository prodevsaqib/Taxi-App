import { Router } from "express";
import { query } from "../cosmos.js";
import { present } from "../currency.js";
import { presentBookings } from "../present.js";

const router = Router();

const clean = ({ _rid, _self, _etag, _attachments, _ts, ...b }) => b;

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

/** GET /api/stats/overview?companyId=&currency= — dashboard headline numbers. */
router.get("/overview", async (req, res, next) => {
  try {
    const { companyId } = req.auth;
    const { currency } = req.query;
    if (!companyId) return res.status(400).json({ error: "companyId is required" });

    const since = startOfToday();
    const parameters = [{ name: "@companyId", value: companyId }];

    const [drivers, todaysBookings, recent] = await Promise.all([
      query("drivers", {
        query: "SELECT c.status FROM c WHERE c.companyId = @companyId",
        parameters,
      }),
      query("bookings", {
        query:
          "SELECT c.status, c.fareBase FROM c WHERE c.companyId = @companyId AND c.createdAt >= @since",
        parameters: [...parameters, { name: "@since", value: since }],
      }),
      query("bookings", {
        query: "SELECT TOP 7 * FROM c WHERE c.companyId = @companyId ORDER BY c.createdAt DESC",
        parameters,
      }),
    ]);

    const countBy = (list, key, value) => list.filter((x) => x[key] === value).length;
    const revenueBase = todaysBookings
      .filter((b) => ["completed", "in-progress", "assigned"].includes(b.status))
      .reduce((sum, b) => sum + Number(b.fareBase || 0), 0);

    res.json({
      activeRides: countBy(todaysBookings, "status", "in-progress"),
      driversWaiting: countBy(drivers, "status", "waiting"),
      driversTotal: drivers.length,
      completedToday: countBy(todaysBookings, "status", "completed"),
      bookingsToday: todaysBookings.length,
      revenueToday: await present(revenueBase, currency),
      recent: await presentBookings(recent.map(clean), currency),
    });
  } catch (err) {
    next(err);
  }
});

/** GET /api/stats/reports?companyId=&currency=&status=&range=&driver=&q= — filtered totals. */
router.get("/reports", async (req, res, next) => {
  try {
    const { companyId } = req.auth;
    const { currency, status, range = "all", driver, q } = req.query;
    if (!companyId) return res.status(400).json({ error: "companyId is required" });

    let sql = "SELECT * FROM c WHERE c.companyId = @companyId";
    const parameters = [{ name: "@companyId", value: companyId }];

    if (status && status !== "all") {
      sql += " AND c.status = @status";
      parameters.push({ name: "@status", value: status });
    }
    if (driver && driver !== "all") {
      sql += " AND c.driver = @driver";
      parameters.push({ name: "@driver", value: driver });
    }
    if (range === "today" || range === "recent") {
      const d = new Date();
      d.setDate(d.getDate() - (range === "today" ? 0 : 1));
      d.setHours(0, 0, 0, 0);
      sql += " AND c.createdAt >= @since";
      parameters.push({ name: "@since", value: d.toISOString() });
    }
    if (q) {
      sql += " AND (CONTAINS(LOWER(c.customer), @q) OR CONTAINS(LOWER(c.id), @q))";
      parameters.push({ name: "@q", value: String(q).toLowerCase() });
    }
    sql += " ORDER BY c.createdAt DESC";

    const rows = (await query("bookings", { query: sql, parameters })).map(clean);
    const totalBase = rows.reduce((sum, b) => sum + Number(b.fareBase || 0), 0);

    // Driver list for the filter dropdown — unfiltered, so options never vanish.
    const driverNames = await query("bookings", {
      query:
        "SELECT DISTINCT VALUE c.driver FROM c WHERE c.companyId = @companyId AND IS_DEFINED(c.driver) AND c.driver != null",
      parameters: [{ name: "@companyId", value: companyId }],
    });

    res.json({
      count: rows.length,
      completed: rows.filter((b) => b.status === "completed").length,
      cancelled: rows.filter((b) => b.status === "cancelled").length,
      total: await present(totalBase, currency),
      drivers: driverNames.sort(),
      bookings: await presentBookings(rows, currency),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
