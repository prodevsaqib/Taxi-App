import { config } from "./config.js";
import { query, upsert } from "./cosmos.js";

/**
 * Money model
 * ------------
 * Every amount is persisted in the system base currency (config.baseCurrency)
 * in a `*Base` field. A currency document records `rateToBase`: how many base
 * units one unit of that currency is worth. Conversion is therefore:
 *
 *   base   = amount * rateToBase
 *   amount = base / rateToBase
 *
 * Transactions also snapshot the rate they were booked at, so historical rows
 * keep their original value even after rates move.
 */

const CACHE_TTL_MS = 60_000;
let cache = { at: 0, list: [], byCode: new Map() };

export async function loadCurrencies({ force = false } = {}) {
  if (!force && Date.now() - cache.at < CACHE_TTL_MS && cache.list.length) {
    return cache.list;
  }
  const list = await query("currencies", {
    query: "SELECT * FROM c WHERE c.active = true ORDER BY c.code",
  });
  cache = {
    at: Date.now(),
    list,
    byCode: new Map(list.map((c) => [c.code, c])),
  };
  return list;
}

export function invalidateCurrencyCache() {
  cache = { at: 0, list: [], byCode: new Map() };
}

export async function getCurrency(code) {
  await loadCurrencies();
  return cache.byCode.get(String(code || "").toUpperCase()) || null;
}

/** Resolves a requested currency code, falling back to the system base. */
export async function resolveCurrency(code) {
  return (await getCurrency(code)) || (await getCurrency(config.baseCurrency));
}

export async function toBase(amount, code) {
  const cur = await resolveCurrency(code);
  return round(Number(amount || 0) * cur.rateToBase, 2);
}

export async function fromBase(amountBase, code) {
  const cur = await resolveCurrency(code);
  return round(Number(amountBase || 0) / cur.rateToBase, cur.decimals);
}

/**
 * Turns a base-currency amount into a display object the UI can render as-is.
 * Returns { amount, currency, symbol, formatted, base }.
 */
export async function present(amountBase, code) {
  const cur = await resolveCurrency(code);
  const amount = round(Number(amountBase || 0) / cur.rateToBase, cur.decimals);
  return {
    amount,
    currency: cur.code,
    symbol: cur.symbol,
    formatted: format(amount, cur),
    base: round(Number(amountBase || 0), 2),
    baseCurrency: config.baseCurrency,
  };
}

export function format(amount, cur) {
  const n = Number(amount || 0).toLocaleString("en-US", {
    minimumFractionDigits: cur.decimals,
    maximumFractionDigits: cur.decimals,
  });
  return `${cur.symbol}${n}`;
}

export function round(n, decimals = 2) {
  const f = 10 ** decimals;
  return Math.round((Number(n) + Number.EPSILON) * f) / f;
}

export async function saveCurrency(doc) {
  const saved = await upsert("currencies", {
    ...doc,
    id: doc.code,
    code: doc.code,
    updatedAt: new Date().toISOString(),
  });
  invalidateCurrencyCache();
  return saved;
}
