import { container } from "./cosmos.js";
import { hashPassword } from "./password.js";
import { validatePhone } from "./phone.js";
import { quoteFare } from "./tariff.js";

/**
 * UK demo tenant: a TfL-licensed London private hire operator with drivers
 * whose licensing documents cover every compliance state (valid, expiring,
 * expired), a corporate account and a day of bookings.
 */
export const UK_DEMO = {
  id: "thames-cars",
  name: "Thames Executive Cars",
  email: "ops@thamescars.co.uk",
  password: "fleetline",
  phone: "020 7946 0018",
};

const day = (offsetDays) => new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10);

// [name, phone, make, model, colour, reg, type, rating, trips, status, lat, lng, badgeExpiryDays, motExpiryDays, insuranceExpiryDays]
const DRIVERS = [
  ["James Carter", "07700 900101", "Toyota", "Prius", "Silver", "LB21 KXT", "Saloon", 4.9, 1240, "waiting", 51.5145, -0.1235, 400, 200, 150],
  ["Mohammed Hussain", "07700 900102", "Mercedes-Benz", "E-Class", "Black", "LR70 EXC", "Executive", 4.8, 860, "on-trip", 51.5033, -0.1196, 300, 120, 90],
  ["Oliver Bennett", "07700 900103", "Ford", "Galaxy", "Grey", "LC19 MPV", "MPV", 4.7, 530, "waiting", 51.5309, -0.1233, 25, 220, 300],
  ["Priya Sharma", "07700 900104", "Toyota", "Corolla Touring", "White", "LD22 EST", "Estate", 4.9, 710, "waiting", 51.4952, -0.1441, 500, 18, 200],
  ["Daniel Okafor", "07700 900105", "Skoda", "Octavia", "Blue", "LE68 SKD", "Saloon", 4.6, 340, "offline", 51.4613, -0.1156, -6, 90, 120],
  ["Tomasz Nowak", "07700 900106", "Volkswagen", "Caravelle", "Black", "LF20 VAN", "Minibus", 4.7, 220, "on-trip", 51.4700, -0.4543, 365, 150, 60],
  ["Aisha Begum", "07700 900107", "Peugeot", "e-Rifter WAV", "White", "LG71 WAV", "WAV", 4.9, 410, "waiting", 51.5416, -0.1430, 280, 260, 11],
  ["Liam O'Connor", "07700 900108", "Toyota", "Camry", "Black", "LH23 CMY", "Saloon", 4.5, 150, "waiting", 51.5226, -0.1571, 420, 300, 280],
];

const PLACES = {
  kingsCross: { name: "King's Cross St Pancras, London N1C 4QP", lat: 51.5308, lng: -0.1238 },
  heathrowT5: { name: "Heathrow Airport Terminal 5, Hounslow TW6 2GA", lat: 51.4723, lng: -0.4887 },
  canaryWharf: { name: "Canary Wharf, One Canada Square, London E14 5AB", lat: 51.5049, lng: -0.0195 },
  shoreditch: { name: "Shoreditch High Street, London E1 6JE", lat: 51.5233, lng: -0.0776 },
  victoria: { name: "London Victoria Station, London SW1V 1JU", lat: 51.4952, lng: -0.1441 },
  gatwick: { name: "Gatwick Airport North Terminal, Horley RH6 0PJ", lat: 51.1617, lng: -0.1772 },
  paddington: { name: "London Paddington, London W2 1HB", lat: 51.5154, lng: -0.1755 },
  claphamJunction: { name: "Clapham Junction, London SW11 2QP", lat: 51.4642, lng: -0.1703 },
  o2: { name: "The O2 Arena, Peninsula Square, London SE10 0DX", lat: 51.503, lng: 0.0032 },
  camden: { name: "Camden Town, London NW1 8NH", lat: 51.5392, lng: -0.1426 },
  cityAirport: { name: "London City Airport, London E16 2PX", lat: 51.5048, lng: 0.0495 },
  wimbledon: { name: "Wimbledon Station, London SW19 7NL", lat: 51.4214, lng: -0.2064 },
};

function km(a, b) {
  const R = 6371;
  const rad = (d) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)) * 1.3 * 10) / 10;
}

