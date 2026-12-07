import { companyContext } from "./company.js";
import { isVerified } from "./email.js";
import { format, getCurrency, present } from "./currency.js";

/**
 * Adds a display-currency `fare` object to a booking document. Shown in the
 * currency it was quoted in (the default), it is exactly the quoted amount.
 */
export async function presentBooking(b, displayCurrency) {
  const code = String(displayCurrency || b.quoteCurrency || "").toUpperCase();
  let fare = await present(b.fareBase, code);
  const quoted = code === b.quoteCurrency && b.quoteAmount != null ? await getCurrency(code) : null;
  if (quoted) fare = { ...fare, amount: b.quoteAmount, formatted: format(b.quoteAmount, quoted) };
  return {
    ...b,
    fare,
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
  return { ...rest, market: companyContext(c) };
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
  const { passwordHash, passwordSalt, emailVerification, passwordReset, _rid, _self, _etag, _attachments, _ts, ...rest } = u;
  return { ...rest, emailVerified: isVerified(u) };
}
