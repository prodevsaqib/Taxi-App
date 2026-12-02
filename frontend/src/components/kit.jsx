import { AlertTriangle, CheckCircle2, Info, Loader2, X } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { STATUS } from "../lib/format";

/* FleetLine UI kit: small, consistent building blocks for every screen. */

export function Button({ variant = "primary", size, icon: Icon, loading, children, className = "", ...rest }) {
  return (
    <button
      className={`k-btn k-btn-${variant}${size ? ` k-btn-${size}` : ""} ${className}`}
      disabled={loading || rest.disabled}
      {...rest}
    >
      {loading ? <Loader2 size={15} className="k-spin" /> : Icon ? <Icon size={15} /> : null}
      {children}
    </button>
  );
}

export function Pill({ status, tone, children, dot = true }) {
  const meta = STATUS[status] || {};
  return (
    <span className={`k-pill k-tone-${tone || meta.tone || "gray"}`}>
      {dot && <span className="k-dot" />}
      {children || meta.label || status}
    </span>
  );
}

export function Card({ title, actions, children, className = "", padded = true, subtitle }) {
  return (
    <section className={`k-card ${className}`}>
      {(title || actions) && (
        <header className="k-card-head">
          <div>
            {title && <h3>{title}</h3>}
            {subtitle && <p className="k-muted k-small">{subtitle}</p>}
          </div>
          {actions && <div className="k-card-actions">{actions}</div>}
        </header>
      )}
      <div className={padded ? "k-card-body" : ""}>{children}</div>
    </section>
  );
}

export function PageHeader({ title, subtitle, actions, children }) {
  return (
    <div className="k-page-head">
      <div className="k-page-title">
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {actions && <div className="k-page-actions">{actions}</div>}
      {children}
    </div>
  );
}

export function Kpi({ label, value, sub, tone = "gray", icon: Icon, onClick }) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag className={`k-kpi k-tone-${tone}`} onClick={onClick}>
      <div className="k-kpi-top">
        <span className="k-kpi-label">{label}</span>
        {Icon && (
          <span className="k-kpi-icon">
            <Icon size={16} />
          </span>
        )}
      </div>
      <div className="k-kpi-value">{value}</div>
      {sub && <div className="k-kpi-sub">{sub}</div>}
    </Tag>
  );
}

export function Field({ label, hint, error, children, className = "", required }) {
  return (
    <label className={`k-field ${className}`}>
      {label && (
        <span className="k-label">
          {label}
          {required && <span className="k-req"> *</span>}
        </span>
      )}
      {children}
      {error ? <span className="k-field-error">{error}</span> : hint ? <span className="k-hint">{hint}</span> : null}
    </label>
  );
}

export function Input(props) {
  return <input className="k-input" {...props} />;
}

export function Select({ options, ...props }) {
  return (
    <select className="k-input" {...props}>
      {options.map((o) =>
        typeof o === "string" ? (
          <option key={o} value={o}>
            {o}
          </option>
        ) : (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ),
      )}
    </select>
  );
}

export function Toggle({ checked, onChange, label, disabled }) {
  return (
    <label className={`k-toggle${disabled ? " k-disabled" : ""}`}>
      <input type="checkbox" checked={Boolean(checked)} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="k-toggle-track">
        <span className="k-toggle-thumb" />
      </span>
      {label && <span>{label}</span>}
    </label>
  );
}

export function Tabs({ tabs, value, onChange, className = "" }) {
  const bar = useRef(null);
  // On phones the tab bar scrolls sideways: keep the chosen tab in view.
  useEffect(() => {
    const el = bar.current?.querySelector('[aria-selected="true"]');
    if (el) bar.current.scrollLeft = el.offsetLeft - bar.current.offsetLeft - (bar.current.clientWidth - el.offsetWidth) / 2;
  }, [value]);
  return (
    <div ref={bar} className={`k-tabs ${className}`} role="tablist">
      {tabs.map((t) => (
        <button
          key={t.value}
          role="tab"
          aria-selected={value === t.value}
          className={`k-tab${value === t.value ? " k-tab-on" : ""}`}
          onClick={() => onChange(t.value)}
        >
          {t.label}
          {t.count != null && <span className="k-tab-count">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

/** Slide-over panel from the right (full screen on phones). */
export function Drawer({ open, onClose, title, subtitle, children, footer, wide }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="k-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className={`k-drawer${wide ? " k-drawer-wide" : ""}`} role="dialog" aria-modal="true" aria-label={title}>
        <header className="k-drawer-head">
          <div>
            <h2>{title}</h2>
            {subtitle && <p className="k-muted k-small">{subtitle}</p>}
          </div>
          <button className="k-icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </header>
        <div className="k-drawer-body">{children}</div>
        {footer && <footer className="k-drawer-foot">{footer}</footer>}
      </aside>
    </div>
  );
}

export function Modal({ open, onClose, title, children, footer }) {
  if (!open) return null;
  return (
    <div className="k-overlay k-overlay-center" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="k-modal" role="dialog" aria-modal="true" aria-label={title}>
        <header className="k-drawer-head">
          <h2>{title}</h2>
          <button className="k-icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </header>
        <div className="k-modal-body">{children}</div>
        {footer && <footer className="k-drawer-foot">{footer}</footer>}
      </div>
    </div>
  );
}

export function Empty({ icon: Icon = Info, title, children, action }) {
  return (
    <div className="k-empty">
      <Icon size={22} />
      {title && <strong>{title}</strong>}
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function Spinner({ label = "Loading…" }) {
  return (
    <div className="k-loading">
      <Loader2 size={18} className="k-spin" /> {label}
    </div>
  );
}

export function Notice({ tone = "blue", title, children, action }) {
  const Icon = tone === "red" || tone === "amber" ? AlertTriangle : tone === "green" ? CheckCircle2 : Info;
  return (
    <div className={`k-notice k-tone-${tone}`} role={tone === "red" ? "alert" : undefined}>
      <Icon size={17} />
      <div className="k-notice-text">
        {title && <strong>{title}</strong>}
        {children && <div>{children}</div>}
      </div>
      {action}
    </div>
  );
}

export function ErrorNotice({ error, onRetry }) {
  if (!error) return null;
  return (
    <Notice tone="red" title="Something went wrong" action={onRetry && <Button variant="ghost" size="sm" onClick={onRetry}>Try again</Button>}>
      {error}
    </Notice>
  );
}

/* Toasts: short confirmations after an action. */
const ToastContext = createContext(() => {});

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const id = useRef(0);
  const push = useCallback((message, tone = "green") => {
    const t = { id: ++id.current, message, tone };
    setToasts((list) => [...list, t]);
    setTimeout(() => setToasts((list) => list.filter((x) => x.id !== t.id)), 4000);
  }, []);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="k-toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`k-toast k-tone-${t.tone}`}>
            {t.tone === "red" ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} />}
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);

/** Loads data and refreshes it every `intervalMs` without flashing a spinner. */
export function usePolling(loader, deps, intervalMs = 15000) {
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const loaderRef = useRef(loader);
  loaderRef.current = loader;
  const run = useCallback(async (silent) => {
    if (!silent) setState((s) => ({ ...s, loading: true }));
    try {
      const data = await loaderRef.current();
      setState({ data, loading: false, error: null });
    } catch (err) {
      setState((s) => ({ ...s, loading: false, error: err.message }));
    }
  }, []);
  useEffect(() => {
    run(false);
    if (!intervalMs) return undefined;
    const t = setInterval(() => document.visibilityState === "visible" && run(true), intervalMs);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- caller owns deps
  }, deps);
  return { ...state, reload: () => run(true) };
}
