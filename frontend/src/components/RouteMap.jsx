import { useCallback, useEffect, useRef, useState } from "react";
import { Map as MapIcon } from "lucide-react";
import {
  DEMO_MODE_MESSAGE,
  GOOGLE_MAPS_MAP_ID,
  demoMode,
  formatDuration,
  libs,
  mapsEnabled,
  metresToKm,
} from "../lib/googleMaps";
import { C } from "../theme";
import { DemoRouteMap } from "./DemoRouteMap";

/** Sums leg distances when the route itself doesn't report a total. */
function readDistanceMetres(route) {
  if (Number.isFinite(route?.distanceMeters)) return route.distanceMeters;
  return (route?.legs ?? []).reduce((sum, leg) => sum + (Number(leg?.distanceMeters) || 0), 0);
}

function readDuration(route) {
  if (route?.duration != null) return route.duration;
  const legs = route?.legs ?? [];
  if (!legs.length) return null;
  const seconds = legs.reduce((sum, leg) => {
    const d = leg?.duration;
    return sum + (typeof d === "number" ? d : Number(String(d ?? "").replace(/[^\d.]/g, "")) || 0);
  }, 0);
  return seconds || null;
}

/**
 * Draws the driving route between two resolved places and reports the real
 * road distance upward so the fare can be priced from it.
 *
 * Uses google.maps.routes.Route — DirectionsService/DirectionsRenderer were
 * deprecated on 25 Feb 2026.
 */
export function RouteMap({ origin, destination, onRoute, fareLabel }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const overlaysRef = useRef([]);
  const onRouteRef = useRef(onRoute);
  onRouteRef.current = onRoute;

  const [summary, setSummary] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const hasBoth = Boolean(origin?.location && destination?.location);

  /** Demo provider reports its distance through the same channel Google does. */
  const handleDemoRoute = useCallback(
    (route) => {
      setSummary(route);
      onRouteRef.current?.(route);
    },
    [],
  );

  // Create the map once, as soon as we have somewhere to centre it.
  useEffect(() => {
    if (!mapsEnabled || mapRef.current) return;
    const centre = origin?.location || destination?.location;
    if (!containerRef.current || !centre) return;

    let cancelled = false;
    (async () => {
      try {
        const [{ Map }] = await libs("maps");
        if (cancelled || !containerRef.current) return;
        mapRef.current = new Map(containerRef.current, {
          center: centre,
          zoom: 12,
          mapId: GOOGLE_MAPS_MAP_ID,
          disableDefaultUI: true,
          zoomControl: true,
        });
      } catch (err) {
        if (!cancelled) setError(err.message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [origin?.location, destination?.location]);

  // Recompute and redraw whenever either endpoint changes.
  useEffect(() => {
    if (!mapsEnabled) return undefined;

    if (!hasBoth) {
      setSummary(null);
      onRouteRef.current?.(null);
      return undefined;
    }

    let cancelled = false;
    setBusy(true);
    setError(null);

    (async () => {
      try {
        const [{ Route }] = await libs("routes");
        const { routes } = await Route.computeRoutes({
          origin: origin.location,
          destination: destination.location,
          travelMode: "DRIVING",
          fields: ["path", "legs", "distanceMeters", "duration"],
        });
        if (cancelled) return;

        const route = routes?.[0];
        if (!route) {
          setError("No driving route found between those two locations.");
          setSummary(null);
          onRouteRef.current?.(null);
          return;
        }

        const distanceKm = metresToKm(readDistanceMetres(route));
        const durationText = formatDuration(readDuration(route));
        setSummary({ distanceKm, durationText });
        onRouteRef.current?.({ distanceKm, durationText });

        // Swap the drawn route: clear the previous overlays first.
        const map = mapRef.current;
        if (!map) return;
        overlaysRef.current.forEach((o) => {
          if (o.setMap) o.setMap(null);
          else o.map = null;
        });
        overlaysRef.current = [];

        const polylines = route.createPolylines?.() ?? [];
        polylines.forEach((line) => {
          line.setMap(map);
          overlaysRef.current.push(line);
        });

        const markers = (await route.createWaypointAdvancedMarkers?.()) ?? [];
        markers.forEach((marker) => {
          marker.map = map;
          overlaysRef.current.push(marker);
        });

        // Frame the whole route.
        const bounds = new window.google.maps.LatLngBounds();
        const path = route.path ?? [];
        if (path.length) path.forEach((p) => bounds.extend(p));
        else {
          bounds.extend(origin.location);
          bounds.extend(destination.location);
        }
        map.fitBounds(bounds, 48);
      } catch (err) {
        if (cancelled) return;
        console.error("Route computation failed:", err);
        setError(err.message || "Could not calculate the route.");
        setSummary(null);
        onRouteRef.current?.(null);
      } finally {
        if (!cancelled) setBusy(false);
      }
    })();

    return () => {
      cancelled = true;
    };
    // Depend on the coordinates themselves, not the place objects — a new object
    // identity for the same location must not trigger another billed request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    hasBoth,
    origin?.location?.lat,
    origin?.location?.lng,
    destination?.location?.lat,
    destination?.location?.lng,
  ]);

  return (
    <div className="map-block">
      <div className="map-canvas-wrap">
        {demoMode ? (
          <DemoRouteMap origin={origin} destination={destination} onRoute={handleDemoRoute} />
        ) : (
          <div ref={containerRef} className="map-canvas" />
        )}
        {!hasBoth && (
          <div className="map-placeholder map-placeholder-overlay">
            <MapIcon size={18} />
            <span>Pick a pickup and drop-off from the suggestions to see the route.</span>
          </div>
        )}
      </div>

      {(summary || busy || error) && (
        <div className="route-summary">
          {busy && <span className="muted small">Calculating route…</span>}
          {error && <span className="route-error">{error}</span>}
          {summary && !busy && !error && (
            <>
              <div className="route-metric">
                <span className="route-metric-label">Distance</span>
                <span className="route-metric-value">{summary.distanceKm} km</span>
              </div>
              {summary.durationText && (
                <div className="route-metric">
                  <span className="route-metric-label">Drive time</span>
                  <span className="route-metric-value">{summary.durationText}</span>
                </div>
              )}
              <div className="route-metric route-metric-fare">
                <span className="route-metric-label">Fare</span>
                <span className="route-metric-value" style={{ color: C.amberDeep }}>
                  {fareLabel ?? "—"}
                </span>
              </div>
            </>
          )}
        </div>
      )}

      {demoMode && (
        <div className="map-demo-note" title={DEMO_MODE_MESSAGE}>
          <MapIcon size={12} /> Demo mode — sample locations, estimated road distance
        </div>
      )}
    </div>
  );
}
