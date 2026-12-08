import { createHash, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import nodemailer from "nodemailer";
import { container } from "./cosmos.js";

/**
 * Transactional email (verification and password reset codes). Sends through
 * the first provider configured, and falls back to the next if one fails:
 *
 *   SMTP_HOST (+ SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS)   any SMTP server
 *   RESEND_API_KEY                                               Resend (resend.com)
 *   SENDGRID_API_KEY                                             SendGrid
 *
 * The sender is SMTP_FROM or EMAIL_FROM, e.g. "FleetLine <no-reply@yourdomain.com>".
 * Without a provider the email is only recorded (status "simulated"), so
 * nobody receives a code: set a provider before relying on verification.
 * EMAIL_MODE=log records without sending and lets local tests read the code.
 */

const providers = () => [process.env.SMTP_HOST && "smtp", process.env.RESEND_API_KEY && "resend", process.env.SENDGRID_API_KEY && "sendgrid"].filter(Boolean);
export const emailProvider = () => providers()[0] || null;

/** Result of the last SMTP login check (no email is sent): shown on /api/health. */
const smtpCheck = { ok: null, error: null, at: null };
export const emailStatus = () => ({
  provider: emailProvider(),
  fallbacks: providers().slice(1),
  from: Boolean(process.env.SMTP_FROM || process.env.EMAIL_FROM),
  smtp: process.env.SMTP_HOST ? { ...smtpCheck } : null,
  last: lastSend,
  mode: process.env.EMAIL_MODE === "log" ? "log" : "send",
});
/** Status of the most recent send, without the address or the code. */
let lastSend = null;
/** Local tests only: the API returns the code so a script can verify. Never set in production. */
export const exposeCodes = () => process.env.EMAIL_MODE === "log";

const from = () => process.env.SMTP_FROM || process.env.EMAIL_FROM || process.env.SMTP_USER || "FleetLine <no-reply@fleetline.app>";

let transport = null;
function smtp() {
  if (transport) return transport;
  const port = Number(process.env.SMTP_PORT) || 587;
  const secure = process.env.SMTP_SECURE ? /^(true|1|yes|ssl|tls)$/i.test(process.env.SMTP_SECURE) : port === 465;
  transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS || "" } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
  return transport;
}

/** Logs in to the SMTP server without sending anything, so a bad setting shows on /api/health. */
export async function checkSmtp() {
  if (!process.env.SMTP_HOST || process.env.EMAIL_MODE === "log") return null;
  try {
    await smtp().verify();
    Object.assign(smtpCheck, { ok: true, error: null, at: new Date().toISOString() });
  } catch (err) {
    Object.assign(smtpCheck, { ok: false, error: err.message, at: new Date().toISOString() });
    console.error("SMTP check failed:", err.message);
  }
  return smtpCheck.ok;
}

async function deliverVia(provider, to, subject, text) {
  if (provider === "smtp") {
    const info = await smtp().sendMail({ from: from(), to, subject, text });
    if (info.rejected?.length) throw new Error(`SMTP rejected the recipient`);
    return { status: "sent", providerId: info.messageId || null };
  }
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

/** Tries each configured provider in order until one accepts the email. */
async function deliver(to, subject, text) {
  const list = providers();
  if (!list.length || process.env.EMAIL_MODE === "log") return { status: "simulated" };
  const errors = [];
  for (const provider of list) {
    try {
      return { ...(await deliverVia(provider, to, subject, text)), provider };
    } catch (err) {
      errors.push(`${provider}: ${err.message}`);
      console.error(`email via ${provider} failed:`, err.message);
    }
  }
  throw new Error(errors.join("; "));
}

/** Sends (or records) an email and logs it for the company. Never throws. */
export async function sendEmail(companyId, { to, subject, text, kind }) {
  let result;
  try {
    result = await deliver(to, subject, text);
  } catch (err) {
    result = { status: "failed", error: err.message };
  }
  lastSend = { status: result.status, provider: result.provider || null, kind, error: result.error || null, at: new Date().toISOString() };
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
