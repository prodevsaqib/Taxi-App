import { randomUUID } from "node:crypto";
import { container } from "./cosmos.js";
import { pushToPassenger } from "./push.js";

/**
 * Passenger and driver messages (SMS). Sends through Twilio when
 * TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN / TWILIO_FROM are set; otherwise the
 * message is only recorded with status "simulated", so the whole flow works in
 * demo and test without a paid account. Every message is logged per company.
 */

const twilio = {
  sid: process.env.TWILIO_ACCOUNT_SID || "",
  token: process.env.TWILIO_AUTH_TOKEN || "",
  from: process.env.TWILIO_FROM || "",
};
export const smsConfigured = () => Boolean(twilio.sid && twilio.token && twilio.from);

async function sendViaTwilio(to, body, from) {
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${twilio.sid}/Messages.json`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${twilio.sid}:${twilio.token}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ To: to, From: from || twilio.from, Body: body }),
    signal: AbortSignal.timeout(10_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || `Twilio ${res.status}`);
  return data.sid;
}

/** Sends (or simulates) one SMS. Never throws: a failed text must not fail a booking. */
export async function sendSms(company, { to, body, bookingId = null, kind = "custom" }) {
  if (!to || !body) return null;
  if (company?.notifications?.sms === false) return null;
  const msg = {
    id: randomUUID(),
    companyId: company.id,
    at: new Date().toISOString(),
    channel: "sms",
    to,
    body,
    kind,
    bookingId,
    status: "simulated",
    providerId: null,
    error: null,
  };
  if (smsConfigured()) {
    try {
      msg.providerId = await sendViaTwilio(to, body, company?.notifications?.smsFrom);
      msg.status = "sent";
    } catch (err) {
      msg.status = "failed";
      msg.error = err.message;
    }
  }
  try {
    await container("messages").items.create(msg);
  } catch (err) {
    console.error("message log failed:", err.message);
  }
  return msg;
}

const brand = (company) => company?.branding?.displayName || company?.name || "Your taxi";

/** Standard passenger texts, keyed by booking event. */
export function passengerText(event, booking, company, extra = {}) {
  const name = brand(company);
  const vehicle = [booking.vehicleColour, booking.vehicleDescription, booking.vehicleReg].filter(Boolean).join(" ");
  switch (event) {
    case "confirmed":
      return `${name}: booking ${booking.id} confirmed for ${extra.when || "now"} from ${booking.pickup}. Fare ${extra.fare || ""}. Reply or call to change.`;
    case "assigned":
      return `${name}: ${booking.driver} is on the way in a ${vehicle || "vehicle"}. Booking ${booking.id}.`;
    case "arrived":
      return `${name}: your driver ${booking.driver} has arrived at ${booking.pickup}${vehicle ? ` (${vehicle})` : ""}.`;
    case "completed":
      return `${name}: thanks for travelling with us. Booking ${booking.id} complete.`;
    case "cancelled":
      return `${name}: booking ${booking.id} has been cancelled.`;
    default:
      return null;
  }
}

/** Texts the passenger about a booking event, if they gave a number. */
export async function notifyPassenger(event, booking, company, extra) {
  // App passengers also get a push notification. Not awaited: it never throws
  // and a slow push service must not hold up the booking.
  pushToPassenger(event, booking, company);
  const to = booking.passengerPhoneE164 || null;
  const body = passengerText(event, booking, company, extra);
  if (!to || !body) return null;
  return sendSms(company, { to, body, bookingId: booking.id, kind: `booking.${event}` });
}
