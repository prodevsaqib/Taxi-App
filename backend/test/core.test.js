import assert from "node:assert/strict";
import { test } from "node:test";
import { issueToken, verifyToken } from "../src/auth.js";
import { driverCompliance } from "../src/compliance.js";
import { candidateE164, validatePhone } from "../src/phone.js";
import { planForMarket, PLANS } from "../src/plans.js";
import { quoteFare } from "../src/tariff.js";

const uk = { id: "t", country: "GB" };

test("tokens round-trip and reject tampering", () => {
  const t = issueToken({ kind: "operator", companyId: "a" });
  assert.equal(verifyToken(t).companyId, "a");
  const [body, sig] = t.split(".");
  const forged = Buffer.from(JSON.stringify({ kind: "operator", companyId: "b", exp: 9e9 })).toString("base64url");
  assert.equal(verifyToken(`${forged}.${sig}`), null);
  assert.equal(verifyToken(`${body}.x${sig}`), null);
});

test("UK, US and PK phone numbers validate in their market", () => {
  assert.equal(validatePhone("07911 123456", { country: "GB" }).e164, "+447911123456");
  assert.equal(validatePhone("(201) 555-0123", { country: "US" }).e164, "+12015550123");
  assert.equal(validatePhone("0300 1234567", { country: "PK" }).e164, "+923001234567");
  assert.equal(validatePhone("12", { country: "GB" }).ok, false);
  assert.ok(candidateE164("0300 1234567").includes("+923001234567"));
});

test("UK fares price per mile with a minimum fare", () => {
  const short = quoteFare(uk, { distanceKm: 1, vehicleType: "Saloon", pickupAt: "2026-06-10T12:00:00Z" });
  assert.equal(short.total, 6); // minimum fare
  const tenMiles = quoteFare(uk, { distanceKm: 16.09344, vehicleType: "Saloon", pickupAt: "2026-06-10T12:00:00Z" });
  assert.equal(tenMiles.total, 25.5); // 3.50 + 10 × 2.20
  assert.equal(tenMiles.distanceUnit, "mi");
});

test("night, bank holiday and airport charges apply", () => {
  const night = quoteFare(uk, { distanceKm: 16.09344, vehicleType: "Saloon", pickupAt: "2026-06-10T23:30:00Z" }); // 00:30 BST
  assert.equal(night.total, 38.25);
  const bankHoliday = quoteFare(uk, { distanceKm: 16.09344, vehicleType: "Saloon", pickupAt: "2026-08-31T12:00:00Z" });
  assert.equal(bankHoliday.surcharge, "Bank holiday");
  const airport = quoteFare(uk, { distanceKm: 16.09344, vehicleType: "Saloon", dropoff: "Heathrow Terminal 5", pickupAt: "2026-06-10T12:00:00Z" });
  assert.equal(airport.total, 32.5);
});

test("fixed prices replace the meter in both directions", () => {
  const company = { ...uk, tariff: { fixedPrices: [{ from: "N1C", to: "Heathrow", price: 65, bothWays: true }] } };
  const q = quoteFare(company, { distanceKm: 30, pickup: "Heathrow T5", dropoff: "London N1C 4QP", pickupAt: "2026-06-10T12:00:00Z" });
  assert.equal(q.fixedPrice, true);
  assert.equal(q.total, 72); // 65 + Heathrow fee
});

test("expired PHV badge blocks dispatch; expiring warns", () => {
  const future = new Date(Date.now() + 400 * 864e5).toISOString().slice(0, 10);
  const soon = new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10);
  const past = new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10);
  const docs = (badge) => ({
    phvDriverLicence: { number: "1", expiry: badge },
    dvlaLicence: { number: "1", expiry: future },
    dbs: { number: "1", expiry: future },
    rightToWork: { number: "ok", verified: true },
    phvVehicleLicence: { number: "1", expiry: future },
    mot: { expiry: future },
    insurance: { number: "1", expiry: future },
  });
  assert.equal(driverCompliance({ compliance: docs(future) }, uk).status, "compliant");
  assert.equal(driverCompliance({ compliance: docs(soon) }, uk).status, "expiring");
  const blocked = driverCompliance({ compliance: docs(past) }, uk);
  assert.equal(blocked.ok, false);
  assert.equal(driverCompliance({}, uk).ok, false); // nothing on file
});

test("plans are priced in local currency", () => {
  const growth = PLANS.find((p) => p.id === "growth");
  assert.equal(planForMarket(growth, "GB").formatted, "£149");
  assert.equal(planForMarket(growth, "US").currency, "USD");
});
