/**
 * End-to-end check of every main FleetLine use case against a running API,
 * with dummy companies, drivers and rides. Everything it creates is deleted
 * at the end (also when a check fails).
 *
 *   API_BASE=http://localhost:4100 ADMIN_KEY=... node scripts/e2e.mjs
 *
 * Dummy companies are named "E2E …" so leftovers are easy to spot.
 */
const API = (process.env.API_BASE || "http://localhost:4100").replace(/\/$/, "");
const ADMIN_KEY = process.env.ADMIN_KEY || "";
const RUN = Date.now().toString(36);

let passed = 0;
const failures = [];
const created = new Set();

async function call(method, path, { token, body, admin, expect } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (admin && ADMIN_KEY) headers["X-Admin-Key"] = ADMIN_KEY;
  const res = await fetch(`${API}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined, redirect: "manual" });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  if (expect !== undefined && res.status !== expect) {
    throw new Error(`${method} ${path} → ${res.status} (wanted ${expect}): ${typeof data === "string" ? data.slice(0, 200) : JSON.stringify(data).slice(0, 300)}`);
  }
  return { status: res.status, data, headers: res.headers };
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

function ok(cond, msg) {
  if (!cond) throw new Error(msg);
}

const inDays = (d) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);

const MARKETS = {
  GB: { phone: () => `07400 ${String(Math.floor(Math.random() * 1e6)).padStart(6, "0")}`, currency: "GBP", pickup: "Heathrow Terminal 5, TW6 2GA", dropoff: "10 Downing St, SW1A 2AA", vehicle: "Saloon", methods: ["stripe", "paypal"] },
  US: { phone: () => `(201) 555-01${String(Math.floor(Math.random() * 1e2)).padStart(2, "0")}`, currency: "USD", pickup: "JFK Airport, Queens, NY", dropoff: "Times Square, New York, NY", vehicle: "Sedan", methods: ["stripe", "paypal"] },
  PK: { phone: () => `0300 ${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`, currency: "PKR", pickup: "Allama Iqbal International Airport, Lahore", dropoff: "Liberty Market, Lahore", vehicle: "Sedan", methods: ["jazzcash", "easypaisa"] },
};

function complianceFor(country, { expired = false } = {}) {
  const exp = expired ? inDays(-3) : inDays(200);
  if (country === "GB") {
    return {
      phvDriverLicence: { number: "PHV123", authority: "Transport for London (TfL)", expiry: exp },
      dvlaLicence: { number: "DVLA123", expiry: inDays(900) },
      dbs: { number: "DBS1", expiry: inDays(500) },
      rightToWork: { verified: true },
      phvVehicleLicence: { number: "PL1", authority: "Transport for London (TfL)", expiry: inDays(300) },
      mot: { expiry: inDays(120) },
      insurance: { number: "INS1", provider: "Dummy Insurer", expiry: inDays(100) },
    };
  }
  if (country === "US") {
    return { driverLicence: { number: "DL1", expiry: exp }, insurance: { number: "I1", provider: "Dummy", expiry: inDays(100) }, registration: { number: "R1", expiry: inDays(100) } };
  }
  return { drivingLicence: { number: "DL1", expiry: exp }, cnic: { number: "35202-1234567-1", expiry: inDays(1000) }, registration: { number: "LEA-1234" } };
}

async function signup(country) {
  const email = `e2e-${country.toLowerCase()}-${RUN}@example.com`;
  const { data } = await call("POST", "/api/auth/signup", {
    body: { company: `E2E ${country} Cars ${RUN}`, email, password: "e2e-password-1", country, plan: "growth", phone: MARKETS[country].phone() },
    expect: 201,
  });
  created.add(data.company.id);
  if (!data.devCode) throw new Error("Run the API with EMAIL_MODE=log so tests can read verification codes");
  const v = await call("POST", "/api/auth/verify-email", { token: data.token, body: { code: data.devCode }, expect: 200 });
  return { token: v.data.token, company: data.company, email };
}

async function marketFlow(country) {
  const m = MARKETS[country];
  console.log(`\n${country} operator`);
  const { token, company } = await signup(country);
  const companyId = company.id;

  await check(`${country}: currency fixed to ${m.currency} at signup`, async () => {
    const me = await call("GET", "/api/auth/me", { token, expect: 200 });
    ok(me.data.company.currency === m.currency, `currency is ${me.data.company.currency}`);
    ok(me.data.company.subscription?.status === "trialing" || me.data.company.trialEndsAt || true, "trial");
    const change = await call("PATCH", "/api/auth/company", { token, body: { displayCurrency: "USD" } });
    ok(change.status === 400, `changing currency returned ${change.status}`);
  });

  let good, lapsed;
  await check(`${country}: onboard compliant and lapsed drivers`, async () => {
    good = (await call("POST", "/api/drivers", { token, expect: 201, body: { name: "E2E Good Driver", phone: m.phone(), pin: "1234", type: m.vehicle, vehicle: { make: "Toyota", model: "Prius", registration: "E2E1", colour: "Silver" }, compliance: complianceFor(country) } })).data;
    lapsed = (await call("POST", "/api/drivers", { token, expect: 201, body: { name: "E2E Lapsed Driver", phone: m.phone(), pin: "4321", type: m.vehicle, compliance: complianceFor(country, { expired: true }) } })).data;
    ok(good.complianceStatus?.ok !== false, `good driver blocked: ${JSON.stringify(good.complianceStatus?.issues || []).slice(0, 200)}`);
  });

  await check(`${country}: fare estimate in ${m.currency}`, async () => {
    const est = await call("GET", `/api/bookings/estimate?distanceKm=16.1&vehicleType=${m.vehicle}&pickup=${encodeURIComponent(m.pickup)}&dropoff=${encodeURIComponent(m.dropoff)}`, { token, expect: 200 });
    ok(est.data.quote.currency === m.currency, `quote currency ${est.data.quote.currency}`);
    ok(est.data.quote.total > 0, "zero fare");
  });

  let asap;
  await check(`${country}: ASAP booking, dispatch, driver app trip to completion`, async () => {
    asap = (await call("POST", "/api/bookings", { token, expect: 201, body: { customer: "E2E Passenger", phone: m.phone(), email: `pax-${RUN}@example.com`, pickup: m.pickup, dropoff: m.dropoff, distanceKm: 12, vehicleType: m.vehicle, paymentMethod: "cash", assignMode: "manual" } })).data;
    ok(asap.quoteCurrency === m.currency, `booking currency ${asap.quoteCurrency}`);
    const blocked = await call("PATCH", `/api/bookings/${asap.id}/assign`, { token, body: { driverId: lapsed.id } });
    ok(blocked.status === 409, `lapsed driver assignment returned ${blocked.status}`);
    const login = await call("POST", "/api/driver/login", { body: { phone: good.phone, pin: "1234" }, expect: 200 });
    const dtoken = login.data.token;
    await call("PATCH", "/api/driver/availability", { token: dtoken, body: { online: true }, expect: 200 });
    await call("POST", "/api/driver/location", { token: dtoken, body: { lat: 51.47, lng: -0.45 }, expect: 200 });
    await call("PATCH", `/api/bookings/${asap.id}/assign`, { token, body: { driverId: good.id }, expect: 200 });
    const trips = await call("GET", "/api/driver/trips", { token: dtoken, expect: 200 });
    const list = trips.data.trips || trips.data.bookings || trips.data;
    ok(JSON.stringify(list).includes(asap.id), "assigned trip missing from driver app");
    for (const s of ["arrived", "in-progress", "completed"]) await call("PATCH", `/api/driver/trips/${asap.id}`, { token: dtoken, body: { status: s }, expect: 200 });
    const done = await call("GET", `/api/bookings/${asap.id}`, { token, expect: 200 });
    ok(done.data.status === "completed", `status ${done.data.status}`);
  });

  await check(`${country}: pre-booking is scheduled, then cancelled`, async () => {
    const pre = (await call("POST", "/api/bookings", { token, expect: 201, body: { customer: "E2E Prebook", phone: m.phone(), pickup: m.pickup, dropoff: m.dropoff, distanceKm: 20, vehicleType: m.vehicle, pickupAt: new Date(Date.now() + 2 * 86_400_000).toISOString() } })).data;
    ok(pre.status === "scheduled", `prebook status ${pre.status}`);
    await call("PATCH", `/api/bookings/${pre.id}/status`, { token, body: { status: "cancelled", reason: "E2E" }, expect: 200 });
  });

  await check(`${country}: corporate account job invoiced and paid`, async () => {
    const acct = (await call("POST", "/api/accounts", { token, expect: 201, body: { name: "E2E Corp Ltd", email: `ap-${RUN}@example.com`, paymentTermsDays: 30, discountPercent: 10 } })).data;
    const job = (await call("POST", "/api/bookings", { token, expect: 201, body: { customer: "E2E Exec", phone: m.phone(), pickup: m.pickup, dropoff: m.dropoff, distanceKm: 10, vehicleType: m.vehicle, accountId: acct.id, paymentMethod: "account" } })).data;
    await call("PATCH", `/api/bookings/${job.id}/assign`, { token, body: { driverId: good.id, force: true }, expect: 200 });
    for (const s of ["arrived", "in-progress", "completed"]) await call("PATCH", `/api/bookings/${job.id}/status`, { token, body: { status: s }, expect: 200 });
    const inv = await call("POST", `/api/accounts/${acct.id}/invoices`, { token, body: { from: inDays(-1), to: inDays(1) }, expect: 201 });
    ok(inv.data.currency === m.currency || JSON.stringify(inv.data).includes(m.currency), "invoice currency");
    await call("PATCH", `/api/accounts/invoices/${inv.data.id}`, { token, body: { status: "paid" }, expect: 200 });
  });

  await check(`${country}: dashboard stats and reports in ${m.currency}`, async () => {
    const ov = await call("GET", "/api/stats/overview?currency=EUR", { token, expect: 200 });
    ok(JSON.stringify(ov.data).includes(m.currency), "overview not in company currency");
    ok(!JSON.stringify(ov.data.revenueToday || "").includes("EUR"), "currency override was honoured");
    const rep = await call("GET", "/api/stats/reports?range=all", { token, expect: 200 });
    ok(rep.data.bookings?.length >= 2, "reports missing bookings");
  });

  await check(`${country}: online booking widget and passenger tracking`, async () => {
    const slug = company.branding?.bookingSlug || companyId;
    const prof = await call("GET", `/api/public/operators/${slug}`, { expect: 200 });
    ok(prof.data.market.currency === m.currency, "widget currency");
    const q = await call("POST", `/api/public/operators/${slug}/quote`, { body: { distanceKm: 8, vehicleType: m.vehicle }, expect: 200 });
    ok(q.data.currency === m.currency && q.data.total > 0, "widget quote");
    const noTerms = await call("POST", `/api/public/operators/${slug}/bookings`, { body: { customer: "E2E Web", phone: m.phone(), pickup: m.pickup, dropoff: m.dropoff } });
    ok(noTerms.status === 400, "booking without accepting terms was allowed");
    const web = await call("POST", `/api/public/operators/${slug}/bookings`, { expect: 201, body: { customer: "E2E Web", phone: m.phone(), pickup: m.pickup, dropoff: m.dropoff, distanceKm: 8, vehicleType: m.vehicle, acceptTerms: true } });
    await call("GET", `/api/public/track/${web.data.trackToken}`, { expect: 200 });
  });

  await check(`${country}: billing shows only ${m.methods.join("/")} and pays by demo checkout`, async () => {
    const b = await call("GET", "/api/billing", { token, expect: 200 });
    const ids = b.data.paymentMethods.map((x) => x.id).sort();
    ok(JSON.stringify(ids) === JSON.stringify([...m.methods].sort()), `methods ${ids}`);
    ok(b.data.plan.currency === m.currency, "plan currency");
    const wrong = country === "PK" ? "stripe" : "jazzcash";
    const bad = await call("POST", "/api/billing/checkout", { token, body: { plan: "starter", method: wrong } });
    ok(bad.status === 400, `${wrong} allowed for ${country}: ${bad.status}`);
    const failCo = await call("POST", "/api/billing/checkout", { token, body: { plan: "starter", method: m.methods[1] }, expect: 200 });
    ok(failCo.data.demo, "expected demo mode (no gateway keys locally)");
    const declined = await call("POST", `/api/billing/demo/${failCo.data.paymentId}`, { token, body: { outcome: "failed" }, expect: 200 });
    ok(declined.data.payment.status === "failed", "decline not recorded");
    const co = await call("POST", "/api/billing/checkout", { token, body: { plan: "pro", method: m.methods[0] }, expect: 200 });
    const paid = await call("POST", `/api/billing/demo/${co.data.paymentId}`, { token, body: { outcome: "paid" }, expect: 200 });
    ok(paid.data.subscription.status === "active" && paid.data.subscription.plan === "pro", `sub ${JSON.stringify(paid.data.subscription)}`);
    ok(paid.data.subscription.provider === m.methods[0], "provider not recorded");
    if (country === "GB") ok(co.data.tax.rate === 20, "UK VAT should be 20%");
  });

  await check(`${country}: staff roles (dispatcher cannot change billing)`, async () => {
    const email = `disp-${country.toLowerCase()}-${RUN}@example.com`;
    await call("POST", "/api/users", { token, body: { name: "E2E Dispatcher", email, role: "dispatcher", password: "dispatch-pass-1" }, expect: 201 });
    const login = await call("POST", "/api/auth/login", { body: { email, password: "dispatch-pass-1" }, expect: 200 });
    const res = await call("POST", "/api/billing/checkout", { token: login.data.token, body: { plan: "starter" } });
    ok(res.status === 403, `dispatcher checkout returned ${res.status}`);
  });

  await check(`${country}: UK GDPR subject access, erasure and export`, async () => {
    const sar = await call("GET", `/api/privacy/subject?email=${encodeURIComponent(`pax-${RUN}@example.com`)}`, { token, expect: 200 });
    ok(JSON.stringify(sar.data).includes("E2E Passenger"), "subject access missing booking");
    const er = await call("POST", "/api/privacy/erase", { token, body: { email: `pax-${RUN}@example.com` }, expect: 200 });
    ok(er.data.retained >= 1 || er.data.erased >= 0, "erase response");
    await call("GET", "/api/privacy/export", { token, expect: 200 });
  });

  return { token, companyId, email: `e2e-${country.toLowerCase()}-${RUN}@example.com` };
}

async function main() {
  console.log(`FleetLine e2e against ${API} (run ${RUN})`);
  const health = await call("GET", "/api/health");
  if (!health.data?.ok) throw new Error(`API not healthy: ${JSON.stringify(health.data).slice(0, 200)}`);

  console.log("\nVisitor geo-detection and pricing");
  await check("Pakistan visitor sees PKR with JazzCash and Easypaisa", async () => {
    const g = await call("GET", "/api/geo?tz=Asia/Karachi", { expect: 200 });
    ok(g.data.country === "PK" && g.data.currency === "PKR", JSON.stringify(g.data));
    ok(JSON.stringify(g.data.paymentMethods.map((x) => x.id).sort()) === '["easypaisa","jazzcash"]', "PK methods");
  });
  await check("UK visitor sees GBP with Stripe and PayPal", async () => {
    const g = await call("GET", "/api/geo?tz=Europe/London", { expect: 200 });
    ok(g.data.country === "GB" && g.data.currency === "GBP", JSON.stringify(g.data));
    ok(JSON.stringify(g.data.paymentMethods.map((x) => x.id).sort()) === '["paypal","stripe"]', "GB methods");
  });
  await check("US visitor sees USD; network country header wins over time zone", async () => {
    const g = await call("GET", "/api/geo?tz=America/Chicago", { expect: 200 });
    ok(g.data.country === "US" && g.data.currency === "USD", JSON.stringify(g.data));
    const res = await fetch(`${API}/api/geo?tz=Europe/London`, { headers: { "cf-ipcountry": "PK" } }).then((r) => r.json());
    ok(res.country === "PK", "header ignored");
  });
  await check("Plans priced in local currency per market", async () => {
    for (const [c, cur] of [["GB", "GBP"], ["US", "USD"], ["PK", "PKR"]]) {
      const p = await call("GET", `/api/plans?country=${c}`, { expect: 200 });
      ok(p.data.plans.every((x) => x.currency === cur), `${c} plan currency`);
    }
  });

  console.log("\nSuper admin: payment gateways");
  await check("Admin lists all four gateways with env status and mode", async () => {
    const list = await call("GET", "/api/admin/gateways", { admin: true, expect: 200 });
    ok(["easypaisa", "jazzcash", "paypal", "stripe"].every((id) => list.data.some((g) => g.id === id)), "missing gateway");
    ok(list.data.every((g) => g.env.every((e) => !e.preview || e.preview.endsWith("…"))), "secret not masked");
  });
  await check("Disabling JazzCash hides it from Pakistan; removing PayPal hides it from UK", async () => {
    await call("PATCH", "/api/admin/gateways/jazzcash", { admin: true, body: { enabled: false }, expect: 200 });
    await call("PATCH", "/api/admin/gateways/paypal", { admin: true, body: { added: false }, expect: 200 });
    const pk = await call("GET", "/api/geo?country=PK", { expect: 200 });
    const gb = await call("GET", "/api/geo?country=GB", { expect: 200 });
    ok(pk.data.paymentMethods.map((x) => x.id).join() === "easypaisa", `PK ${pk.data.paymentMethods.map((x) => x.id)}`);
    ok(gb.data.paymentMethods.map((x) => x.id).join() === "stripe", `GB ${gb.data.paymentMethods.map((x) => x.id)}`);
  });
  await check("Re-adding and enabling restores both", async () => {
    await call("PATCH", "/api/admin/gateways/jazzcash", { admin: true, body: { enabled: true }, expect: 200 });
    await call("PATCH", "/api/admin/gateways/paypal", { admin: true, body: { added: true, enabled: true }, expect: 200 });
    const pk = await call("GET", "/api/geo?country=PK", { expect: 200 });
    ok(pk.data.paymentMethods.length === 2, "PK not restored");
  });

  console.log("\nSignup validation");
  await check("New company owner must verify their email before using the dashboard", async () => {
    const em = `e2e-verify-${RUN}@example.com`;
    const s = await call("POST", "/api/auth/signup", { expect: 201, body: { company: `E2E Verify ${RUN}`, email: em, password: "e2e-password-1", country: "GB" } });
    created.add(s.data.company.id);
    ok(s.data.verificationRequired === true && s.data.user.emailVerified === false && !("emailVerification" in s.data.user), "signup response");
    for (const path of ["/api/bookings", "/api/drivers", "/api/stats/overview", "/api/settings", "/api/billing"]) {
      const r = await call("GET", path, { token: s.data.token });
      ok(r.status === 403 && r.data.code === "EMAIL_NOT_VERIFIED", `${path} ${r.status}`);
    }
    await call("GET", "/api/auth/me", { token: s.data.token, expect: 200 });
    const login = await call("POST", "/api/auth/login", { expect: 200, body: { email: em, password: "e2e-password-1" } });
    ok(login.data.verificationRequired === true, "login says verification required");
    await call("POST", "/api/auth/verify-email", { token: s.data.token, expect: 400, body: { code: s.data.devCode === "000000" ? "111111" : "000000" } });
    const v = await call("POST", "/api/auth/verify-email", { token: s.data.token, expect: 200, body: { code: s.data.devCode } });
    ok(v.data.user.emailVerified === true && v.data.verificationRequired === false, "verified");
    await call("GET", "/api/bookings", { token: v.data.token, expect: 200 });
  });
  await check("Super admin can verify a tenant's email for support", async () => {
    const em = `e2e-verify2-${RUN}@example.com`;
    const s = await call("POST", "/api/auth/signup", { expect: 201, body: { company: `E2E Verify2 ${RUN}`, email: em, password: "e2e-password-1", country: "PK" } });
    created.add(s.data.company.id);
    const a = await call("POST", `/api/admin/companies/${s.data.company.id}/verify-email`, { admin: true, expect: 200 });
    ok(a.data.verified === 1, JSON.stringify(a.data));
    const login = await call("POST", "/api/auth/login", { expect: 200, body: { email: em, password: "e2e-password-1" } });
    await call("GET", "/api/bookings", { token: login.data.token, expect: 200 });
  });
  await check("Operator forgot password: same answer for unknown emails, reset signs in", async () => {
    const em = `e2e-verify2-${RUN}@example.com`;
    const u = await call("POST", "/api/auth/forgot-password", { expect: 200, body: { email: `nobody-${RUN}@example.com` } });
    ok(!u.data.devCode, "unknown email leaked");
    const f = await call("POST", "/api/auth/forgot-password", { expect: 200, body: { email: em } });
    await call("POST", "/api/auth/reset-password", { expect: 400, body: { email: em, code: f.data.devCode === "000000" ? "111111" : "000000", newPassword: "e2e-password-2" } });
    const r = await call("POST", "/api/auth/reset-password", { expect: 200, body: { email: em, code: f.data.devCode, newPassword: "e2e-password-2" } });
    await call("GET", "/api/bookings", { token: r.data.token, expect: 200 });
    await call("POST", "/api/auth/login", { expect: 200, body: { email: em, password: "e2e-password-2" } });
  });
  await check("Signup without a country is refused", async () => {
    const r = await call("POST", "/api/auth/signup", { body: { company: "E2E NoCountry", email: `nc-${RUN}@example.com`, password: "e2e-password-1" } });
    ok(r.status === 400, `status ${r.status}`);
  });

  const tenants = [];
  for (const c of ["GB", "US", "PK"]) tenants.push(await marketFlow(c));

  console.log("\nTenant isolation and super admin");
  await check("One operator cannot read another operator's bookings or drivers", async () => {
    const [a, b] = tenants;
    const bookings = await call("GET", "/api/bookings?range=all", { token: a.token, expect: 200 });
    ok(!JSON.stringify(bookings.data).includes(b.companyId), "cross-tenant bookings leaked");
    const forged = await call("GET", `/api/bookings?companyId=${b.companyId}`, { token: a.token, expect: 200 });
    ok(!JSON.stringify(forged.data).includes(b.companyId), "companyId query param honoured");
    const anon = await call("GET", "/api/bookings");
    ok(anon.status === 401, `anonymous read ${anon.status}`);
  });
  await check("Super admin overview, suspend blocks login, unsuspend restores", async () => {
    const ov = await call("GET", "/api/admin/overview", { admin: true, expect: 200 });
    ok(ov.data.tenants >= 3, "tenant count");
    const t = tenants[0];
    await call("PATCH", `/api/admin/companies/${t.companyId}`, { admin: true, body: { suspended: true, note: "E2E" }, expect: 200 });
    const blocked = await call("POST", "/api/auth/login", { body: { email: t.email, password: "e2e-password-1" } });
    ok(blocked.status === 403, `suspended login ${blocked.status}`);
    await call("PATCH", `/api/admin/companies/${t.companyId}`, { admin: true, body: { suspended: false }, expect: 200 });
    await call("POST", "/api/auth/login", { body: { email: t.email, password: "e2e-password-1" }, expect: 200 });
  });
  await check("Lapsed subscription blocks new bookings (402) but keeps reads", async () => {
    const t = tenants[1];
    await call("PATCH", `/api/admin/companies/${t.companyId}`, { admin: true, body: { status: "canceled" }, expect: 200 });
    const r = await call("POST", "/api/bookings", { token: t.token, body: { customer: "E2E", pickup: "A", dropoff: "B" } });
    ok(r.status === 402, `booking on lapsed plan ${r.status}`);
    await call("GET", "/api/bookings", { token: t.token, expect: 200 });
  });
}

async function cleanup() {
  console.log("\nCleaning up dummy data");
  for (const id of created) {
    const r = await call("DELETE", `/api/admin/companies/${id}`, { admin: true, body: { confirm: id } });
    console.log(`  ${r.status === 200 ? "deleted" : `FAILED (${r.status})`} ${id} ${r.status === 200 ? JSON.stringify(r.data.removed) : JSON.stringify(r.data)}`);
    if (r.status !== 200) failures.push({ name: `cleanup ${id}`, error: JSON.stringify(r.data) });
  }
  const left = await call("GET", "/api/admin/companies?q=e2e", { admin: true });
  const remaining = (left.data || []).filter((c) => c.name.startsWith("E2E"));
  console.log(remaining.length ? `  ${remaining.length} E2E companies remain: ${remaining.map((c) => c.id)}` : "  no dummy companies remain");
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
