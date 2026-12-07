import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { config } from "./config.js";

/**
 * Signed session tokens and the middleware that enforces them.
 *
 * A token is `base64url(payload).base64url(hmac-sha256(payload))`, signed with
 * AUTH_SECRET. The payload names who the caller is and which company they
 * belong to, so routes take the tenant from the token and never from anything
 * the browser sends.
 *
 *   operator: { kind: "operator", companyId, role, exp }
 *   driver:   { kind: "driver", driverId, companyId, exp }
 *   passenger:{ kind: "passenger", passengerId, companyId, v, exp } (mobile app)
 */

let secret = config.auth.secret;
if (!secret) {
  // Without a configured secret every restart signs everyone out, which is safe
  // but annoying. /api/health reports it so it is noticed.
  secret = randomBytes(32).toString("hex");
  console.warn("AUTH_SECRET is not set: using a random secret, so sessions end when the API restarts.");
}

const TTL_SECONDS = {
  operator: 12 * 60 * 60,
  driver: 7 * 24 * 60 * 60,
  track: 14 * 24 * 60 * 60,
  passenger: 30 * 24 * 60 * 60,
};

const b64 = (buf) => Buffer.from(buf).toString("base64url");
const sign = (data) => createHmac("sha256", secret).update(data).digest("base64url");

export function issueToken(payload) {
  const exp = Math.floor(Date.now() / 1000) + (TTL_SECONDS[payload.kind] ?? TTL_SECONDS.operator);
  const body = b64(JSON.stringify({ ...payload, exp }));
  return `${body}.${sign(body)}`;
}

/** Returns the payload of a valid, unexpired token, or null. */
export function verifyToken(token) {
  const [body, sig] = String(token || "").split(".");
  if (!body || !sig) return null;
  const expected = Buffer.from(sign(body));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (!payload.exp || payload.exp < Date.now() / 1000) return null;
    return payload;
  } catch {
    return null;
  }
}

function bearer(req) {
  const header = req.get("authorization") || "";
  return header.startsWith("Bearer ") ? header.slice(7).trim() : "";
}

function requireKind(kind) {
  return (req, res, next) => {
    const payload = verifyToken(bearer(req));
    if (!payload || payload.kind !== kind) {
      return res.status(401).json({ error: "Please sign in again" });
    }
    req.auth = payload;
    next();
  };
}

/** Dispatch staff of a fleet operator. Sets req.auth.companyId. */
export const requireOperator = requireKind("operator");

/** A signed-in driver. Sets req.auth.driverId and req.auth.companyId. */
export const requireDriverToken = requireKind("driver");

/**
 * Blocks an operator whose email is not verified yet. Their token can only
 * sign in, read /auth/me and verify. Tokens issued before verification
 * existed carry no flag and pass.
 */
export function requireVerifiedEmail(req, res, next) {
  if (req.auth?.ev === false) {
    return res.status(403).json({ error: "Verify your email address to continue", code: "EMAIL_NOT_VERIFIED" });
  }
  next();
}

/** Restricts a route to operator roles, e.g. requireRole("owner"). */
export function requireRole(...roles) {
  return (req, res, next) =>
    roles.includes(req.auth?.role)
      ? next()
      : res.status(403).json({ error: "Your role cannot do that" });
}

/**
 * Platform administration (seeding, global exchange rates). Needs the
 * ADMIN_KEY in an `X-Admin-Key` header; with no key configured these routes
 * are closed everywhere except a local emulator.
 */
export function requirePlatformAdmin(req, res, next) {
  const key = config.auth.adminKey;
  if (!key) {
    return config.isLocal
      ? next()
      : res.status(403).json({ error: "Platform administration is disabled on this server" });
  }
  const given = Buffer.from(req.get("x-admin-key") || "");
  const expected = Buffer.from(key);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return res.status(403).json({ error: "Platform administration needs the admin key" });
  }
  next();
}

export const authStatus = () => ({
  secretConfigured: Boolean(config.auth.secret),
  adminKeyConfigured: Boolean(config.auth.adminKey),
});
