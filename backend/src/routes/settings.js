import { Router } from "express";
import { requireRole } from "../auth.js";
import { loadCompany } from "../company.js";
import { container } from "../cosmos.js";
import { MARKETS, UK_LICENSING_AUTHORITIES, marketOf } from "../markets.js";
import { publicCompany } from "../present.js";
import { quoteFare, tariffOf } from "../tariff.js";

/**
 * Operator settings: market and locale, tariff, vehicle classes, licensing
 * and branding. Mounted behind requireOperator.
 */
const router = Router();

const num = (v, fallback = 0) => (Number.isFinite(Number(v)) ? Number(v) : fallback);
const str = (v, max = 200) => String(v ?? "").trim().slice(0, max);
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const COLOR = /^#[0-9a-fA-F]{6}$/;

function cleanTariff(t = {}, base) {
  const list = (v) => (Array.isArray(v) ? v.slice(0, 100) : []);
  return {
    baseFare: num(t.baseFare, base.baseFare),
    perUnit: num(t.perUnit, base.perUnit),
    minimumFare: num(t.minimumFare, base.minimumFare),
    perWaitingMinute: num(t.perWaitingMinute, base.perWaitingMinute),
    freeWaitingMinutes: num(t.freeWaitingMinutes, base.freeWaitingMinutes),
    cancellationFee: num(t.cancellationFee, base.cancellationFee),
    surcharges: list(t.surcharges ?? base.surcharges)
      .map((s, i) => ({
        id: str(s.id || `s${i}`, 40),
        name: str(s.name, 60) || "Surcharge",
        kind: ["time", "bankHoliday", "dates"].includes(s.kind) ? s.kind : "time",
        start: HHMM.test(s.start) ? s.start : undefined,
        end: HHMM.test(s.end) ? s.end : undefined,
        dates: Array.isArray(s.dates) ? s.dates.map((d) => str(d, 5)).filter((d) => /^\d\d-\d\d$/.test(d)) : undefined,
        multiplier: Math.min(5, Math.max(1, num(s.multiplier, 1))),
      }))
      .filter((s) => s.kind !== "time" || (s.start && s.end)),
    extras: list(t.extras ?? base.extras).map((e, i) => ({
      id: str(e.id || `x${i}`, 40),
      name: str(e.name, 60),
      amount: Math.max(0, num(e.amount)),
    })),
    airportFees: list(t.airportFees ?? base.airportFees).map((a, i) => ({
      id: str(a.id || `a${i}`, 40),
      name: str(a.name, 80),
      match: str(a.match, 60).toLowerCase(),
      amount: Math.max(0, num(a.amount)),
    })),
    fixedPrices: list(t.fixedPrices ?? base.fixedPrices).map((f, i) => ({
      id: str(f.id || `f${i}`, 40),
      name: str(f.name, 80),
      from: str(f.from, 80),
      to: str(f.to, 80),
      price: Math.max(0, num(f.price)),
      bothWays: f.bothWays !== false,
    })),
  };
}

/** GET /api/settings — everything the settings screens edit, plus reference lists. */
router.get("/", async (req, res, next) => {
  try {
    const company = await loadCompany(req);
    const t = tariffOf(company);
    res.json({
      company: publicCompany(company),
      tariff: t.tariff,
      vehicleTypes: t.vehicleTypes,
      markets: Object.values(MARKETS).map((m) => ({
        code: m.code,
        name: m.name,
        currency: m.currency,
        timezones: m.timezones,
        distanceUnit: m.distanceUnit,
      })),
      licensingAuthorities: UK_LICENSING_AUTHORITIES,
    });
  } catch (err) {
    next(err);
  }
});

/** PUT /api/settings — owner/admin. Any subset of the sections below. */
router.put("/", requireRole("owner", "admin"), async (req, res, next) => {
  try {
    const company = await loadCompany(req);
    const body = req.body || {};
    const patch = {};
    const market = marketOf(company.country);

    if (body.profile) {
      const p = body.profile;
      for (const k of ["name", "phone", "email", "website", "address", "postcode", "companyNumber"]) {
        if (p[k] !== undefined) patch[k] = str(p[k]);
      }
      if (p.timezone && market.timezones.includes(p.timezone)) patch.timezone = p.timezone;
      if (p.distanceUnit && ["mi", "km"].includes(p.distanceUnit)) patch.distanceUnit = p.distanceUnit;
      if (["england-and-wales", "scotland", "northern-ireland"].includes(p.bankHolidayRegion)) patch.bankHolidayRegion = p.bankHolidayRegion;
    }
    if (body.tax) {
      patch.tax = {
        name: str(body.tax.name || market.tax.name, 40),
        rate: Math.min(50, Math.max(0, num(body.tax.rate, market.tax.rate))),
        registered: Boolean(body.tax.registered),
        number: str(body.tax.number, 40),
        // UK PHV fares: whether the operator charges VAT on top of the fare.
        chargeOnFares: Boolean(body.tax.chargeOnFares),
      };
    }
    if (body.licensing) {
      const l = body.licensing;
      patch.licensing = {
        authority: str(l.authority, 80),
        operatorLicenceNumber: str(l.operatorLicenceNumber, 40),
        operatorLicenceExpiry: str(l.operatorLicenceExpiry, 10),
        recordRetentionMonths: Math.max(12, num(l.recordRetentionMonths, 12)),
      };
    }
    if (body.tariff) patch.tariff = cleanTariff(body.tariff, tariffOf(company).tariff);
    if (Array.isArray(body.vehicleTypes)) {
      const types = body.vehicleTypes
        .slice(0, 20)
        .map((v) => ({
          id: str(v.id, 30),
          seats: Math.max(1, Math.round(num(v.seats, 4))),
          multiplier: Math.min(5, Math.max(0.5, num(v.multiplier, 1))),
          accessible: Boolean(v.accessible),
        }))
        .filter((v) => v.id);
      if (!types.length) return res.status(400).json({ error: "Keep at least one vehicle type" });
      patch.vehicleTypes = types;
    }
    if (body.branding) {
      const b = body.branding;
      patch.branding = {
        displayName: str(b.displayName, 60),
        logoUrl: /^https:\/\//.test(b.logoUrl || "") ? str(b.logoUrl, 500) : "",
        primaryColor: COLOR.test(b.primaryColor || "") ? b.primaryColor : "#0f766e",
        accentColor: COLOR.test(b.accentColor || "") ? b.accentColor : "#f59e0b",
        bookingSlug: str(b.bookingSlug || company.id, 40).toLowerCase().replace(/[^a-z0-9-]/g, ""),
        bookingIntro: str(b.bookingIntro, 300),
        supportPhone: str(b.supportPhone, 30),
      };
    }

    const { resource } = await container("companies").items.upsert({
      ...company,
      ...patch,
      updatedAt: new Date().toISOString(),
    });
    req.company = resource;
    const t = tariffOf(resource);
    res.json({ company: publicCompany(resource), tariff: t.tariff, vehicleTypes: t.vehicleTypes });
  } catch (err) {
    next(err);
  }
});

/** POST /api/settings/tariff/test — price a journey against an unsaved tariff. */
router.post("/tariff/test", async (req, res, next) => {
  try {
    const company = await loadCompany(req);
    const draft = req.body?.tariff ? { ...company, tariff: cleanTariff(req.body.tariff, tariffOf(company).tariff) } : company;
    res.json(quoteFare(draft, req.body?.journey || {}));
  } catch (err) {
    next(err);
  }
});

export default router;
