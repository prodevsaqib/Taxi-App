import { createHash, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { container } from "./cosmos.js";

/**
 * Transactional email (verification codes). Sends through the first provider
 * configured:
 *
 *   RESEND_API_KEY      Resend (resend.com)
 *   SENDGRID_API_KEY    SendGrid
 *
 * with EMAIL_FROM as the sender, e.g. "FleetLine <no-reply@yourdomain.com>".
 * Without a provider the email is only recorded (status "simulated"), so
 * nobody receives a code: set a provider before relying on verification.
 * EMAIL_MODE=log records without sending and lets local tests read the code.
 */

export const emailProvider = () => (process.env.RESEND_API_KEY ? "resend" : process.env.SENDGRID_API_KEY ? "sendgrid" : null);
export const emailStatus = () => ({ provider: emailProvider(), from: Boolean(process.env.EMAIL_FROM), mode: process.env.EMAIL_MODE === "log" ? "log" : "send" });
/** Local tests only: the API returns the code so a script can verify. Never set in production. */
export const exposeCodes = () => process.env.EMAIL_MODE === "log";

const from = () => process.env.EMAIL_FROM || "FleetLine <no-reply@fleetline.app>";

async function deliver(to, subject, text) {
  const provider = emailProvider();
  if (!provider || process.env.EMAIL_MODE === "log") return { status: "simulated" };
  if (provider === "resend") {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: from(), to: [to], subject, text }),
      signal: AbortSignal.timeout(10_000),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.message || `Resend ${res.status}`);
    return { status: "sent", providerId: json.id || null };
  }
  const m = from().match(/^(.*)<(.+)>$/);
  const res = await fetch("https://api.sendgrid.com/v3/mail/send", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.SENDGRID_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      personalizations: [{ to: [{ email: to }] }],
      from: m ? { email: m[2].trim(), name: m[1].trim() } : { email: from() },
      subject,
      content: [{ type: "text/plain", value: text }],
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`SendGrid ${res.status}`);
  return { status: "sent", providerId: res.headers.get("x-message-id") };
}

/** Sends (or records) an email and logs it for the company. Never throws. */
export async function sendEmail(companyId, { to, subject, text, kind }) {
  let result;
  try {
    result = await deliver(to, subject, text);
  } catch (err) {
    result = { status: "failed", error: err.message };
  }
  try {
    await container("messages").items.create({
      id: randomUUID(),
      companyId,
      at: new Date().toISOString(),
      channel: "email",
      to,
      // The code itself is not kept in the log.
      body: subject,
      kind,
      bookingId: null,
      status: result.status,
      providerId: result.providerId || null,
      error: result.error || null,
    });
  } catch (err) {
    console.error("email log failed:", err.message);
  }
  return result.status;
}

/* ------------------------------------------------------------------ */
/* Email verification codes                                            */
/* ------------------------------------------------------------------ */

const CODE_MINUTES = 30;
const MAX_ATTEMPTS = 5;
const RESEND_SECONDS = 60;
const hash = (code) => createHash("sha256").update(String(code)).digest("hex");

/** Sets a fresh code on `doc` (a user or passenger) and returns { doc, code }. */
export function newVerification(doc) {
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  return {
    code,
    doc: {
      ...doc,
      emailVerified: false,
      emailVerification: { hash: hash(code), expiresAt: new Date(Date.now() + CODE_MINUTES * 60_000).toISOString(), attempts: 0, sentAt: new Date().toISOString() },
    },
  };
}

export function verificationEmail(code, brandName) {
  return {
    subject: `${code} is your ${brandName} verification code`,
    text: `Your ${brandName} verification code is ${code}.\n\nIt expires in ${CODE_MINUTES} minutes. If you did not sign up, ignore this email.`,
  };
}

/** Seconds to wait before another code may be sent (0 = now). */
export function resendWait(doc) {
  const sent = doc.emailVerification?.sentAt ? new Date(doc.emailVerification.sentAt).getTime() : 0;
  return Math.max(0, Math.ceil((sent + RESEND_SECONDS * 1000 - Date.now()) / 1000));
}

/**
 * Checks a code. Returns { ok, doc, error } where doc is the updated record to
 * save (attempt counted, or verified).
 */
export function checkCode(doc, code) {
  const v = doc.emailVerification;
  if (doc.emailVerified !== false) return { ok: true, doc };
  if (!v) return { ok: false, doc, error: "Request a new code" };
  if (new Date(v.expiresAt) < new Date()) return { ok: false, doc, error: "That code has expired. Request a new one." };
  if (v.attempts >= MAX_ATTEMPTS) return { ok: false, doc, error: "Too many wrong codes. Request a new one." };
  const given = Buffer.from(hash(String(code || "").trim()));
  const good = given.length === Buffer.from(v.hash).length && timingSafeEqual(given, Buffer.from(v.hash));
  if (!good) return { ok: false, doc: { ...doc, emailVerification: { ...v, attempts: v.attempts + 1 } }, error: "That code is not right" };
  const { emailVerification, ...rest } = doc;
  return { ok: true, doc: { ...rest, emailVerified: true, emailVerifiedAt: new Date().toISOString() } };
}

/** Accounts created before verification existed have no flag and count as verified. */
export const isVerified = (doc) => doc?.emailVerified !== false;

/* ------------------------------------------------------------------ */
/* Password reset codes                                                */
/* ------------------------------------------------------------------ */

/** Sets a reset code on `doc` and returns { doc, code }. */
export function newResetCode(doc) {
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  return {
    code,
    doc: { ...doc, passwordReset: { hash: hash(code), expiresAt: new Date(Date.now() + CODE_MINUTES * 60_000).toISOString(), attempts: 0, sentAt: new Date().toISOString() } },
  };
}

export function resetEmail(code, brandName) {
  return {
    subject: `${code} is your ${brandName} password reset code`,
    text: `Use ${code} to set a new ${brandName} password.\n\nIt expires in ${CODE_MINUTES} minutes. If you did not ask for this, ignore this email: your password has not changed.`,
  };
}

export function resetWait(doc) {
  const sent = doc.passwordReset?.sentAt ? new Date(doc.passwordReset.sentAt).getTime() : 0;
  return Math.max(0, Math.ceil((sent + RESEND_SECONDS * 1000 - Date.now()) / 1000));
}

/**
 * Checks a reset code. On success the code is used up and, since the person
 * proved they own the inbox, the email counts as verified. The caller sets the
 * new password on the returned doc.
 */
export function checkResetCode(doc, code) {
  const v = doc.passwordReset;
  if (!v || new Date(v.expiresAt) < new Date()) return { ok: false, doc, error: "That code has expired. Request a new one." };
  if (v.attempts >= MAX_ATTEMPTS) return { ok: false, doc, error: "Too many wrong codes. Request a new one." };
  const given = Buffer.from(hash(String(code || "").trim()));
  const good = given.length === Buffer.from(v.hash).length && timingSafeEqual(given, Buffer.from(v.hash));
  if (!good) return { ok: false, doc: { ...doc, passwordReset: { ...v, attempts: v.attempts + 1 } }, error: "That code is not right" };
  const { passwordReset, emailVerification, ...rest } = doc;
  return { ok: true, doc: { ...rest, emailVerified: true, emailVerifiedAt: rest.emailVerifiedAt || new Date().toISOString() } };
}
