import { Coins } from "lucide-react";
import { useCurrency } from "../context/CurrencyContext";

/**
 * Switches the currency every money value in the app is displayed in.
 * The choice is sent to the API, which converts from the stored base currency.
 */
export function CurrencyPicker({ dark = false, onChange }) {
  const { currencies, currency, setCurrency } = useCurrency();

  function handle(code) {
    setCurrency(code);
    onChange?.(code);
  }

  return (
    <div className={"currency-picker" + (dark ? " currency-picker-dark" : "")}>
      <Coins size={15} />
      <select
        value={currency}
        onChange={(e) => handle(e.target.value)}
        aria-label="Display currency"
      >
        {currencies.map((c) => (
          <option key={c.code} value={c.code}>
            {c.code} {c.symbol.trim()}
          </option>
        ))}
      </select>
    </div>
  );
}
