import { readItem } from "./cosmos.js";
import { marketOf } from "./markets.js";
import { tariffOf } from "./tariff.js";

/**
 * Loads the signed-in operator's company once per request (req.company).
 * Routes behind requireOperator / requireDriverToken can call this freely.
 */
export async function loadCompany(req) {
  if (req.company) return req.company;
  const id = req.auth?.companyId;
  req.company = id ? await readItem("companies", id, id) : null;
  return req.company;
}

/** Fills market defaults on a new company document. */
export function applyMarketDefaults(doc, body = {}) {
  const market = marketOf(body.country || doc.country);
  return {
    ...doc,
    country: market.code,
    currency: market.currency,
    displayCurrency: market.currency,
    timezone: market.timezones.includes(body.timezone) ? body.timezone : market.timezone,
    locale: market.locale,
    distanceUnit: market.distanceUnit,
  };
}

/** What every screen needs to render a company's market correctly. */
export function companyContext(company) {
  const t = tariffOf(company);
  return {
    country: t.market.code,
    currency: t.currency,
    timezone: t.timezone,
    locale: company?.locale || t.market.locale,
    distanceUnit: t.distanceUnit,
    mapsRegion: t.market.mapsRegion,
    dialCode: t.market.dialCode,
    vehicleTypes: t.vehicleTypes,
    tax: { ...t.market.tax, ...(company?.tax || {}) },
    licensing: t.market.licensing,
  };
}
