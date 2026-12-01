/**
 * Loads the Google Maps JavaScript API once per page and exposes the modern
 * libraries we use:
 *
 *   places  → AutocompleteSuggestion  (address autocomplete)
 *   routes  → Route                   (driving route, distance, duration)
 *   maps    → Map                     (the canvas)
 *   marker  → AdvancedMarkerElement   (pickup / drop-off pins)
 *
 * Note: google.maps.DirectionsService / DirectionsRenderer were deprecated on
 * 25 Feb 2026, so this uses google.maps.routes.Route instead.
 */

import { API_BASE } from "./api.js";

/*
 * Settings come from the API server's environment at runtime (GET /api/config),
 * so the key can be changed on the server without rebuilding the frontend.
 * The VITE_* values from frontend/.env are only a fallback for local development.
 * Call loadMapsConfig() once before rendering; the exports below are live
 * bindings, so every importer sees the loaded values.
 */
export let GOOGLE_MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "";
/** Advanced markers need a map ID; Google's DEMO_MAP_ID works for development. */
export let GOOGLE_MAPS_MAP_ID = import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || "DEMO_MAP_ID";
/** Region bias for address suggestions, e.g. "PK". */
export let GOOGLE_MAPS_REGION = import.meta.env.VITE_GOOGLE_MAPS_REGION || "";

/**
 * "google" when a real key is present, otherwise "demo" — a built-in offline
 * provider (see lib/demoPlaces.js) so the booking flow is usable without a
 * Google Cloud account. Real Google keys always begin with "AIza"; anything
 * else (blank, "demo", a placeholder) selects demo mode rather than loading a
 * script Google would reject.
 */
export let MAPS_MODE = "demo";
export let mapsEnabled = false;
export let demoMode = true;

function applyMode() {
  MAPS_MODE = /^AIza[\w-]{10,}$/.test(GOOGLE_MAPS_API_KEY) ? "google" : "demo";
  mapsEnabled = MAPS_MODE === "google";
  demoMode = !mapsEnabled;
}
applyMode();

/** Reads the Maps settings from the API server. Falls back to the build-time values. */
export async function loadMapsConfig({ timeoutMs = 4000 } = {}) {
  try {
    const res = await fetch(`${API_BASE}/config`, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) return;
    const { googleMaps = {} } = await res.json();
    if (googleMaps.apiKey) GOOGLE_MAPS_API_KEY = googleMaps.apiKey;
    if (googleMaps.mapId) GOOGLE_MAPS_MAP_ID = googleMaps.mapId;
    if (googleMaps.region) GOOGLE_MAPS_REGION = googleMaps.region;
  } catch {
    // API unreachable or slow: keep the build-time values (demo mode if none).
  } finally {
    applyMode();
  }
}

export const DEMO_MODE_MESSAGE =
  "Demo mode — offline sample locations. Set GOOGLE_MAPS_API_KEY on the API server for live Google data.";

let scriptPromise = null;

/** Injects the Maps bootstrap script; resolves once google.maps is ready. */
export function loadGoogleMaps() {
  if (!mapsEnabled) return Promise.reject(new Error(DEMO_MODE_MESSAGE));
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise((resolve, reject) => {
    if (window.google?.maps?.importLibrary) {
      resolve(window.google.maps);
      return;
    }

    const callbackName = "__fleetlineMapsReady";
    window[callbackName] = () => {
      delete window[callbackName];
      resolve(window.google.maps);
    };

    const params = new URLSearchParams({
      key: GOOGLE_MAPS_API_KEY,
      v: "weekly",
      loading: "async",
      callback: callbackName,
    });
    if (GOOGLE_MAPS_REGION) params.set("region", GOOGLE_MAPS_REGION);

    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?${params}`;
    script.async = true;
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error("Could not load Google Maps. Check the API key and your network."));
    };
    document.head.appendChild(script);
  });

  return scriptPromise;
}

/** `await libs("places", "routes")` → [placesLib, routesLib] */
export async function libs(...names) {
  const maps = await loadGoogleMaps();
  return Promise.all(names.map((n) => maps.importLibrary(n)));
}

export function metresToKm(metres) {
  return Math.round((Number(metres || 0) / 1000) * 10) / 10;
}

/** The Routes API reports durations as seconds — as a number or a "123s" string. */
export function formatDuration(value) {
  const seconds =
    typeof value === "number"
      ? value
      : Number(String(value ?? "").replace(/[^\d.]/g, "")) || 0;
  if (!seconds) return null;
  const mins = Math.round(seconds / 60);
  if (mins < 60) return `${mins} min`;
  return `${Math.floor(mins / 60)} h ${mins % 60} min`;
}

/** Biases address suggestions to the operator's country (set once signed in). */
export function setMapsRegion(region) {
  if (region && !import.meta.env.VITE_GOOGLE_MAPS_REGION) GOOGLE_MAPS_REGION = region;
}
