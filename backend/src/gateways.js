import { createCipheriv, createHmac } from "node:crypto";
import { container, readItem } from "./cosmos.js";
import { marketOf } from "./markets.js";

/**
 * Payment gateways FleetLine can take subscription payments through. The
 * super admin adds a gateway to the platform and switches it on or off;
 * credentials always come from server environment variables, never the
 * database, so a leaked database row never leaks a merchant secret.
 *
 * Each gateway runs in one of three modes:
 *   live    — live credentials are set
 *   test    — sandbox/test credentials are set (Stripe sk_test_, PayPal sandbox,
 *             JazzCash/Easypaisa sandbox)
 *   demo    — no credentials: a simulated payment page lets the full flow be
 *             shown and tested without any merchant account
 */
export const GATEWAYS = {
  stripe: {
    id: "stripe",
    name: "Card (Stripe)",
    description: "Visa, Mastercard, Amex, Apple Pay and Google Pay through Stripe Checkout.",
    countries: ["GB", "US"],
    currencies: ["GBP", "USD"],
    env: ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"],
    mode: () => {
      const k = process.env.STRIPE_SECRET_KEY || "";
      return k ? (k.startsWith("sk_live") ? "live" : "test") : "demo";
    },
  },
  paypal: {
    id: "paypal",
    name: "PayPal",
    description: "PayPal balance, cards and Pay Later through PayPal Checkout.",
    countries: ["GB", "US"],
    currencies: ["GBP", "USD"],
    env: ["PAYPAL_CLIENT_ID", "PAYPAL_CLIENT_SECRET", "PAYPAL_ENV"],
    mode: () =>
      process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET
        ? process.env.PAYPAL_ENV === "live"
          ? "live"
          : "test"
        : "demo",
  },
  jazzcash: {
    id: "jazzcash",
    name: "JazzCash",
    description: "JazzCash mobile wallet and cards through the JazzCash hosted checkout.",
    countries: ["PK"],
    currencies: ["PKR"],
    env: ["JAZZCASH_MERCHANT_ID", "JAZZCASH_PASSWORD", "JAZZCASH_INTEGRITY_SALT", "JAZZCASH_ENV"],
    mode: () =>
      process.env.JAZZCASH_MERCHANT_ID && process.env.JAZZCASH_PASSWORD && process.env.JAZZCASH_INTEGRITY_SALT
        ? process.env.JAZZCASH_ENV === "live"
          ? "live"
          : "test"
        : "demo",
  },
  easypaisa: {
    id: "easypaisa",
    name: "Easypaisa",
    description: "Easypaisa mobile account and cards through Easypay hosted checkout.",
    countries: ["PK"],
    currencies: ["PKR"],
    env: ["EASYPAISA_STORE_ID", "EASYPAISA_HASH_KEY", "EASYPAISA_ENV"],
    mode: () =>
      process.env.EASYPAISA_STORE_ID && process.env.EASYPAISA_HASH_KEY
        ? process.env.EASYPAISA_ENV === "live"
          ? "live"
          : "test"
        : "demo",
  },
};

const PLATFORM = "__platform";
const DOC_ID = "payment-gateways";

/** Default when the super admin has not touched gateways yet: all four added and on. */
function defaults() {
  return Object.fromEntries(
    Object.keys(GATEWAYS).map((id) => [id, { added: true, enabled: true, label: "", updatedAt: null }]),
  );
}

let cache = { at: 0, value: null };

/** Stored platform choices, merged over defaults. Cached for 30s. */
export async function gatewaySettings({ force = false } = {}) {
  if (!force && cache.value && Date.now() - cache.at < 30_000) return cache.value;
  const doc = await readItem("records", DOC_ID, PLATFORM).catch(() => null);
  const value = { ...defaults(), ...(doc?.gateways || {}) };
  cache = { at: Date.now(), value };
  return value;
}

export async function saveGatewaySettings(gateways) {
  await container("records").items.upsert({
    id: DOC_ID,
    companyId: PLATFORM,
    type: "platform",
    gateways,
    updatedAt: new Date().toISOString(),
  });
  cache = { at: 0, value: null };
  return gatewaySettings({ force: true });
}

/** Whether an env var is set, without revealing it. */
function envStatus(name) {
  const v = process.env[name];
  return { name, set: Boolean(v), preview: v ? `${v.slice(0, 4)}…` : null };
}

