/**
 * End-to-end check of the passenger mobile API (/api/mobile/v1) against a
 * running API, with a dummy operator, drivers and rides. Everything it creates
 * is deleted at the end, also when a check fails.
 *
 *   API_BASE=http://localhost:4100 ADMIN_KEY=... node scripts/mobile-e2e.mjs
 */
const API = (process.env.API_BASE || "http://localhost:4100").replace(/\/$/, "");
const ADMIN_KEY = process.env.ADMIN_KEY || "";
const RUN = Date.now().toString(36);
let passed = 0;
const failures = [];
const created = new Set();
let n = 100000 + Math.floor(Math.random() * 800000);
const ukMobile = () => `07400 ${n++}`;

async function call(method, path, { token, body, admin, expect } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (admin && ADMIN_KEY) headers["X-Admin-Key"] = ADMIN_KEY;
  const res = await fetch(`${API}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => null);
  if (expect !== undefined && res.status !== expect) throw new Error(`${method} ${path} → ${res.status} (wanted ${expect}): ${JSON.stringify(data).slice(0, 250)}`);
  return { status: res.status, data };
}
async function check(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failures.push({ name, error: err.message });
    console.log(`  ✗ ${name}\n      ${err.message}`);
  }
}
const ok = (c, m) => {
  if (!c) throw new Error(m);
};
const day = (d) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
const KX = { pickup: "King's Cross Station, N1C 4QP", pickupLocation: { lat: 51.5308, lng: -0.1238 } };
const SHARD = { dropoff: "The Shard, SE1 9SY", dropoffLocation: { lat: 51.5045, lng: -0.0865 } };

async function main() {
  const health = await call("GET", "/api/health");
  if (!health.data?.ok) throw new Error("API not healthy");

  // Operator with one licensed driver online near King's Cross.
  const op = await call("POST", "/api/auth/signup", { expect: 201, body: { company: `E2E Mobile Cabs ${RUN}`, email: `e2e-mob-op-${RUN}@example.com`, password: "e2e-password-1", country: "GB", plan: "growth" } });
  created.add(op.data.company.id);
  const slug = op.data.company.branding?.bookingSlug || op.data.company.id;
  if (!op.data.devCode) throw new Error("Run the API with EMAIL_MODE=log so tests can read verification codes");
  const otoken = (await call("POST", "/api/auth/verify-email", { token: op.data.token, expect: 200, body: { code: op.data.devCode } })).data.token;
  const M = `/api/mobile/v1/operators/${slug}`;
  const comp = { phvDriverLicence: { number: "PHV1", authority: "Transport for London (TfL)", expiry: day(300) }, dvlaLicence: { number: "D1", expiry: day(900) }, dbs: { number: "B1", expiry: day(500) }, rightToWork: { verified: true }, phvVehicleLicence: { number: "PL1", authority: "Transport for London (TfL)", expiry: day(300) }, mot: { expiry: day(200) }, insurance: { number: "I1", provider: "Dummy", expiry: day(200) } };
  const dphone = ukMobile();
  await call("POST", "/api/drivers", { token: otoken, expect: 201, body: { name: "E2E Driver Dan", phone: dphone, pin: "1234", type: "Saloon", vehicle: { make: "Toyota", model: "Prius", colour: "Silver", registration: "E2E 001" }, compliance: comp } });
  const dl = await call("POST", "/api/driver/login", { expect: 200, body: { phone: dphone, pin: "1234" } });
  const dt = dl.data.token;
  await call("PATCH", "/api/driver/availability", { token: dt, expect: 200, body: { online: true } });
  await call("POST", "/api/driver/location", { token: dt, expect: 200, body: { lat: 51.532, lng: -0.125 } });

  console.log("\nOperator profile and quotes");
  await check("App loads the operator's branding, vehicles and currency", async () => {
    const r = await call("GET", M, { expect: 200 });
    ok(r.data.market.currency === "GBP" && r.data.vehicleTypes.length > 0 && r.data.name.startsWith("E2E"), JSON.stringify(r.data).slice(0, 200));
  });
  await check("Unknown operator returns 404", async () => {
    await call("GET", "/api/mobile/v1/operators/no-such-operator-xyz", { expect: 404 });
  });
  await check("Quote prices every vehicle class from map points", async () => {
    const r = await call("POST", `${M}/quote`, { expect: 200, body: { ...KX, ...SHARD } });
    ok(r.data.options.length > 1 && r.data.options.every((o) => o.total > 0), "options");
    ok(r.data.distance.unit === "mi" && r.data.distance.value > 1, JSON.stringify(r.data.distance));
  });
  await check("Operator profile says drivers join through the company, not the passenger app", async () => {
    const r = await call("GET", M, { expect: 200 });
    ok(r.data.drivers?.selfSignup === false && r.data.drivers.signIn === "phone-and-pin" && r.data.emailVerificationRequired === true, JSON.stringify(r.data.drivers));
  });
  await check("Address search through the server (Google Places)", async () => {
    const r = await call("GET", `${M}/places/autocomplete?q=Kings%20Cross%20Station&sessionToken=e2e-${RUN}`);
    if (r.status === 503 && /not set up/.test(r.data?.error)) {
      console.log("      (skipped: no Google key on this server)");
      return;
    }
    ok(r.status === 200 && r.data.suggestions.length > 0, `${r.status} ${JSON.stringify(r.data).slice(0, 200)}`);
    const first = r.data.suggestions[0];
    ok(first.placeId && first.title, JSON.stringify(first));
    const d = await call("GET", `${M}/places/${first.placeId}?sessionToken=e2e-${RUN}`, { expect: 200 });
    ok(typeof d.data.lat === "number" && typeof d.data.lng === "number" && d.data.address, JSON.stringify(d.data));
    await call("GET", `${M}/places/bad id!`, { expect: 400 });
    const short = await call("GET", `${M}/places/autocomplete?q=k`, { expect: 200 });
    ok(short.data.suggestions.length === 0, "short query");
  });
  await check("Quote without locations is refused", async () => {
    await call("POST", `${M}/quote`, { expect: 400, body: { pickup: "a", dropoff: "b" } });
  });

  console.log("\nPassenger accounts");
  const email = `e2e-pax-${RUN}@example.com`;
  let token, other;
  await check("Register validates and creates an account", async () => {
    await call("POST", `${M}/auth/register`, { expect: 400, body: { name: "E2E", email: "bad", phone: ukMobile(), password: "e2e-password-1" } });
    await call("POST", `${M}/auth/register`, { expect: 400, body: { name: "E2E", email, phone: "123", password: "e2e-password-1" } });
    const r = await call("POST", `${M}/auth/register`, { expect: 201, body: { name: "E2E Passenger Pat", email, phone: ukMobile(), password: "e2e-password-1" } });
    token = r.data.token;
    ok(r.data.passenger.email === email && !("passwordHash" in r.data.passenger) && !("emailVerification" in r.data.passenger), "passenger view");
    ok(r.data.verificationRequired === true && r.data.passenger.emailVerified === false && r.data.devCode, "verification required");
    globalThis.firstCode = r.data.devCode;
    await call("POST", `${M}/auth/register`, { expect: 409, body: { name: "E2E", email, phone: ukMobile(), password: "e2e-password-1" } });
  });
  await check("Unverified passenger cannot book; wrong code refused; resend is rate-limited; right code verifies", async () => {
    const blocked = await call("POST", `${M}/bookings`, { token, body: { ...KX, ...SHARD, vehicleType: "Saloon" } });
    ok(blocked.status === 403 && blocked.data.code === "EMAIL_NOT_VERIFIED", `${blocked.status} ${JSON.stringify(blocked.data)}`);
    const wrong = await call("POST", `${M}/auth/verify-email`, { token, body: { code: "000000" === globalThis.firstCode ? "111111" : "000000" } });
    ok(wrong.status === 400 && wrong.data.code === "INVALID_CODE", JSON.stringify(wrong.data));
    await call("POST", `${M}/auth/resend-verification`, { token, expect: 429 });
    const v = await call("POST", `${M}/auth/verify-email`, { token, expect: 200, body: { code: globalThis.firstCode } });
    ok(v.data.passenger.emailVerified === true, "verified");
    const again = await call("POST", `${M}/auth/resend-verification`, { token, expect: 200 });
    ok(again.data.alreadyVerified === true, "already verified");
  });
  await check("Login works and a wrong password is refused", async () => {
    await call("POST", `${M}/auth/login`, { expect: 401, body: { email, password: "nope-nope-1" } });
    const r = await call("POST", `${M}/auth/login`, { expect: 200, body: { email, password: "e2e-password-1" } });
    token = r.data.token;
  });
  await check("Profile, saved places and push device", async () => {
    await call("GET", `${M}/me`, { token, expect: 200 });
    const p = await call("PATCH", `${M}/me`, { token, expect: 200, body: { name: "E2E Pat Smith" } });
    ok(p.data.passenger.name === "E2E Pat Smith", "rename");
    const pl = await call("PUT", `${M}/places`, { token, expect: 200, body: { places: [{ label: "Home", address: "1 Test Street", lat: 51.5, lng: -0.1 }, { label: "", address: "x" }] } });
    ok(pl.data.places.length === 1, "places filter");
    await call("POST", `${M}/devices`, { token, expect: 200, body: { pushToken: "ExponentPushToken[e2e]", platform: "android" } });
  });
  await check("Signed-out and wrong-operator tokens are refused", async () => {
    await call("GET", `${M}/me`, { expect: 401 });
    await call("GET", `${M}/me`, { token: otoken, expect: 401 });
    await call("GET", `${M}/me`, { token: dt, expect: 401 });
  });
  const r2 = await call("POST", `${M}/auth/register`, { expect: 201, body: { name: "E2E Other", email: `e2e-pax2-${RUN}@example.com`, phone: ukMobile(), password: "e2e-password-1" } });
  other = r2.data.token;
  await call("POST", `${M}/auth/verify-email`, { token: other, expect: 200, body: { code: r2.data.devCode } });

  console.log("\nRides");
  let ride;
  await check("Book now: priced, auto-allocated to the nearby driver, visible to dispatch", async () => {
    await call("POST", `${M}/bookings`, { token, expect: 400, body: { pickup: "x", dropoff: "y", vehicleType: "Saloon" } });
    const r = await call("POST", `${M}/bookings`, { token, expect: 201, body: { ...KX, ...SHARD, vehicleType: "Saloon", passengers: 2, notes: "E2E", paymentMethod: "card" } });
    ride = r.data;
    ok(ride.fare.currency === "GBP" && ride.fare.amount > 0, "fare");
    ok(ride.phase === "driver_on_way" && ride.driver?.firstName === "E2E", `phase ${ride.phase} driver ${JSON.stringify(ride.driver)}`);
    ok(ride.driverLocation && ride.etaMinutes >= 1, "live location / ETA");
    ok(!("phone" in (ride.driver || {})), "driver phone leaked");
    const dash = await call("GET", `/api/bookings/${ride.id}`, { token: otoken, expect: 200 });
    ok(dash.data.source === "app" && dash.data.bookedByName === "Passenger app", "dispatch view");
  });
  await check("Another passenger cannot see or cancel this ride", async () => {
    await call("GET", `${M}/bookings/${ride.id}`, { token: other, expect: 404 });
    await call("POST", `${M}/bookings/${ride.id}/cancel`, { token: other, expect: 404 });
    const list = await call("GET", `${M}/bookings`, { token: other, expect: 200 });
    ok(list.data.length === 0, "other passenger sees rides");
  });
  await check("Passenger follows the driver: arrived, on trip, completed", async () => {
    await call("PATCH", `/api/driver/trips/${ride.id}`, { token: dt, expect: 200, body: { status: "arrived" } });
    let r = await call("GET", `${M}/bookings/${ride.id}`, { token, expect: 200 });
    ok(r.data.phase === "driver_arrived" && r.data.canCancel === false, r.data.phase);
    await call("POST", `${M}/bookings/${ride.id}/cancel`, { token, expect: 409 });
    await call("POST", `${M}/bookings/${ride.id}/rating`, { token, expect: 409, body: { stars: 5 } });
    await call("PATCH", `/api/driver/trips/${ride.id}`, { token: dt, expect: 200, body: { status: "in-progress" } });
    r = await call("GET", `${M}/bookings/${ride.id}`, { token, expect: 200 });
    ok(r.data.phase === "on_trip", r.data.phase);
    await call("PATCH", `/api/driver/trips/${ride.id}`, { token: dt, expect: 200, body: { status: "completed" } });
    r = await call("GET", `${M}/bookings/${ride.id}`, { token, expect: 200 });
    ok(r.data.phase === "completed" && r.data.driverLocation === null, r.data.phase);
  });
  await check("Push notifications logged for each step of the ride", async () => {
    let kinds = [];
    for (let i = 0; i < 10 && kinds.length < 5; i++) {
      await new Promise((r) => setTimeout(r, 500));
      const sar = await call("GET", `/api/privacy/subject?email=${encodeURIComponent(email)}`, { token: otoken, expect: 200 });
      kinds = sar.data.messages.filter((m) => m.channel === "push" && m.bookingId === ride.id).map((m) => m.kind);
    }
    for (const k of ["confirmed", "assigned", "arrived", "in-progress", "completed"]) ok(kinds.includes(`booking.${k}`), `missing push booking.${k}; got ${kinds}`);
  });
  await check("Rate a finished ride", async () => {
    await call("POST", `${M}/bookings/${ride.id}/rating`, { token, expect: 400, body: { stars: 9 } });
    const r = await call("POST", `${M}/bookings/${ride.id}/rating`, { token, expect: 200, body: { stars: 5, comment: "E2E great" } });
    ok(r.data.rating.stars === 5, "rating");
  });
  let pre;
  await check("Pre-book for tomorrow, see it under upcoming, then cancel", async () => {
    const r = await call("POST", `${M}/bookings`, { token, expect: 201, body: { ...SHARD, ...KX, pickup: "The Shard", pickupLocation: SHARD.dropoffLocation, dropoff: "King's Cross", dropoffLocation: KX.pickupLocation, vehicleType: "Saloon", pickupAt: new Date(Date.now() + 864e5).toISOString() } });
    pre = r.data;
    ok(pre.phase === "scheduled" && pre.canCancel, pre.phase);
    const up = await call("GET", `${M}/bookings?scope=upcoming`, { token, expect: 200 });
    ok(up.data.some((b) => b.id === pre.id), "upcoming");
  });
  await check("Account deletion is blocked while a ride is open", async () => {
    await call("DELETE", `${M}/me`, { token, expect: 409, body: { password: "e2e-password-1" } });
  });
  await check("Cancelling frees it; past list shows completed and cancelled", async () => {
    const c = await call("POST", `${M}/bookings/${pre.id}/cancel`, { token, expect: 200, body: { reason: "E2E" } });
    ok(c.data.phase === "cancelled", c.data.phase);
    const past = await call("GET", `${M}/bookings?scope=past`, { token, expect: 200 });
    ok(past.data.length === 2, `past ${past.data.length}`);
    const active = await call("GET", `${M}/bookings?scope=active`, { token, expect: 200 });
    ok(active.data.length === 0, "active");
  });
  await check("Forgot password: code by email, wrong code refused, reset signs in and ends old sessions", async () => {
    const unknown = await call("POST", `${M}/auth/forgot-password`, { expect: 200, body: { email: `nobody-${RUN}@example.com` } });
    ok(unknown.data.sent === true && !unknown.data.devCode, "unknown email must look the same");
    const f = await call("POST", `${M}/auth/forgot-password`, { expect: 200, body: { email } });
    ok(f.data.devCode, "reset code");
    const bad = await call("POST", `${M}/auth/reset-password`, { body: { email, code: f.data.devCode === "000000" ? "111111" : "000000", newPassword: "e2e-password-9" } });
    ok(bad.status === 400 && bad.data.code === "INVALID_CODE", JSON.stringify(bad.data));
    const r = await call("POST", `${M}/auth/reset-password`, { expect: 200, body: { email, code: f.data.devCode, newPassword: "e2e-password-9" } });
    await call("GET", `${M}/me`, { token, expect: 401 });
    token = r.data.token;
    await call("POST", `${M}/auth/login`, { expect: 200, body: { email, password: "e2e-password-9" } });
    await call("POST", `${M}/auth/reset-password`, { expect: 400, body: { email, code: f.data.devCode, newPassword: "e2e-password-1" } });
    const back = await call("PATCH", `${M}/me`, { token, expect: 200, body: { currentPassword: "e2e-password-9", newPassword: "e2e-password-1" } });
    token = back.data.token;
  });
  await check("Changing the password signs out old sessions", async () => {
    const r = await call("PATCH", `${M}/me`, { token, expect: 200, body: { currentPassword: "e2e-password-1", newPassword: "e2e-password-2" } });
    await call("GET", `${M}/me`, { token, expect: 401 });
    token = r.data.token;
    await call("GET", `${M}/me`, { token, expect: 200 });
  });
  await check("Delete account: needs the password, keeps rides as licensing records", async () => {
    await call("DELETE", `${M}/me`, { token, expect: 400, body: { password: "wrong-wrong-1" } });
    await call("DELETE", `${M}/me`, { token, expect: 200, body: { password: "e2e-password-2" } });
    await call("GET", `${M}/me`, { token, expect: 401 });
    await call("POST", `${M}/auth/login`, { expect: 401, body: { email, password: "e2e-password-2" } });
    await call("GET", `/api/bookings/${ride.id}`, { token: otoken, expect: 200 });
  });
  await check("A suspended operator's app stops taking bookings", async () => {
    await call("PATCH", `/api/admin/companies/${op.data.company.id}`, { admin: true, expect: 200, body: { suspended: true, note: "E2E" } });
    await call("GET", M, { expect: 404 });
    await call("GET", `${M}/me`, { token: other, expect: 404 });
  });
}

async function cleanup() {
  console.log("\nCleaning up dummy data");
  for (const id of created) {
    const r = await call("DELETE", `/api/admin/companies/${id}`, { admin: true, body: { confirm: id } });
    console.log(`  ${r.status === 200 ? "deleted" : `FAILED (${r.status})`} ${id} ${JSON.stringify(r.data?.removed || r.data)}`);
    if (r.status !== 200) failures.push({ name: `cleanup ${id}`, error: JSON.stringify(r.data) });
  }
}

try {
  await main();
} catch (err) {
  failures.push({ name: "run", error: err.message });
  console.error(err);
} finally {
  await cleanup().catch((e) => failures.push({ name: "cleanup", error: e.message }));
  console.log(`\n${passed} passed, ${failures.length} failed`);
  process.exitCode = failures.length ? 1 : 0;
}
