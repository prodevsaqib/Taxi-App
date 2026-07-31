import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api } from "../lib/api";

const CurrencyContext = createContext(null);
const STORAGE_KEY = "fleetline.currency";

/**
 * Holds the currency catalogue loaded from Cosmos plus the currency the
 * operator is currently viewing in. Every API call that returns money takes
 * this code, so the server does the conversion and the UI just renders it.
 */
export function CurrencyProvider({ children }) {
  const [currencies, setCurrencies] = useState([]);
  const [baseCurrency, setBaseCurrency] = useState("PKR");
  const [currency, setCurrencyState] = useState(() => localStorage.getItem(STORAGE_KEY) || "PKR");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    api
      .currencies()
      .then((res) => {
        if (cancelled) return;
        setCurrencies(res.currencies);
        setBaseCurrency(res.baseCurrency);
        // Fall back to base if a stored preference is no longer available.
        setCurrencyState((cur) =>
          res.currencies.some((c) => c.code === cur) ? cur : res.baseCurrency,
        );
        setError(null);
      })
      .catch((err) => !cancelled && setError(err.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const setCurrency = useCallback((code) => {
    setCurrencyState(code);
    localStorage.setItem(STORAGE_KEY, code);
  }, []);

  const active = useMemo(
    () => currencies.find((c) => c.code === currency) || null,
    [currencies, currency],
  );

  /** Client-side formatter for amounts the API already converted. */
  const format = useCallback(
    (amount, code = currency) => {
      const cur = currencies.find((c) => c.code === code);
      if (!cur) return String(amount ?? "—");
      return `${cur.symbol}${Number(amount || 0).toLocaleString("en-US", {
        minimumFractionDigits: cur.decimals,
        maximumFractionDigits: cur.decimals,
      })}`;
    },
    [currencies, currency],
  );

  const value = useMemo(
    () => ({ currencies, currency, setCurrency, baseCurrency, active, format, loading, error }),
    [currencies, currency, setCurrency, baseCurrency, active, format, loading, error],
  );

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function useCurrency() {
  const ctx = useContext(CurrencyContext);
  if (!ctx) throw new Error("useCurrency must be used inside <CurrencyProvider>");
  return ctx;
}
