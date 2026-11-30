/**
 * In-memory limiter for sign-in attempts. A 4-digit driver PIN has only 10,000
 * values, so failures are capped per login handle (phone or email) as well as
 * per client address. One App Service instance holds the whole count; a
 * scaled-out deployment would need a shared store.
 */

const WINDOW_MS = 15 * 60 * 1000;
const buckets = new Map();

function clientIp(req) {
  // Azure App Service puts the caller first in X-Forwarded-For, sometimes with a port.
  const forwarded = String(req.get("x-forwarded-for") || "").split(",")[0].trim();
  const ip = forwarded || req.socket?.remoteAddress || "unknown";
  return ip.replace(/:\d+$/, "");
}

function hit(key, limit) {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    b = { count: 0, resetAt: now + WINDOW_MS };
    buckets.set(key, b);
  }
  b.count += 1;
  return b.count > limit ? Math.ceil((b.resetAt - now) / 1000) : 0;
}

// Drop expired buckets now and then so the map cannot grow without bound.
setInterval(() => {
  const now = Date.now();
  for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
}, WINDOW_MS).unref();

/**
 * Middleware counting every attempt from one address, and every attempt on one
 * handle (taken from the request body by `handleOf`).
 */
export function loginLimiter({ perIp = 30, perHandle = 8, handleOf = () => "" } = {}) {
  return (req, res, next) => {
    const handle = String(handleOf(req.body || {}) || "").toLowerCase().replace(/\s+/g, "");
    const waitIp = hit(`ip:${req.path}:${clientIp(req)}`, perIp);
    const waitHandle = handle ? hit(`h:${req.path}:${handle}`, perHandle) : 0;
    const wait = Math.max(waitIp, waitHandle);
    if (wait) {
      res.set("Retry-After", String(wait));
      return res
        .status(429)
        .json({ error: `Too many attempts. Try again in ${Math.ceil(wait / 60)} minutes.` });
    }
    next();
  };
}
