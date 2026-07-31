import { useCallback, useEffect, useRef, useState } from "react";
import { MapPin } from "lucide-react";
import { searchDemoPlaces } from "../lib/demoPlaces";
import { demoMode, libs } from "../lib/googleMaps";

/**
 * Address field backed by Google Places autocomplete.
 *
 * Uses AutocompleteSuggestion.fetchAutocompleteSuggestions() rather than the
 * prebuilt widget so the dropdown matches the rest of the UI. Selecting a
 * suggestion resolves coordinates and reports them via `onSelect`.
 *
 * With no API key configured it degrades to a plain text input.
 */
export function AddressAutocomplete({
  value,
  onChange,
  onSelect,
  placeholder,
  pinColor,
  required,
  id,
}) {
  const [suggestions, setSuggestions] = useState([]);
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const [failed, setFailed] = useState(false);

  const wrapRef = useRef(null);
  const sessionToken = useRef(null);
  // Guards against a slow response for an older query overwriting a newer one.
  const requestId = useRef(0);
  // Set while we apply a selection, so the resulting value change doesn't refetch.
  const skipFetch = useRef(false);

  const close = useCallback(() => {
    setOpen(false);
    setHighlight(-1);
  }, []);

  // Close when focus or the pointer moves outside the field.
  useEffect(() => {
    function onPointerDown(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) close();
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [close]);

  // Debounced suggestion fetch.
  useEffect(() => {
    if (failed) return undefined;
    if (skipFetch.current) {
      skipFetch.current = false;
      return undefined;
    }
    const query = value?.trim();
    const minChars = demoMode ? 2 : 3;
    if (!query || query.length < minChars) {
      setSuggestions([]);
      setOpen(false);
      return undefined;
    }

    // Demo mode resolves locally — no network, no key.
    if (demoMode) {
      const list = searchDemoPlaces(query);
      setSuggestions(list);
      setOpen(list.length > 0);
      setHighlight(-1);
      return undefined;
    }

    const id = ++requestId.current;
    const timer = setTimeout(async () => {
      try {
        const [places] = await libs("places");
        const { AutocompleteSessionToken, AutocompleteSuggestion } = places;
        // One token spans a whole type-then-pick session; Google bills per session.
        sessionToken.current ||= new AutocompleteSessionToken();

        const { suggestions: results } = await AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: query,
          sessionToken: sessionToken.current,
        });

        if (id !== requestId.current) return;
        const list = (results || [])
          .filter((s) => s.placePrediction)
          .slice(0, 6)
          .map((s) => ({
            prediction: s.placePrediction,
            main: s.placePrediction.mainText?.text ?? s.placePrediction.text?.text ?? "",
            secondary: s.placePrediction.secondaryText?.text ?? "",
          }));
        setSuggestions(list);
        setOpen(list.length > 0);
        setHighlight(-1);
      } catch (err) {
        if (id !== requestId.current) return;
        console.error("Places autocomplete failed:", err);
        // Fall back to a plain input rather than retrying on every keystroke.
        setFailed(true);
        setSuggestions([]);
        setOpen(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [value, failed]);

  async function choose(item) {
    skipFetch.current = true;
    close();
    setSuggestions([]);

    const label = item.secondary ? `${item.main}, ${item.secondary}` : item.main;
    onChange(label);

    if (demoMode) {
      onSelect?.({ address: label, name: item.main, location: item.location });
      return;
    }

    try {
      const place = item.prediction.toPlace();
      await place.fetchFields({ fields: ["displayName", "formattedAddress", "location"] });
      onSelect?.({
        address: place.formattedAddress || label,
        name: place.displayName || item.main,
        location: place.location
          ? { lat: place.location.lat(), lng: place.location.lng() }
          : null,
      });
    } catch (err) {
      console.error("Place details lookup failed:", err);
      onSelect?.({ address: label, name: item.main, location: null });
    } finally {
      // A session ends at selection — the next search starts a fresh one.
      sessionToken.current = null;
    }
  }

  function onKeyDown(e) {
    if (!open || suggestions.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlight((h) => (h + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlight((h) => (h <= 0 ? suggestions.length - 1 : h - 1));
    } else if (e.key === "Enter" && highlight >= 0) {
      e.preventDefault();
      choose(suggestions[highlight]);
    } else if (e.key === "Escape") {
      close();
    }
  }

  return (
    <div className="ac-wrap" ref={wrapRef}>
      <div className="input-wrap">
        <MapPin size={16} color={pinColor} />
        <input
          id={id}
          className="input"
          required={required}
          autoComplete="off"
          placeholder={placeholder}
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            // Typing invalidates any previously resolved coordinates.
            onSelect?.(null);
          }}
          onFocus={() => suggestions.length > 0 && setOpen(true)}
          onKeyDown={onKeyDown}
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
        />
      </div>

      {open && (
        <ul className="ac-list" role="listbox">
          {suggestions.map((s, i) => (
            <li key={s.id ?? s.prediction?.placeId ?? i}>
              <button
                type="button"
                role="option"
                aria-selected={i === highlight}
                className={"ac-item" + (i === highlight ? " ac-item-active" : "")}
                onMouseEnter={() => setHighlight(i)}
                onClick={() => choose(s)}
              >
                <MapPin size={13} className="ac-item-icon" />
                <span>
                  <span className="ac-item-main">{s.main}</span>
                  {s.secondary && <span className="ac-item-sub">{s.secondary}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
