import { api } from "./api";

const KEY = "fleetline.geo";

/**
 * The visitor's market (GB / US / PK) with its currency and the payment
 * methods enabled there. The API reads edge headers first, then the browser's
 * time zone, which we send along. Cached for the browser session.
 */
export async function detectGeo() {
  try {
    const cached = JSON.parse(sessionStorage.getItem(KEY) || "null");
    if (cached?.country) return cached;
  } catch {
    /* ignore */
  }
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  const geo = await api.geo({ tz });
  try {
    sessionStorage.setItem(KEY, JSON.stringify(geo));
  } catch {
    /* ignore */
  }
  return geo;
}

export const COUNTRIES = [
  { value: "GB", label: "United Kingdom", currency: "GBP" },
  { value: "US", label: "United States", currency: "USD" },
  { value: "PK", label: "Pakistan", currency: "PKR" },
];

export const currencyOf = (country) => COUNTRIES.find((c) => c.value === country)?.currency || "GBP";
