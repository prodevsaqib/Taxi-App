import { useEffect, useId, useMemo } from "react";
import { demoRoute, projectToBox } from "../lib/demoPlaces";
import { C } from "../theme";

const W = 640;
const H = 260;

/**
 * Offline route view used when no Google key is configured.
 *
 * Real coordinates are projected into the SVG box and joined with a curved
 * path, so the drawn route reflects the true bearing and relative distance
 * between the two places.
 */
export function DemoRouteMap({ origin, destination, onRoute }) {
  const uid = `demo-route-${useId().replace(/:/g, "")}`;

  const geometry = useMemo(() => {
    if (!origin?.location || !destination?.location) return null;

    const [a, b] = projectToBox([origin.location, destination.location], W, H);
    // Bow the line perpendicular to the A→B vector so it reads as a road
    // rather than a straight ruler line.
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy) || 1;
    const bend = Math.min(46, length * 0.22);
    const cx = (a.x + b.x) / 2 - (dy / length) * bend;
    const cy = (a.y + b.y) / 2 + (dx / length) * bend;

    return {
      a,
      b,
      path: `M${a.x},${a.y} Q${cx},${cy} ${b.x},${b.y}`,
      route: demoRoute(origin.location, destination.location),
    };
  }, [origin?.location, destination?.location]);

  // Report distance upward so the fare prices off it, exactly as Google does.
  useEffect(() => {
    onRoute?.(
      geometry
        ? { distanceKm: geometry.route.distanceKm, durationText: geometry.route.durationText }
        : null,
    );
  }, [geometry, onRoute]);

  if (!geometry) return null;

  const { a, b, path, route } = geometry;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label={`Route from ${origin.name} to ${destination.name}, ${route.distanceKm} kilometres`}
    >
      <defs>
        <pattern id={`${uid}-grid`} width="32" height="32" patternUnits="userSpaceOnUse">
          <path d="M32 0H0V32" fill="none" stroke="rgba(139,147,166,0.16)" strokeWidth="1" />
        </pattern>
      </defs>

      <rect width={W} height={H} fill={C.paper} />
      <rect width={W} height={H} fill={`url(#${uid}-grid)`} />

      {/* Casing under the route line gives it a drawn-on-a-map weight. */}
      <path d={path} fill="none" stroke="rgba(14,20,32,0.10)" strokeWidth="9" strokeLinecap="round" />
      <path
        id={uid}
        d={path}
        fill="none"
        stroke={C.amber}
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeDasharray="1 9"
      />

      <circle cx={a.x} cy={a.y} r="7" fill={C.cyan} />
      <circle cx={a.x} cy={a.y} r="13" fill="none" stroke={C.cyan} strokeWidth="1.5" opacity="0.45" />
      <circle cx={b.x} cy={b.y} r="7" fill={C.coral} />
      <circle cx={b.x} cy={b.y} r="13" fill="none" stroke={C.coral} strokeWidth="1.5" opacity="0.45" />

      <circle r="6" fill={C.amberDeep}>
        <animateMotion dur="4s" repeatCount="indefinite" rotate="auto">
          <mpath href={`#${uid}`} />
        </animateMotion>
      </circle>

      <text x={a.x} y={a.y - 20} className="demo-map-label" textAnchor="middle">
        {origin.name}
      </text>
      <text x={b.x} y={b.y - 20} className="demo-map-label" textAnchor="middle">
        {destination.name}
      </text>
    </svg>
  );
}
