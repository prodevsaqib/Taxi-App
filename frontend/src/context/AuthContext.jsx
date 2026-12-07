import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, getToken, setToken, UNAUTHORIZED_EVENT } from "../lib/api";

const AuthContext = createContext(null);
const STORAGE_KEY = "fleetline.company";
const USER_KEY = "fleetline.user";

function read(key) {
  // A cached profile without a token is a pre-token session: treat as signed out.
  if (!getToken("operator")) return null;
  try {
    return JSON.parse(localStorage.getItem(key)) || null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [company, setCompany] = useState(() => read(STORAGE_KEY));
  const [user, setUser] = useState(() => read(USER_KEY));

  const persist = useCallback((next) => {
    if (next?.token !== undefined) setToken("operator", next.token);
    if (next?.company !== undefined) {
      setCompany(next.company);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next.company));
    }
    if (next?.user !== undefined) {
      setUser(next.user);
      localStorage.setItem(USER_KEY, JSON.stringify(next.user));
    }
    if (next === null) {
      setToken("operator", null);
      setCompany(null);
      setUser(null);
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(USER_KEY);
    }
  }, []);

  // The API rejected our token (expired, user disabled): sign out.
  useEffect(() => {
    const onUnauthorized = (e) => e.detail === "operator" && persist(null);
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, [persist]);

  // Refresh the cached profile once per load so plan/role changes show up.
  useEffect(() => {
    if (!getToken("operator")) return;
    api.me().then(persist).catch(() => {});
  }, [persist]);

  const login = useCallback(
    async (email, password) => {
      const res = await api.login({ email, password });
      persist(res);
      return res.company;
    },
    [persist],
  );

  const signup = useCallback(
    async (payload) => {
      const res = await api.signup(payload);
      persist(res);
      return res.company;
    },
    [persist],
  );

  const logout = useCallback(() => persist(null), [persist]);

  /** Confirms the emailed code; the API answers with a full-access session. */
  const verifyEmail = useCallback(
    async (code) => {
      const res = await api.verifyEmail(code);
      persist(res);
      return res.user;
    },
    [persist],
  );

  /** Signs in with the session a password reset returns. */
  const resetPassword = useCallback(
    async (body) => {
      const res = await api.resetPassword(body);
      persist(res);
      return res.company;
    },
    [persist],
  );

  /** Persists a profile change (e.g. preferred display currency) to Cosmos. */
  const updateCompany = useCallback(
    async (patch) => {
      if (!company) return null;
      const res = await api.updateCompany(patch);
      persist(res);
      return res.company;
    },
    [company, persist],
  );

  /** Lets other pages (billing, settings) push a fresh company record. */
  const setCompanyRecord = useCallback((c) => persist({ company: c }), [persist]);

  const value = useMemo(
    () => ({
      company,
      user,
      role: user?.role ?? null,
      companyId: company?.id ?? null,
      login,
      signup,
      logout,
      verifyEmail,
      resetPassword,
      updateCompany,
      setCompanyRecord,
    }),
    [company, user, login, signup, logout, verifyEmail, resetPassword, updateCompany, setCompanyRecord],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