// [from, to, status, driverIndex|null, minutesAgo(+)/ahead(-), customer, phone, payment, account?, flight?]
const BOOKINGS = [
  ["heathrowT5", "canaryWharf", "in-progress", 1, 35, "Sarah Mitchell", "07700 900201", "account", true, "BA117"],
  ["kingsCross", "shoreditch", "completed", 0, 180, "Tom Harris", "07700 900202", "card"],
  ["victoria", "gatwick", "completed", 3, 240, "Emma Wilson", "07700 900203", "cash"],
  ["paddington", "heathrowT5", "in-progress", 5, 20, "Raj Patel", "07700 900204", "card", false, null],
  ["camden", "kingsCross", "waiting", null, 2, "Chloe Evans", "07700 900205", "cash"],
  ["o2", "claphamJunction", "waiting", null, 1, "Jack Thompson", "07700 900206", "card"],
  ["canaryWharf", "cityAirport", "scheduled", null, -95, "Nina Kowalski", "07700 900207", "account", true],
  ["wimbledon", "heathrowT5", "scheduled", null, -300, "Harry Clarke", "07700 900208", "card", false, "EZY8012"],
  ["shoreditch", "o2", "completed", 7, 400, "Grace Lee", "07700 900209", "cash"],
  ["claphamJunction", "victoria", "cancelled", null, 300, "Ben Foster", "07700 900210", "cash"],
  ["kingsCross", "paddington", "completed", 0, 1500, "Lucy Ward", "07700 900211", "account", true],
  ["cityAirport", "canaryWharf", "completed", 1, 1700, "Michael Brown", "07700 900212", "account", true],
];

