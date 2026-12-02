import { pathToFileURL } from "node:url";
import { config } from "./config.js";
import { container, describeConnection, initCosmos } from "./cosmos.js";
import { invalidateCurrencyCache, round } from "./currency.js";
import { hashPassword } from "./password.js";
import { normalizePhone, validatePhone } from "./phone.js";
import { seedUk } from "./seedUk.js";
import { BOOKINGS, CURRENCIES, DEMO_COMPANY, DRIVERS } from "./seedData.js";

/** Builds an ISO timestamp `dayOffset` days ago at local `HH:mm`. */
function at(dayOffset, time) {
  const [h, m] = time.split(":").map(Number);
  const d = new Date();
  d.setDate(d.getDate() - dayOffset);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
}

export async function seed({ log = console.log } = {}) {
  await initCosmos();
  const companyId = DEMO_COMPANY.id;
  const rateOf = new Map(CURRENCIES.map((c) => [c.code, c.rateToBase]));

  for (const c of CURRENCIES) {
    await container("currencies").items.upsert({
      ...c,
      id: c.code,
      isBase: c.code === config.baseCurrency,
      updatedAt: new Date().toISOString(),
    });
  }
  invalidateCurrencyCache();
  log(`  currencies  ${CURRENCIES.length}`);


  const { salt, hash } = hashPassword(DEMO_COMPANY.password);
  await container("companies").items.upsert({
    id: companyId,
    name: DEMO_COMPANY.name,
    email: DEMO_COMPANY.email.toLowerCase(),
    phone: DEMO_COMPANY.phone,
    plan: DEMO_COMPANY.plan,
    displayCurrency: DEMO_COMPANY.displayCurrency,
    baseCurrency: config.baseCurrency,
    country: "PK",
    currency: "PKR",
    timezone: "Asia/Karachi",
    locale: "en-PK",
    distanceUnit: "km",
    subscription: { plan: "growth", status: "active", provider: "comp", startedAt: new Date().toISOString() },
    branding: { displayName: DEMO_COMPANY.name, bookingSlug: companyId, primaryColor: "#0f766e", accentColor: "#f59e0b" },
    createdAt: new Date().toISOString(),
  });
  await container("users").items.upsert({
    id: `U-${companyId}`,
    companyId,
    email: DEMO_COMPANY.email.toLowerCase(),
    name: `${DEMO_COMPANY.name} owner`,
    role: "owner",
    passwordSalt: salt,
    passwordHash: hash,
    createdAt: new Date().toISOString(),
  });
  log(`  companies   1 (${DEMO_COMPANY.email} / ${DEMO_COMPANY.password})`);

  for (const d of DRIVERS) {
    const phoneDigits = normalizePhone(d.phone);
    // Demo PIN is the last four digits of the driver's own phone number.
    const pin = phoneDigits.slice(-4);
    const pinCreds = hashPassword(pin);
    await container("drivers").items.upsert({
      ...d,
      companyId,
      email: null,
      cnic: null,
      phoneDigits,
      phoneE164: validatePhone(d.phone, { country: "PK" }).e164,
      pinSalt: pinCreds.salt,
      pinHash: pinCreds.hash,
      documents: { license: true, registration: true, cnicCopy: true },
      createdAt: new Date().toISOString(),
    });
  }
  log(`  drivers     ${DRIVERS.length} (PIN = last 4 digits of phone)`);

  // Bookings reference drivers by id as well as name, so the driver portal can
  // query its own trips.
  const driverIdByName = new Map(DRIVERS.map((d) => [d.name, d.id]));

  for (const b of BOOKINGS) {
    const rate = rateOf.get(b.currency) ?? 1;
    await container("bookings").items.upsert({
      id: b.id,
      companyId,
      customer: b.customer,
      driverId: b.driver ? (driverIdByName.get(b.driver) ?? null) : null,
      phone: "0321 " + (1000000 + Math.floor(Math.random() * 8999999)),
      pickup: b.pickup,
      dropoff: b.dropoff,
      status: b.status,
      driver: b.driver,
      vehicleType: "Sedan",
      distanceKm: round(2 + Math.random() * 12, 1),
      // Money: stored in base, plus the quoted currency and the rate used.
      fareBase: b.fareBase,
      quoteCurrency: b.currency,
      quoteRateToBase: rate,
      quoteAmount: round(b.fareBase / rate, b.currency === "PKR" ? 0 : 2),
      createdAt: at(b.dayOffset, b.time),
      updatedAt: at(b.dayOffset, b.time),
    });
  }
  log(`  bookings    ${BOOKINGS.length}`);

  await seedUk({ log });
  return { companyId };
}

// Allow `npm run seed` as well as importing seed() from the API.
// pathToFileURL handles the Windows drive-letter form (file:///C:/…), which
// hand-built file:// strings get wrong.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const conn = describeConnection();
  console.log(`Seeding ${conn.database} at ${conn.endpoint}${conn.emulator ? " (emulator)" : ""}`);
  seed()
    .then(() => console.log("Seed complete."))
    .catch((err) => {
      console.error("Seed failed:", err.message);
      process.exit(1);
    });
}
