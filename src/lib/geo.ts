export type LatLng = { lat: number; lng: number };

/** A simple Manhattan-style route between two points, so it reads like streets on the map. */
export function buildRoute(a: LatLng, b: LatLng): LatLng[] {
  const bendLng = a.lng + (b.lng - a.lng) * 0.35;
  return [a, { lat: a.lat, lng: bendLng }, { lat: b.lat, lng: bendLng }, b];
}

/** Where the assigned driver starts before heading to the pickup. */
export function driverStart(pickup: LatLng): LatLng {
  return { lat: pickup.lat + 0.011, lng: pickup.lng - 0.016 };
}

const segLen = (p: LatLng, q: LatLng) => {
  const k = Math.cos((p.lat * Math.PI) / 180);
  return Math.hypot(q.lat - p.lat, (q.lng - p.lng) * k);
};

/** Point at fraction t (0..1) along a polyline, plus heading in degrees. */
export function pointAlong(route: LatLng[], t: number): { point: LatLng; heading: number } {
  const lens = route.slice(1).map((p, i) => segLen(route[i], p));
  const total = lens.reduce((s, l) => s + l, 0) || 1;
  let d = Math.min(Math.max(t, 0), 1) * total;
  for (let i = 0; i < lens.length; i++) {
    const a = route[i];
    const b = route[i + 1];
    if (d <= lens[i] || i === lens.length - 1) {
      const f = lens[i] ? Math.min(d / lens[i], 1) : 0;
      const heading = (Math.atan2(b.lng - a.lng, b.lat - a.lat) * 180) / Math.PI;
      return { point: { lat: a.lat + (b.lat - a.lat) * f, lng: a.lng + (b.lng - a.lng) * f }, heading };
    }
    d -= lens[i];
  }
  return { point: route[route.length - 1], heading: 0 };
}

/** Portion of a route from the start up to fraction t. */
export function routeUntil(route: LatLng[], t: number): LatLng[] {
  if (t <= 0) return [route[0]];
  const lens = route.slice(1).map((p, i) => segLen(route[i], p));
  const total = lens.reduce((s, l) => s + l, 0) || 1;
  let d = Math.min(t, 1) * total;
  const out: LatLng[] = [route[0]];
  for (let i = 0; i < lens.length; i++) {
    if (d >= lens[i]) {
      out.push(route[i + 1]);
      d -= lens[i];
    } else {
      out.push(pointAlong(route, t).point);
      break;
    }
  }
  return out;
}
