import { present } from "./currency.js";

/** Adds a display-currency `fare` object to a booking document. */
export async function presentBooking(b, displayCurrency) {
  return {
    ...b,
    fare: await present(b.fareBase, displayCurrency),
    quote: {
      amount: b.quoteAmount,
      currency: b.quoteCurrency,
      rateToBase: b.quoteRateToBase,
    },
  };
}

export async function presentBookings(list, displayCurrency) {
  return Promise.all(list.map((b) => presentBooking(b, displayCurrency)));
}

export async function presentPlan(p, displayCurrency) {
  return { ...p, price: await present(p.priceBase, displayCurrency) };
}

/** Strips credentials before a company document leaves the API. */
export function publicCompany(c) {
  if (!c) return null;
  const { passwordHash, passwordSalt, _rid, _self, _etag, _attachments, _ts, ...rest } = c;
  return rest;
}

/**
 * Strips a driver's PIN credentials and Cosmos metadata. Every route that
 * returns a driver document must go through this — the dispatcher's driver
 * list is readable by the browser.
 */
export function publicDriver(d) {
  if (!d) return null;
  const { pinHash, pinSalt, _rid, _self, _etag, _attachments, _ts, ...rest } = d;
  return { ...rest, hasPin: Boolean(pinHash) };
}

/** Strips a staff user's password credentials and Cosmos metadata. */
export function publicUser(u) {
  if (!u) return null;
  const { passwordHash, passwordSalt, _rid, _self, _etag, _attachments, _ts, ...rest } = u;
  return rest;
}
