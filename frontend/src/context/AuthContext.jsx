import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { api } from "../lib/api";

const AuthContext = createContext(null);
const STORAGE_KEY = "fleetline.company";

function read() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [company, setCompany] = useState(read);

  const persist = useCallback((next) => {
    setCompany(next);
    if (next) localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    else localStorage.removeItem(STORAGE_KEY);
  }, []);

  const login = useCallback(
    async (email, password) => {
      const { company: c } = await api.login({ email, password });
      persist(c);
      return c;
    },
    [persist],
  );

  const signup = useCallback(
    async (payload) => {
      const { company: c } = await api.signup(payload);
      persist(c);
      return c;
    },
    [persist],
  );

  const logout = useCallback(() => persist(null), [persist]);

  /** Persists a profile change (e.g. preferred display currency) to Cosmos. */
  const updateCompany = useCallback(
    async (patch) => {
      if (!company) return null;
      const { company: c } = await api.updateCompany(company.id, patch);
      persist(c);
      return c;
    },
    [company, persist],
  );

  const value = useMemo(
    () => ({ company, companyId: company?.id ?? null, login, signup, logout, updateCompany }),
    [company, login, signup, logout, updateCompany],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
