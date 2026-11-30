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

async function request(path, { method = "GET", body, params } = {}) {
  let res;
  try {
    res = await fetch(`${BASE}${path}${qs(params)}`, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("Cannot reach the FleetLine API. Is the backend running on port 4000?");
  }

  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data;
}

export const api = {
  health: () => request("/health"),

  currencies: () => request("/currencies"),
  saveCurrency: (code, body) => request(`/currencies/${code}`, { method: "PUT", body }),

  plans: (currency) => request("/plans", { params: { currency } }),

  signup: (body) => request("/auth/signup", { method: "POST", body }),
  login: (body) => request("/auth/login", { method: "POST", body }),
  updateCompany: (id, body) => request(`/auth/company/${id}`, { method: "PATCH", body }),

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
