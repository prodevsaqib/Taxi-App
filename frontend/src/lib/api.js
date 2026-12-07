export const API_BASE = import.meta.env.VITE_API_URL || "/api";
const BASE = API_BASE;

function qs(params = {}) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") search.set(key, value);
  }
  const str = search.toString();
  return str ? `?${str}` : "";
}

/**
 * Session tokens. Operators (dispatch staff) and drivers keep separate tokens
 * so one browser can be signed in as both. Driver-portal paths use the driver
 * token; everything else uses the operator token.
 */
export const TOKEN_KEYS = { operator: "fleetline.token", driver: "fleetline.driverToken" };

export function setToken(kind, token) {
  if (token) localStorage.setItem(TOKEN_KEYS[kind], token);
  else localStorage.removeItem(TOKEN_KEYS[kind]);
}

export function getToken(kind) {
  return localStorage.getItem(TOKEN_KEYS[kind]) || "";
}

/** Fired when the API rejects a token, so the matching session can sign out. */
export const UNAUTHORIZED_EVENT = "fleetline:unauthorized";

async function request(path, { method = "GET", body, params, headers: extra } = {}) {
  const kind = path.startsWith("/driver/") ? "driver" : "operator";
  const token = getToken(kind);
  const headers = { ...extra };
  if (body) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(`${BASE}${path}${qs(params)}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("Cannot reach the FleetLine API. Check your connection and try again.");
  }

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { error: text };
  }
  if (res.status === 401 && token) {
    setToken(kind, null);
    window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT, { detail: kind }));
  }
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data;
}

export { request };

export const api = {
  health: () => request("/health"),
  config: () => request("/config"),

  currencies: () => request("/currencies"),
  saveCurrency: (code, body, adminKey) =>
    request(`/currencies/${code}`, { method: "PUT", body, headers: adminKey ? { "X-Admin-Key": adminKey } : undefined }),

  plans: (country = "GB") => request("/plans", { params: { country } }),
  geo: (params) => request("/geo", { params }),

  // Operator auth and staff
  signup: (body) => request("/auth/signup", { method: "POST", body }),
  login: (body) => request("/auth/login", { method: "POST", body }),
  me: () => request("/auth/me"),
  verifyEmail: (code) => request("/auth/verify-email", { method: "POST", body: { code } }),
  resendVerification: () => request("/auth/resend-verification", { method: "POST" }),
  forgotPassword: (email) => request("/auth/forgot-password", { method: "POST", body: { email } }),
  resetPassword: (body) => request("/auth/reset-password", { method: "POST", body }),
  updateCompany: (body) => request("/auth/company", { method: "PATCH", body }),
  changePassword: (body) => request("/auth/password", { method: "POST", body }),
  users: () => request("/users"),
  createUser: (body) => request("/users", { method: "POST", body }),
  updateUser: (id, body) => request(`/users/${id}`, { method: "PATCH", body }),

  // Settings, billing, privacy
  settings: () => request("/settings"),
  saveSettings: (body) => request("/settings", { method: "PUT", body }),
  testTariff: (body) => request("/settings/tariff/test", { method: "POST", body }),
  billing: () => request("/billing"),
  checkout: (plan, method) => request("/billing/checkout", { method: "POST", body: { plan, method } }),
  demoPay: (paymentId, outcome) => request(`/billing/demo/${paymentId}`, { method: "POST", body: { outcome } }),
  billingPortal: () => request("/billing/portal", { method: "POST" }),
  cancelSubscription: () => request("/billing/cancel", { method: "POST" }),
  auditLog: (params) => request("/privacy/audit", { params }),
  subjectAccess: (params) => request("/privacy/subject", { params }),
  erase: (body) => request("/privacy/erase", { method: "POST", body }),
  fullExport: () => request("/privacy/export"),
  privacySettings: (body) => request("/privacy/settings", { method: "PUT", body }),

  // Drivers and compliance
  drivers: (params) => request("/drivers", { params }),
  driver: (id) => request(`/drivers/${id}`),
  compliance: () => request("/drivers/compliance"),
  createDriver: (body) => request("/drivers", { method: "POST", body }),
  updateDriver: (id, body) => request(`/drivers/${id}`, { method: "PATCH", body }),
  setDriverPin: (id, pin) => request(`/drivers/${id}/pin`, { method: "PUT", body: { pin } }),

  // Bookings and dispatch
  bookings: (params) => request("/bookings", { params }),
  booking: (id) => request(`/bookings/${id}`),
  estimate: (params) => request("/bookings/estimate", { params }),
  createBooking: (body) => request("/bookings", { method: "POST", body }),
  editBooking: (id, body) => request(`/bookings/${id}`, { method: "PATCH", body }),
  assignBooking: (id, driverId, force) =>
    request(`/bookings/${id}/assign`, { method: "PATCH", body: { driverId, force } }),
  setBookingStatus: (id, status, reason) =>
    request(`/bookings/${id}/status`, { method: "PATCH", body: { status, reason } }),
  exportBookingsUrl: (params) => `${BASE}/bookings/export.csv${qs(params)}`,

  // Accounts and invoices
  accounts: () => request("/accounts"),
  createAccount: (body) => request("/accounts", { method: "POST", body }),
  updateAccount: (id, body) => request(`/accounts/${id}`, { method: "PATCH", body }),
  invoices: () => request("/accounts/invoices/list"),
  createInvoice: (accountId, body) => request(`/accounts/${accountId}/invoices`, { method: "POST", body }),
  setInvoiceStatus: (id, status) => request(`/accounts/invoices/${id}`, { method: "PATCH", body: { status } }),

  // Look-ups
  postcode: (pc) => request(`/lookup/postcode/${encodeURIComponent(pc)}`),
  flight: (number, date) => request(`/lookup/flight/${encodeURIComponent(number)}`, { params: { date } }),

  overview: (params) => request("/stats/overview", { params }),
  reports: (params) => request("/stats/reports", { params }),

  // Driver app
  driverLogin: (phone, pin) => request("/driver/login", { method: "POST", body: { phone, pin } }),
  driverMe: () => request("/driver/me"),
  driverTrips: (params) => request("/driver/trips", { params }),
  driverAvailability: (online) => request("/driver/availability", { method: "PATCH", body: { online } }),
  driverLocation: (pos) => request("/driver/location", { method: "POST", body: pos }),
  driverTripStatus: (id, status, reason) => request(`/driver/trips/${id}`, { method: "PATCH", body: { status, reason } }),

  // Passenger-facing
  operator: (slug) => request(`/public/operators/${slug}`),
  publicQuote: (slug, body) => request(`/public/operators/${slug}/quote`, { method: "POST", body }),
  publicBook: (slug, body) => request(`/public/operators/${slug}/bookings`, { method: "POST", body }),
  track: (token) => request(`/public/track/${token}`),

  // FleetLine super-admin (needs the platform admin key)
  admin: {
    overview: (key) => request("/admin/overview", { headers: { "X-Admin-Key": key } }),
    companies: (key, q) => request("/admin/companies", { params: { q }, headers: { "X-Admin-Key": key } }),
    company: (key, id) => request(`/admin/companies/${id}`, { headers: { "X-Admin-Key": key } }),
    updateCompany: (key, id, body) => request(`/admin/companies/${id}`, { method: "PATCH", body, headers: { "X-Admin-Key": key } }),
    deleteCompany: (key, id) => request(`/admin/companies/${id}`, { method: "DELETE", body: { confirm: id }, headers: { "X-Admin-Key": key } }),
    gateways: (key) => request("/admin/gateways", { headers: { "X-Admin-Key": key } }),
    verifyEmail: (key, id) => request(`/admin/companies/${id}/verify-email`, { method: "POST", headers: { "X-Admin-Key": key } }),
    updateGateway: (key, id, body) => request(`/admin/gateways/${id}`, { method: "PATCH", body, headers: { "X-Admin-Key": key } }),
  },
};

/** Downloads an authenticated file (CSV/JSON export) through the API. */
export async function download(path, filename) {
  const res = await fetch(`${BASE}${path}`, { headers: { Authorization: `Bearer ${getToken("operator")}` } });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `Download failed (${res.status})`);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