/** Full view for the super admin console. */
export async function adminGatewayList() {
  const s = await gatewaySettings();
  return Object.values(GATEWAYS).map((g) => ({
    id: g.id,
    name: g.name,
    description: g.description,
    countries: g.countries,
    currencies: g.currencies,
    mode: g.mode(),
    env: g.env.map(envStatus),
    added: Boolean(s[g.id]?.added),
    enabled: Boolean(s[g.id]?.added && s[g.id]?.enabled),
    label: s[g.id]?.label || "",
    updatedAt: s[g.id]?.updatedAt || null,
  }));
}

/** Methods a company or visitor in `country` may pay with: added, enabled and serving that market. */
export async function methodsFor(country) {
  const code = marketOf(country).code;
  const s = await gatewaySettings();
  return Object.values(GATEWAYS)
    .filter((g) => s[g.id]?.added && s[g.id]?.enabled && g.countries.includes(code))
    .map((g) => ({ id: g.id, name: s[g.id]?.label || g.name, description: g.description, mode: g.mode() }));
}

/* ------------------------------------------------------------------------ */
/* JazzCash hosted checkout (Page Redirection, API v1.1)                     */
/* ------------------------------------------------------------------------ */

const jazzUrl = () =>
  process.env.JAZZCASH_ENV === "live"
    ? "https://payments.jazzcash.com.pk/CustomerPortal/transactionmanagement/merchantform/"
    : "https://sandbox.jazzcash.com.pk/CustomerPortal/transactionmanagement/merchantform/";

/** pp_SecureHash: HMAC-SHA256(salt, salt & non-empty pp_ values sorted by key, joined by &). */
export function jazzcashHash(fields, salt = process.env.JAZZCASH_INTEGRITY_SALT || "") {
  const values = Object.keys(fields)
    .filter((k) => k.startsWith("pp_") && k !== "pp_SecureHash" && fields[k] !== "" && fields[k] != null)
    .sort()
    .map((k) => fields[k]);
  return createHmac("sha256", salt).update([salt, ...values].join("&")).digest("hex").toUpperCase();
}

function pkTime(d) {
  const p = new Date(d.getTime() + 5 * 3_600_000).toISOString(); // Asia/Karachi, no DST
  return p.slice(0, 19).replace(/[-:T]/g, "");
}

export function jazzcashForm({ txnRef, amount, description, returnUrl }) {
  const now = new Date();
  const fields = {
    pp_Version: "1.1",
    pp_TxnType: "MWALLET",
    pp_Language: "EN",
    pp_MerchantID: process.env.JAZZCASH_MERCHANT_ID,
    pp_Password: process.env.JAZZCASH_PASSWORD,
    pp_TxnRefNo: txnRef,
    pp_Amount: String(Math.round(amount * 100)), // paisa
    pp_TxnCurrency: "PKR",
    pp_TxnDateTime: pkTime(now),
    pp_BillReference: txnRef,
    pp_Description: description.slice(0, 100),
    pp_TxnExpiryDateTime: pkTime(new Date(now.getTime() + 3_600_000)),
    pp_ReturnURL: returnUrl,
    ppmpf_1: "",
  };
  fields.pp_SecureHash = jazzcashHash(fields);
  return { action: jazzUrl(), method: "POST", fields };
}

/** True when JazzCash's posted response is authentic and successful. */
export function jazzcashVerify(body) {
  // Without our salt anyone could compute a matching hash, so nothing is authentic.
  if (!body?.pp_SecureHash || !process.env.JAZZCASH_INTEGRITY_SALT) return { ok: false, authentic: false };
  const authentic = jazzcashHash(body) === String(body.pp_SecureHash).toUpperCase();
  return { ok: authentic && body.pp_ResponseCode === "000", authentic, code: body.pp_ResponseCode, txnRef: body.pp_TxnRefNo, amount: Number(body.pp_Amount) };
}

/* ------------------------------------------------------------------------ */
/* Easypaisa (Easypay) hosted checkout                                       */
/* ------------------------------------------------------------------------ */

const easypaisaUrl = () =>
  process.env.EASYPAISA_ENV === "live"
    ? "https://easypay.easypaisa.com.pk/easypay/Index.jsf"
    : "https://easypaystg.easypaisa.com.pk/easypay/Index.jsf";

