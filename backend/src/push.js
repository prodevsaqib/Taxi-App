import { createSign, randomUUID } from "node:crypto";
import { container, readItem } from "./cosmos.js";

/**
 * Ride notifications to the passenger app. Devices register with
 * POST /api/mobile/v1/operators/:slug/devices. Two kinds of token work:
 *
 *   ExponentPushToken[…]  apps built with Expo: sent through Expo's push
 *                         service, which needs no key (EXPO_ACCESS_TOKEN optional).
 *   anything else         native Android/iOS FCM registration tokens: sent
 *                         through Firebase Cloud Messaging HTTP v1 when
 *                         FCM_PROJECT_ID, FCM_CLIENT_EMAIL and FCM_PRIVATE_KEY
 *                         (a service account) are set.
 *
 * PUSH_MODE=log records each notification without sending it (local tests).
 * Every attempt is written to the company's message log (channel "push"), so
 * it appears in subject access requests. Sending never throws.
 */

const brand = (c) => c?.branding?.displayName || c?.name || "Your taxi";

export function pushText(event, b, company) {
  const vehicle = [b.vehicleColour, b.vehicleDescription].filter(Boolean).join(" ");
  const reg = b.vehicleReg ? ` (${b.vehicleReg})` : "";
  const first = String(b.driver || "Your driver").split(" ")[0];
  switch (event) {
    case "confirmed":
      return { title: "Booking confirmed", body: `${brand(company)} has your booking from ${b.pickup}.` };
    case "assigned":
      return { title: "Driver on the way", body: `${first} is coming in a ${vehicle || "car"}${reg}.` };
    case "arrived":
      return { title: "Your driver is here", body: `${first} is waiting at ${b.pickup}${reg}.` };
    case "in-progress":
      return { title: "On your way", body: `Enjoy the ride to ${b.dropoff}.` };
    case "completed":
      return { title: "Thanks for riding", body: `Your trip with ${brand(company)} is complete. Tap to rate it.` };
    case "cancelled":
      return { title: "Booking cancelled", body: `Booking ${b.id} has been cancelled.` };
    case "no-show":
      return { title: "Missed pick-up", body: `Your driver could not find you at ${b.pickup}. Call us if this is wrong.` };
    default:
      return null;
  }
}

const isExpo = (t) => /^Expo(nent)?PushToken\[.+\]$/.test(t);
const fcmConfigured = () => Boolean(process.env.FCM_PROJECT_ID && process.env.FCM_CLIENT_EMAIL && process.env.FCM_PRIVATE_KEY);
export const pushStatus = () => ({ expo: true, fcm: fcmConfigured(), mode: process.env.PUSH_MODE === "log" ? "log" : "send" });

async function sendExpo(tokens, msg) {
  const res = await fetch("https://exp.host/--/api/v2/push/send", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(process.env.EXPO_ACCESS_TOKEN ? { Authorization: `Bearer ${process.env.EXPO_ACCESS_TOKEN}` } : {}),
    },
    body: JSON.stringify(tokens.map((to) => ({ to, title: msg.title, body: msg.body, data: msg.data, sound: "default", channelId: "rides", priority: "high" }))),
    signal: AbortSignal.timeout(10_000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.errors?.[0]?.message || `Expo ${res.status}`);
  // Tokens Expo says are dead, so they can be forgotten.
  return (json.data || []).map((r, i) => ({ token: tokens[i], ok: r.status === "ok", dead: r.details?.error === "DeviceNotRegistered", error: r.message || null }));
}

let fcmAuth = { token: null, exp: 0 };
async function fcmAccessToken() {
  if (fcmAuth.token && Date.now() < fcmAuth.exp - 60_000) return fcmAuth.token;
  const now = Math.floor(Date.now() / 1000);
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const unsigned = `${enc({ alg: "RS256", typ: "JWT" })}.${enc({
    iss: process.env.FCM_CLIENT_EMAIL,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  })}`;
  const key = process.env.FCM_PRIVATE_KEY.replace(/\\n/g, "\n");
  const jwt = `${unsigned}.${createSign("RSA-SHA256").update(unsigned).sign(key).toString("base64url")}`;
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: jwt }),
    signal: AbortSignal.timeout(10_000),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error_description || "FCM sign-in failed");
  fcmAuth = { token: json.access_token, exp: Date.now() + json.expires_in * 1000 };
  return fcmAuth.token;
}

async function sendFcm(tokens, msg) {
  const access = await fcmAccessToken();
  return Promise.all(
    tokens.map(async (token) => {
      const res = await fetch(`https://fcm.googleapis.com/v1/projects/${process.env.FCM_PROJECT_ID}/messages:send`, {
        method: "POST",
        headers: { Authorization: `Bearer ${access}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          message: {
            token,
            notification: { title: msg.title, body: msg.body },
            data: Object.fromEntries(Object.entries(msg.data).map(([k, v]) => [k, String(v)])),
            android: { priority: "high", notification: { channel_id: "rides" } },
          },
        }),
        signal: AbortSignal.timeout(10_000),
      });
      const json = await res.json().catch(() => ({}));
      const code = json.error?.details?.find((d) => d.errorCode)?.errorCode;
      return { token, ok: res.ok, dead: code === "UNREGISTERED" || res.status === 404, error: res.ok ? null : json.error?.message || `FCM ${res.status}` };
    }),
  );
}

/** Notifies the passenger's registered phones about a booking event. */
export async function pushToPassenger(event, booking, company) {
  try {
    if (!booking?.passengerId || company?.notifications?.push === false) return null;
    const text = pushText(event, booking, company);
    if (!text) return null;
    const passenger = await readItem("passengers", booking.passengerId, company.id);
    const tokens = (passenger?.devices || []).map((d) => d.pushToken).filter(Boolean);
    if (!tokens.length) return null;

    const msg = { ...text, data: { bookingId: booking.id, event, status: booking.status } };
    let results;
    if (process.env.PUSH_MODE === "log") {
      results = tokens.map((token) => ({ token, ok: true, simulated: true }));
    } else {
      const expo = tokens.filter(isExpo);
      const fcm = tokens.filter((t) => !isExpo(t));
      results = [
        ...(expo.length ? await sendExpo(expo, msg).catch((e) => expo.map((token) => ({ token, ok: false, error: e.message }))) : []),
        ...(fcm.length
          ? fcmConfigured()
            ? await sendFcm(fcm, msg).catch((e) => fcm.map((token) => ({ token, ok: false, error: e.message })))
            : fcm.map((token) => ({ token, ok: false, error: "FCM is not configured on the server" }))
          : []),
      ];
    }

    const dead = new Set(results.filter((r) => r.dead).map((r) => r.token));
    if (dead.size) {
      await container("passengers").items.upsert({ ...passenger, devices: passenger.devices.filter((d) => !dead.has(d.pushToken)) });
    }
    const status = results.every((r) => r.simulated) ? "simulated" : results.some((r) => r.ok) ? "sent" : "failed";
    await container("messages").items.create({
      id: randomUUID(),
      companyId: company.id,
      at: new Date().toISOString(),
      channel: "push",
      to: `passenger ${passenger.id} (${tokens.length} device${tokens.length === 1 ? "" : "s"})`,
      body: `${msg.title}: ${msg.body}`,
      kind: `booking.${event}`,
      bookingId: booking.id,
      status,
      error: results.find((r) => r.error)?.error || null,
    });
    return status;
  } catch (err) {
    console.error(`push ${event} failed:`, err.message);
    return null;
  }
}
