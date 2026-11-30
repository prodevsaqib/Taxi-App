import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, getToken, setToken, UNAUTHORIZED_EVENT } from "../lib/api";

const DriverAuthContext = createContext(null);
const STORAGE_KEY = "fleetline.driver";

function read() {
  if (!getToken("driver")) return null;
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || null;
  } catch {
    return null;
  }
}

/**
 * Driver session, kept separate from the dispatcher session so a phone can be
 * signed in as a driver while a back-office browser is signed in as the
 * company — they never collide in localStorage.
 */
export function DriverAuthProvider({ children }) {
  const [session, setSession] = useState(read);

  const persist = useCallback((next) => {
    setSession(next);
    if (!next) setToken("driver", null);
    if (next) localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    else localStorage.removeItem(STORAGE_KEY);
  }, []);

  const login = useCallback(
    async (phone, pin) => {
      const { driver, company, token } = await api.driverLogin(phone, pin);
      setToken("driver", token);
      const next = { driver, company };
      persist(next);
      return next;
    },
    [persist],
  );

  const logout = useCallback(() => persist(null), [persist]);

  useEffect(() => {
    const onUnauthorized = (e) => e.detail === "driver" && persist(null);
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, [persist]);

  /** Keeps the cached driver record in step after a status change. */
  const updateDriver = useCallback(
    (driver) => {
      if (!driver) return;
      persist({ ...read(), driver });
    },
    [persist],
  );

  const value = useMemo(
    () => ({
      driver: session?.driver ?? null,
      company: session?.company ?? null,
      driverId: session?.driver?.id ?? null,
      companyId: session?.driver?.companyId ?? null,
      login,
      logout,
      updateDriver,
    }),
    [session, login, logout, updateDriver],
  );

  return <DriverAuthContext.Provider value={value}>{children}</DriverAuthContext.Provider>;
}

export function useDriverAuth() {
  const ctx = useContext(DriverAuthContext);
  if (!ctx) throw new Error("useDriverAuth must be used inside <DriverAuthProvider>");
  return ctx;
}