/** merchantHashedReq: AES-128-ECB(hashKey) of the sorted request string, base64. */
export function easypaisaHash(params, key = process.env.EASYPAISA_HASH_KEY || "") {
  const plain = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  const k = Buffer.alloc(16);
  Buffer.from(key).copy(k);
  const cipher = createCipheriv("aes-128-ecb", k, null);
  return Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]).toString("base64");
}

export function easypaisaForm({ txnRef, amount, returnUrl }) {
  const expiry = new Date(Date.now() + 3_600_000);
  const params = {
    amount: amount.toFixed(1),
    orderRefNum: txnRef,
    paymentMethod: "MA_PAYMENT_METHOD",
    postBackURL: returnUrl,
    storeId: process.env.EASYPAISA_STORE_ID,
    timeStamp: new Date().toISOString().slice(0, 19),
  };
  return {
    action: easypaisaUrl(),
    method: "POST",
    fields: {
      ...params,
      expiryDate: pkTime(expiry).replace(/^(\d{8})(\d{6})$/, "$1 $2"),
      autoRedirect: "1",
      merchantHashedReq: easypaisaHash(params),
    },
  };
}

/* ------------------------------------------------------------------------ */
/* PayPal Orders v2                                                          */
/* ------------------------------------------------------------------------ */

const paypalBase = () =>
  process.env.PAYPAL_ENV === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";

async function paypalToken() {
  const auth = Buffer.from(`${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_CLIENT_SECRET}`).toString("base64");
  const res = await fetch(`${paypalBase()}/v1/oauth2/token`, {
    method: "POST",
    headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
    signal: AbortSignal.timeout(15_000),
  });
  const data = await res.json();
  if (!res.ok) throw Object.assign(new Error(data.error_description || "PayPal sign-in failed"), { statusCode: 502 });
  return data.access_token;
}

export async function paypalCreateOrder({ txnRef, amount, currency, description, returnUrl, cancelUrl }) {
  const token = await paypalToken();
  const res = await fetch(`${paypalBase()}/v2/checkout/orders`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      intent: "CAPTURE",
      purchase_units: [{ reference_id: txnRef, custom_id: txnRef, description, amount: { currency_code: currency, value: amount.toFixed(2) } }],
      application_context: { return_url: returnUrl, cancel_url: cancelUrl, brand_name: "FleetLine", user_action: "PAY_NOW", shipping_preference: "NO_SHIPPING" },
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const data = await res.json();
  if (!res.ok) throw Object.assign(new Error(data.message || "PayPal order failed"), { statusCode: 502 });
  return { orderId: data.id, url: data.links?.find((l) => l.rel === "approve")?.href };
}

export async function paypalCapture(orderId) {
  const token = await paypalToken();
  const res = await fetch(`${paypalBase()}/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(15_000),
  });
  const data = await res.json();
  return { ok: res.ok && data.status === "COMPLETED", txnRef: data.purchase_units?.[0]?.reference_id, data };
}

/* ------------------------------------------------------------------------ */
/* Visitor country                                                           */
/* ------------------------------------------------------------------------ */

const SUPPORTED = ["GB", "US", "PK"];

/**
 * Best guess of a visitor's country from edge/CDN headers. App Service adds
 * none, so the frontend also sends its time zone (`tz`) as a fallback.
 * Returns null when nothing points anywhere supported.
 */
export function countryFromRequest(req) {
  const header =
    req.get("cf-ipcountry") ||
    req.get("x-vercel-ip-country") ||
    req.get("x-country-code") ||
    req.get("x-azure-geo-country") ||
    req.get("cloudfront-viewer-country");
  if (header && SUPPORTED.includes(header.toUpperCase())) return { country: header.toUpperCase(), source: "network" };
  const tz = String(req.query.tz || "");
  if (tz === "Asia/Karachi") return { country: "PK", source: "timezone" };
  if (/^Europe\/(London|Belfast|Guernsey|Jersey|Isle_of_Man)$/.test(tz)) return { country: "GB", source: "timezone" };
  if (/^(America\/(New_York|Chicago|Denver|Phoenix|Los_Angeles|Anchorage|Detroit|Indiana|Kentucky|Boise)|Pacific\/Honolulu)/.test(tz))
    return { country: "US", source: "timezone" };
  const lang = String(req.get("accept-language") || "");
  if (/\b(ur|en)-PK\b/i.test(lang)) return { country: "PK", source: "language" };
  if (/\ben-GB\b/i.test(lang)) return { country: "GB", source: "language" };
  if (/\ben-US\b/i.test(lang)) return { country: "US", source: "language" };
  return null;
}