export async function seedUk({ log = console.log } = {}) {
  const companyId = UK_DEMO.id;
  const now = new Date().toISOString();
  const company = {
    id: companyId,
    name: UK_DEMO.name,
    email: UK_DEMO.email,
    phone: UK_DEMO.phone,
    address: "Unit 4, 12 Pancras Way, London",
    postcode: "NW1 0PE",
    country: "GB",
    currency: "GBP",
    displayCurrency: "GBP",
    timezone: "Europe/London",
    locale: "en-GB",
    distanceUnit: "mi",
    plan: "growth",
    subscription: { plan: "growth", status: "active", provider: "comp", startedAt: now },
    tax: { name: "VAT", rate: 20, registered: true, number: "GB123456789", chargeOnFares: false },
    licensing: {
      authority: "Transport for London (TfL)",
      operatorLicenceNumber: "008765",
      operatorLicenceExpiry: day(700),
      recordRetentionMonths: 12,
    },
    branding: {
      displayName: "Thames Executive Cars",
      primaryColor: "#0f3d5e",
      accentColor: "#e0a526",
      bookingSlug: "thames-cars",
      bookingIntro: "Licensed London private hire. Airport transfers, business travel and local journeys, 24/7.",
      supportPhone: "020 7946 0018",
    },
    tariff: {
      fixedPrices: [
        { id: "kx-lhr", name: "Central London ⇄ Heathrow", from: "N1C", to: "Heathrow", price: 65, bothWays: true },
        { id: "cw-lcy", name: "Canary Wharf ⇄ City Airport", from: "Canary Wharf", to: "City Airport", price: 22, bothWays: true },
      ],
    },
    privacy: { retentionMonths: 24, dpoEmail: "privacy@thamescars.co.uk" },
    createdAt: now,
  };
  await container("companies").items.upsert(company);

  const { salt, hash } = hashPassword(UK_DEMO.password);
  await container("users").items.upsert({
    id: `U-${companyId}`,
    companyId,
    email: UK_DEMO.email,
    name: "Sophie Turner",
    role: "owner",
    passwordSalt: salt,
    passwordHash: hash,
    createdAt: now,
  });
  const dispatcher = hashPassword("fleetline");
  await container("users").items.upsert({
    id: `U-${companyId}-dispatch`,
    companyId,
    email: "dispatch@thamescars.co.uk",
    name: "Ryan Cooper",
    role: "dispatcher",
    passwordSalt: dispatcher.salt,
    passwordHash: dispatcher.hash,
    createdAt: now,
  });

  const drivers = [];
  for (const [i, d] of DRIVERS.entries()) {
    const [name, phone, make, model, colour, reg, type, rating, trips, status, lat, lng, badgeDays, motDays, insDays] = d;
    const check = validatePhone(phone, { country: "GB" });
    const pin = check.digits.slice(-4);
    const creds = hashPassword(pin);
    const doc = {
      id: `UKD-${String(i + 1).padStart(2, "0")}`,
      companyId,
      name,
      callsign: String(101 + i),
      phone,
      phoneDigits: check.digits,
      phoneE164: check.e164,
      pinSalt: creds.salt,
      pinHash: creds.hash,
      email: null,
      vehicle: `${make} ${model}`,
      vehicleDetails: { make, model, colour, registration: reg, seats: type === "Minibus" ? "8" : type === "MPV" ? "6" : "4" },
      plate: reg,
      type,
      rating,
      trips,
      status: badgeDays < 0 ? "offline" : status,
      location: { lat, lng, at: now, heading: null, speed: null },
      commissionRate: 15,
      compliance: {
        phvDriverLicence: { number: `PHD${String(345670 + i)}`, authority: "Transport for London (TfL)", expiry: day(badgeDays), verified: true },
        dvlaLicence: { number: `${name.split(" ")[1].toUpperCase().padEnd(5, "9").slice(0, 5)}801015AB${i}CD`, expiry: day(2000), verified: true },
        dbs: { number: `0012${String(84512340 + i)}`, expiry: day(600 + i * 30), verified: true },
        rightToWork: { number: "Share code checked", expiry: null, verified: true },
        phvVehicleLicence: { number: `PHV${String(98760 + i)}`, authority: "Transport for London (TfL)", expiry: day(badgeDays + 30), verified: true },
        mot: { expiry: day(motDays), verified: true },
        insurance: { number: `HR-${String(554400 + i)}`, provider: "Zego Hire & Reward", expiry: day(insDays), verified: true },
        v5c: { number: `V5C-${reg.replace(/\s/g, "")}`, verified: true },
      },
      createdAt: now,
    };
    await container("drivers").items.upsert(doc);
    drivers.push(doc);
  }
  log(`  uk demo     ${UK_DEMO.email} / ${UK_DEMO.password} (dispatcher: dispatch@thamescars.co.uk / fleetline)`);
  log(`  uk drivers  ${drivers.length} (PIN = last 4 digits of phone)`);

  const account = {
    id: "AC-THAMES-ACME",
    companyId,
    name: "Acme Capital Partners LLP",
    contactName: "Laura Hughes",
    email: "travel@acmecapital.example",
    phone: "020 7946 0555",
    billingAddress: "25 Bank Street, Canary Wharf, London E14 5JP",
    paymentTermsDays: 30,
    discountPercent: 10,
    poRequired: false,
    active: true,
    createdAt: now,
  };
  await container("accounts").items.upsert(account);

  for (const [i, row] of BOOKINGS.entries()) {
    const [fromKey, toKey, status, driverIndex, minutesAgo, customer, phone, payment, onAccount, flight] = row;
    const from = PLACES[fromKey];
    const to = PLACES[toKey];
    const driver = driverIndex == null ? null : drivers[driverIndex];
    const pickupAt = new Date(Date.now() - minutesAgo * 60_000).toISOString();
    const createdAt = new Date(Date.now() - Math.max(minutesAgo, 30) * 60_000 - 3600_000).toISOString();
    const distanceKm = km(from, to);
    const quote = quoteFare(company, { distanceKm, vehicleType: driver?.type || "Saloon", pickup: from.name, dropoff: to.name, pickupAt });
    const total = onAccount ? Math.round(quote.total * 0.9 * 100) / 100 : quote.total;
    const check = validatePhone(phone, { country: "GB" });
    await container("bookings").items.upsert({
      id: `TC-${String(5001 + i)}`,
      companyId,
      source: i % 4 === 0 ? "web" : "dispatcher",
      customer,
      phone,
      passengerPhoneE164: check.e164,
      email: null,
      pickup: from.name,
      dropoff: to.name,
      vias: [],
      pickupLocation: { lat: from.lat, lng: from.lng },
      dropoffLocation: { lat: to.lat, lng: to.lng },
      pickupAt,
      asap: minutesAgo >= 0,
      status,
      vehicleType: driver?.type || "Saloon",
      passengers: 1 + (i % 3),
      luggage: i % 2,
      extras: [],
      notes: flight ? "Meet in arrivals with name board" : null,
      flightNumber: flight || null,
      accountId: onAccount ? account.id : null,
      accountName: onAccount ? account.name : null,
      paymentMethod: payment,
      distanceKm,
      fareLines: quote.lines,
      fareOverridden: false,
      tax: null,
      quoteCurrency: "GBP",
      quoteRateToBase: 355,
      quoteAmount: total,
      fareBase: Math.round(total * 355 * 100) / 100,
      driver: driver?.name || null,
      driverId: driver?.id || null,
      driverCallsign: driver?.callsign || null,
      driverBadge: driver?.compliance.phvDriverLicence.number || null,
      vehicleReg: driver?.plate || null,
      vehicleDescription: driver?.vehicle || null,
      vehicleColour: driver?.vehicleDetails.colour || null,
      vehiclePlate: driver?.compliance.phvVehicleLicence.number || null,
      bookedByName: i % 4 === 0 ? "Online booking" : "Ryan Cooper",
      history: [{ at: createdAt, status: "waiting", by: "seed", note: "Demo booking" }],
      completedAt: status === "completed" ? new Date(Date.now() - (minutesAgo - 40) * 60_000).toISOString() : undefined,
      createdAt,
      updatedAt: createdAt,
    });
    if (driver && ["assigned", "arrived", "in-progress"].includes(status)) {
      await container("drivers").items.upsert({ ...driver, status: "on-trip", currentBookingId: `TC-${String(5001 + i)}` });
    }
  }
  log(`  uk bookings ${BOOKINGS.length}`);
  return { companyId };
}
