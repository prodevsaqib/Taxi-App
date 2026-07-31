import { useState } from "react";
import { Check, Coins, Plus } from "lucide-react";
import { Badge, ErrorNote, Loading } from "../components/ui";
import { useCurrency } from "../context/CurrencyContext";
import { api } from "../lib/api";
import { useAsync } from "../lib/useAsync";

const EMPTY = { code: "", name: "", symbol: "", decimals: 2, rateToBase: "" };

/**
 * Exchange-rate desk. Rates live in the `currencies` container and drive every
 * conversion the API performs, so editing one here changes the whole system.
 */
export default function Currencies() {
  const { baseCurrency, currency } = useCurrency();
  const { data, loading, error, reload } = useAsync(() => api.currencies(), []);

  const [draft, setDraft] = useState({});
  const [adding, setAdding] = useState(EMPTY);
  const [busy, setBusy] = useState(null);
  const [saveError, setSaveError] = useState(null);

  async function save(cur, rate) {
    setBusy(cur.code);
    setSaveError(null);
    try {
      await api.saveCurrency(cur.code, { ...cur, rateToBase: Number(rate) });
      setDraft((d) => ({ ...d, [cur.code]: undefined }));
      await reload();
      // Reload the page so every cached money value re-converts at the new rate.
      window.location.reload();
    } catch (err) {
      setSaveError(err.message);
    } finally {
      setBusy(null);
    }
  }

  async function addCurrency(e) {
    e.preventDefault();
    setBusy("new");
    setSaveError(null);
    try {
      await api.saveCurrency(adding.code.toUpperCase(), {
        ...adding,
        code: adding.code.toUpperCase(),
        decimals: Number(adding.decimals),
        rateToBase: Number(adding.rateToBase),
        active: true,
      });
      setAdding(EMPTY);
      window.location.reload();
    } catch (err) {
      setSaveError(err.message);
    } finally {
      setBusy(null);
    }
  }

  const currencies = data?.currencies ?? [];

  return (
    <div>
      <ErrorNote error={error || saveError} onRetry={reload} />
      {loading && !data && <Loading label="Loading currencies…" />}

      <div className="panel" style={{ marginBottom: 18 }}>
        <div className="panel-head">
          <h3>Exchange rates</h3>
          <span className="muted small">
            Base currency: <strong>{baseCurrency}</strong> · viewing in <strong>{currency}</strong>
          </span>
        </div>
        <p className="muted small" style={{ marginBottom: 4 }}>
          Every fare, plan price and report total is stored in {baseCurrency} and converted on read.
          <em>Rate to base</em> is how many {baseCurrency} one unit of that currency is worth.
        </p>

        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Name</th>
                <th>Symbol</th>
                <th>Decimals</th>
                <th>Rate to {baseCurrency}</th>
                <th>Example: 1,000 {baseCurrency}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {currencies.map((c) => {
                const value = draft[c.code] ?? String(c.rateToBase);
                const changed = Number(value) !== c.rateToBase;
                return (
                  <tr key={c.code}>
                    <td className="mono">
                      <strong>{c.code}</strong>{" "}
                      {c.code === baseCurrency && <Badge status="completed" />}
                    </td>
                    <td>{c.name}</td>
                    <td>{c.symbol}</td>
                    <td className="mono">{c.decimals}</td>
                    <td>
                      <input
                        className="select mono"
                        style={{ width: 120 }}
                        type="number"
                        step="0.0001"
                        min="0.0001"
                        disabled={c.code === baseCurrency}
                        value={value}
                        onChange={(e) => setDraft({ ...draft, [c.code]: e.target.value })}
                      />
                    </td>
                    <td className="mono muted small">
                      {c.symbol}
                      {(1000 / (Number(value) || 1)).toLocaleString("en-US", {
                        minimumFractionDigits: c.decimals,
                        maximumFractionDigits: c.decimals,
                      })}
                    </td>
                    <td>
                      {changed && (
                        <button
                          className="btn btn-primary"
                          style={{ padding: "6px 12px", fontSize: 12 }}
                          disabled={busy === c.code}
                          onClick={() => save(c, value)}
                        >
                          <Check size={13} /> {busy === c.code ? "Saving…" : "Save"}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="panel" style={{ maxWidth: 640 }}>
        <div className="panel-head">
          <h3>
            <Coins size={15} style={{ verticalAlign: -2, marginRight: 6 }} />
            Add a currency
          </h3>
        </div>
        <form className="form" onSubmit={addCurrency}>
          <div className="form-grid-3">
            <div>
              <label className="label">Code</label>
              <div className="input-wrap">
                <input
                  className="input mono"
                  required
                  maxLength={3}
                  placeholder="OMR"
                  value={adding.code}
                  onChange={(e) => setAdding({ ...adding, code: e.target.value.toUpperCase() })}
                />
              </div>
            </div>
            <div>
              <label className="label">Symbol</label>
              <div className="input-wrap">
                <input
                  className="input"
                  required
                  placeholder="﷼"
                  value={adding.symbol}
                  onChange={(e) => setAdding({ ...adding, symbol: e.target.value })}
                />
              </div>
            </div>
            <div>
              <label className="label">Decimals</label>
              <div className="input-wrap">
                <input
                  className="input"
                  type="number"
                  min="0"
                  max="4"
                  value={adding.decimals}
                  onChange={(e) => setAdding({ ...adding, decimals: e.target.value })}
                />
              </div>
            </div>
          </div>
          <div className="form-grid-2">
            <div>
              <label className="label">Name</label>
              <div className="input-wrap">
                <input
                  className="input"
                  required
                  placeholder="Omani Rial"
                  value={adding.name}
                  onChange={(e) => setAdding({ ...adding, name: e.target.value })}
                />
              </div>
            </div>
            <div>
              <label className="label">Rate to {baseCurrency}</label>
              <div className="input-wrap">
                <input
                  className="input mono"
                  type="number"
                  step="0.0001"
                  min="0.0001"
                  required
                  placeholder="727"
                  value={adding.rateToBase}
                  onChange={(e) => setAdding({ ...adding, rateToBase: e.target.value })}
                />
              </div>
            </div>
          </div>
          <button
            className="btn btn-primary"
            style={{ marginTop: 18, alignSelf: "flex-start" }}
            type="submit"
            disabled={busy === "new"}
          >
            <Plus size={15} /> {busy === "new" ? "Adding…" : "Add currency"}
          </button>
        </form>
      </div>
    </div>
  );
}
