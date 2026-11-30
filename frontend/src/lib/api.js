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

  currencies: () => request("/currencies"),
  saveCurrency: (code, body) => request(`/currencies/${code}`, { method: "PUT", body }),

  plans: (currency) => request("/plans", { params: { currency } }),

  signup: (body) => request("/auth/signup", { method: "POST", body }),
  login: (body) => request("/auth/login", { method: "POST", body }),
  updateCompany: (body) => request("/auth/company", { method: "PATCH", body }),
  me: () => request("/auth/me"),
  changePassword: (body) => request("/auth/password", { method: "POST", body }),

  users: () => request("/users"),
  createUser: (body) => request("/users", { method: "POST", body }),
  updateUser: (id, body) => request(`/users/${id}`, { method: "PATCH", body }),

  drivers: (params) => request("/drivers", { params }),
  createDriver: (body) => request("/drivers", { method: "POST", body }),
  updateDriver: (id, companyId, body) =>
    request(`/drivers/${id}`, { method: "PATCH", params: { companyId }, body }),
  setDriverPin: (id, companyId, pin) =>
    request(`/drivers/${id}/pin`, { method: "PUT", params: { companyId }, body: { pin } }),

  // Driver portal
  driverLogin: (phone, pin) => request("/driver/login", { method: "POST", body: { phone, pin } }),
  driverMe: (params) => request("/driver/me", { params }),
  driverTrips: (params) => request("/driver/trips", { params }),
  driverAvailability: (driverId, companyId, online) =>
    request("/driver/availability", { method: "PATCH", body: { driverId, companyId, online } }),
  driverTripStatus: (id, driverId, companyId, status, currency) =>
    request(`/driver/trips/${id}`, {
      method: "PATCH",
      params: { currency },
      body: { driverId, companyId, status },
    }),

  bookings: (params) => request("/bookings", { params }),
  estimate: (params) => request("/bookings/estimate", { params }),
  createBooking: (body, currency) => request("/bookings", { method: "POST", body, params: { currency } }),
  assignBooking: (id, companyId, driverId, currency) =>
    request(`/bookings/${id}/assign`, {
      method: "PATCH",
      params: { companyId, currency },
      body: { driverId },
    }),
  setBookingStatus: (id, companyId, status, currency) =>
    request(`/bookings/${id}/status`, {
      method: "PATCH",
      params: { companyId, currency },
      body: { status },
    }),

  overview: (params) => request("/stats/overview", { params }),
  reports: (params) => request("/stats/reports", { params }),
};
