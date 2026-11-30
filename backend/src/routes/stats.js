import { Router } from "express";
import { loadCompany } from "../company.js";
import { driverCompliance } from "../compliance.js";
import { query } from "../cosmos.js";
import { format, getCurrency, present } from "../currency.js";
import { presentBookings } from "../present.js";
import { startOfLocalDay, tariffOf } from "../tariff.js";

const router = Router();

const clean = ({ _rid, _self, _etag, _attachments, _ts, ...b }) => b;
const EARNING = ["completed", "in-progress", "arrived", "assigned"];

/**
 * Totals bookings in one currency. Rows quoted in that currency add their exact
 * quoted amount; anything else is converted from base at today's rate.
 */
async function sumIn(rows, code) {
  const cur = await getCurrency(code);
  let base = 0;
  let exact = 0;
  for (const b of rows) {
    if (b.quoteCurrency === cur?.code && b.quoteAmount != null) exact += Number(b.quoteAmount);
    else base += Number(b.fareBase || 0);
  }
  const fromBase = await present(base, code);
  const amount = Math.round((exact + fromBase.amount) * 100) / 100;
  return { ...fromBase, amount, formatted: cur ? format(amount, cur) : fromBase.formatted };
}

/** GET /api/stats/overview?currency= — dispatch dashboard headline numbers. */
router.get("/overview", async (req, res, next) => {
  try {
    const { companyId } = req.auth;
    const company = await loadCompany(req);
    const { timezone, currency: companyCurrency } = tariffOf(company);
    const currency = req.query.currency || companyCurrency;
    const since = startOfLocalDay(timezone);
    const parameters = [{ name: "@companyId", value: companyId }];

    const [drivers, today, recent, upcoming] = await Promise.all([
      query("drivers", { query: "SELECT * FROM c WHERE c.companyId = @companyId", parameters }),
      query("bookings", {
        query:
          "SELECT c.status, c.fareBase, c.quoteAmount, c.quoteCurrency, c.createdAt, c.pickupAt, c.source FROM c WHERE c.companyId = @companyId AND (c.createdAt >= @since OR c.pickupAt >= @since)",
        parameters: [...parameters, { name: "@since", value: since }],
      }),
      query("bookings", {
        query: "SELECT TOP 8 * FROM c WHERE c.companyId = @companyId ORDER BY c.createdAt DESC",
        parameters,
      }),
      query("bookings", {
        query: "SELECT VALUE COUNT(1) FROM c WHERE c.companyId = @companyId AND c.status = 'scheduled'",
        parameters,
      }),
    ]);

    const countBy = (list, value) => list.filter((x) => x.status === value).length;
    const compliance = drivers.map((d) => driverCompliance(d, company).status);

    // Bookings per hour today (local time) for the activity chart.
    const hourOf = (iso) =>
      Number(new Intl.DateTimeFormat("en-GB", { timeZone: timezone, hour: "2-digit", hourCycle: "h23" }).format(new Date(iso)));
    const perHour = Array.from({ length: 24 }, () => 0);
    for (const b of today) if (b.createdAt >= since) perHour[hourOf(b.createdAt)] += 1;

    res.json({
      activeRides: countBy(today, "in-progress") + countBy(today, "arrived"),
      waitingJobs: countBy(today, "waiting"),
      scheduled: upcoming[0] || 0,
      driversWaiting: drivers.filter((d) => d.status === "waiting").length,
      driversOnTrip: drivers.filter((d) => d.status === "on-trip").length,
      driversTotal: drivers.length,
      driversBlocked: compliance.filter((s) => s === "blocked").length,
      driversExpiring: compliance.filter((s) => s === "expiring").length,
      completedToday: countBy(today, "completed"),
      cancelledToday: countBy(today, "cancelled") + countBy(today, "no-show"),
      bookingsToday: today.filter((b) => b.createdAt >= since).length,
      onlineToday: today.filter((b) => b.source === "web").length,
      revenueToday: await sumIn(today.filter((b) => EARNING.includes(b.status)), currency),
      perHour,
      recent: await presentBookings(recent.map(clean), currency),
    });
  } catch (err) {
    next(err);
  }
});

/** GET /api/stats/reports?currency=&status=&range=today|recent|week|month|all|custom&from=&to=&driver=&q=&accountId= */
router.get("/reports", async (req, res, next) => {
  try {
    const { companyId } = req.auth;
    const company = await loadCompany(req);
    const { timezone, currency: companyCurrency } = tariffOf(company);
    const { status, range = "all", driver, q, from, to, accountId } = req.query;
    const currency = req.query.currency || companyCurrency;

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
    if (accountId) {
      sql += " AND c.accountId = @accountId";
      parameters.push({ name: "@accountId", value: accountId });
    }
    const days = { today: 0, recent: 1, week: 6, month: 29 }[range];
    if (days !== undefined) {
      sql += " AND c.createdAt >= @since";
      parameters.push({ name: "@since", value: startOfLocalDay(timezone, days) });
    } else if (range === "custom") {
      if (from) {
        sql += " AND c.createdAt >= @from";
        parameters.push({ name: "@from", value: new Date(from).toISOString() });
      }
      if (to) {
        sql += " AND c.createdAt < @to";
        parameters.push({ name: "@to", value: new Date(new Date(to).getTime() + 86_400_000).toISOString() });
      }
    }
    if (q) {
      sql += " AND (CONTAINS(LOWER(c.customer), @q) OR CONTAINS(LOWER(c.id), @q))";
      parameters.push({ name: "@q", value: String(q).toLowerCase() });
    }
    sql += " ORDER BY c.createdAt DESC";

    const rows = (await query("bookings", { query: sql, parameters })).map(clean);
    const earning = rows.filter((b) => EARNING.includes(b.status));

    // Per-driver earnings for statements and commission.
    const byDriver = new Map();
    for (const b of rows.filter((r) => r.status === "completed" && r.driverId)) {
      const e = byDriver.get(b.driverId) || { driverId: b.driverId, driver: b.driver, jobs: 0, rows: [] };
      e.jobs += 1;
      e.rows.push(b);
      byDriver.set(b.driverId, e);
    }
    const driverRows = await Promise.all(
      [...byDriver.values()].map(async (e) => ({ driverId: e.driverId, driver: e.driver, jobs: e.jobs, total: await sumIn(e.rows, currency) })),
    );

    const driverNames = await query("bookings", {
      query:
        "SELECT DISTINCT VALUE c.driver FROM c WHERE c.companyId = @companyId AND IS_DEFINED(c.driver) AND c.driver != null",
      parameters: [{ name: "@companyId", value: companyId }],
    });

    res.json({
      count: rows.length,
      completed: rows.filter((b) => b.status === "completed").length,
      cancelled: rows.filter((b) => ["cancelled", "no-show"].includes(b.status)).length,
      total: await sumIn(earning, currency),
      cash: await sumIn(earning.filter((b) => (b.paymentMethod || "cash") === "cash"), currency),
      card: await sumIn(earning.filter((b) => b.paymentMethod === "card"), currency),
      account: await sumIn(earning.filter((b) => b.paymentMethod === "account"), currency),
      byDriver: driverRows.sort((a, b) => b.total.amount - a.total.amount),
      drivers: driverNames.sort(),
      bookings: await presentBookings(rows, currency),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
