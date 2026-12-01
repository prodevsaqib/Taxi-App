/**
 * Offline stand-in for Google Places + Routes.
 *
 * Used whenever no real Google Maps key is configured, so the booking flow —
 * address suggestions, route distance, drive time and fare — is fully
 * demonstrable without a Google Cloud account. Coordinates are real, so
 * distances come out close to the true road distances.
 *
 * Swapping in a real key switches every call over to Google; nothing here
 * changes.
 */

const PLACES = [
  // London and UK airports (UK demo operator)
  { name: "Heathrow Airport Terminal 5", area: "Hounslow TW6 2GA", lat: 51.4723, lng: -0.4887 },
  { name: "Heathrow Airport Terminal 2", area: "Hounslow TW6 1EW", lat: 51.4694, lng: -0.4513 },
  { name: "Heathrow Airport Terminal 3", area: "Hounslow TW6 1QG", lat: 51.471, lng: -0.4574 },
  { name: "Heathrow Airport Terminal 4", area: "Hounslow TW6 3XA", lat: 51.4594, lng: -0.4458 },
  { name: "Gatwick Airport North Terminal", area: "Horley RH6 0PJ", lat: 51.1617, lng: -0.1772 },
  { name: "Gatwick Airport South Terminal", area: "Horley RH6 0NP", lat: 51.1564, lng: -0.1611 },
  { name: "London City Airport", area: "London E16 2PX", lat: 51.5048, lng: 0.0495 },
  { name: "Stansted Airport", area: "Stansted CM24 1QW", lat: 51.886, lng: 0.2389 },
  { name: "Luton Airport", area: "Luton LU2 9LY", lat: 51.8763, lng: -0.3717 },
  { name: "King's Cross St Pancras", area: "London N1C 4QP", lat: 51.5308, lng: -0.1238 },
  { name: "London Euston", area: "London NW1 2RT", lat: 51.5282, lng: -0.1337 },
  { name: "London Paddington", area: "London W2 1HB", lat: 51.5154, lng: -0.1755 },
  { name: "London Victoria Station", area: "London SW1V 1JU", lat: 51.4952, lng: -0.1441 },
  { name: "London Waterloo", area: "London SE1 8SW", lat: 51.5031, lng: -0.1132 },
  { name: "London Bridge Station", area: "London SE1 9SP", lat: 51.5048, lng: -0.0863 },
  { name: "Liverpool Street Station", area: "London EC2M 7PY", lat: 51.5178, lng: -0.0823 },
  { name: "Canary Wharf, One Canada Square", area: "London E14 5AB", lat: 51.5049, lng: -0.0195 },
  { name: "The O2 Arena", area: "Peninsula Square, London SE10 0DX", lat: 51.503, lng: 0.0032 },
  { name: "Shoreditch High Street", area: "London E1 6JE", lat: 51.5233, lng: -0.0776 },
  { name: "Camden Town", area: "London NW1 8NH", lat: 51.5392, lng: -0.1426 },
  { name: "Oxford Circus", area: "London W1B 3AG", lat: 51.5152, lng: -0.1418 },
  { name: "Covent Garden", area: "London WC2E 8RF", lat: 51.5117, lng: -0.124 },
  { name: "Westminster, Houses of Parliament", area: "London SW1A 0AA", lat: 51.4995, lng: -0.1248 },
  { name: "Tower of London", area: "London EC3N 4AB", lat: 51.5081, lng: -0.0759 },
  { name: "Clapham Junction", area: "London SW11 2QP", lat: 51.4642, lng: -0.1703 },
  { name: "Wimbledon Station", area: "London SW19 7NL", lat: 51.4214, lng: -0.2064 },
  { name: "Wembley Stadium", area: "London HA9 0WS", lat: 51.556, lng: -0.2796 },
  { name: "Westfield Stratford City", area: "London E20 1EJ", lat: 51.5434, lng: -0.0062 },
  { name: "Westfield London, Shepherd's Bush", area: "London W12 7GF", lat: 51.5072, lng: -0.2213 },
  { name: "Greenwich, Cutty Sark", area: "London SE10 9HT", lat: 51.4826, lng: -0.0096 },
  { name: "Hammersmith Broadway", area: "London W6 9YD", lat: 51.4925, lng: -0.2235 },
  { name: "Richmond Station", area: "Richmond TW9 2NA", lat: 51.4633, lng: -0.3013 },
  { name: "East Croydon Station", area: "Croydon CR0 1LF", lat: 51.3755, lng: -0.0928 },
  { name: "Manchester Piccadilly", area: "Manchester M60 7RA", lat: 53.4774, lng: -2.2309 },
  { name: "Manchester Airport Terminal 1", area: "Manchester M90 1QX", lat: 53.3651, lng: -2.2724 },
  { name: "Birmingham New Street", area: "Birmingham B2 4QA", lat: 52.4778, lng: -1.8983 },
  { name: "Birmingham Airport", area: "Birmingham B26 3QJ", lat: 52.4524, lng: -1.7435 },
  // Lahore
  { name: "DHA Phase 5", area: "Defence Housing Authority, Lahore", lat: 31.4697, lng: 74.4106 },
  { name: "DHA Phase 6", area: "Defence Housing Authority, Lahore", lat: 31.4761, lng: 74.4331 },
  { name: "Gulberg III", area: "Gulberg, Lahore", lat: 31.5102, lng: 74.3441 },
  { name: "MM Alam Road", area: "Gulberg III, Lahore", lat: 31.5164, lng: 74.3487 },
  { name: "Liberty Market", area: "Gulberg III, Lahore", lat: 31.5119, lng: 74.3459 },
  { name: "Johar Town", area: "Lahore", lat: 31.4697, lng: 74.2728 },
  { name: "Model Town", area: "Lahore", lat: 31.4805, lng: 74.3239 },
  { name: "Faisal Town", area: "Lahore", lat: 31.4796, lng: 74.3006 },
  { name: "Garden Town", area: "Lahore", lat: 31.4926, lng: 74.3105 },
  { name: "Allama Iqbal International Airport", area: "Airport Road, Lahore", lat: 31.5216, lng: 74.4036 },
  { name: "Mall Road", area: "Lahore", lat: 31.5656, lng: 74.3142 },
  { name: "Jail Road", area: "Lahore", lat: 31.5388, lng: 74.3305 },
  { name: "Cavalry Ground", area: "Cantt, Lahore", lat: 31.5024, lng: 74.3717 },
  { name: "Fortress Stadium", area: "Cantt, Lahore", lat: 31.5384, lng: 74.3702 },
  { name: "Packages Mall", area: "Walton Road, Lahore", lat: 31.47, lng: 74.3775 },
  { name: "Emporium Mall", area: "Johar Town, Lahore", lat: 31.4693, lng: 74.2647 },
  { name: "Bahria Town", area: "Raiwind Road, Lahore", lat: 31.3679, lng: 74.1836 },
  { name: "Wapda Town", area: "Lahore", lat: 31.4265, lng: 74.2544 },
  { name: "Allama Iqbal Town", area: "Lahore", lat: 31.509, lng: 74.287 },
  { name: "Thokar Niaz Baig", area: "Multan Road, Lahore", lat: 31.4592, lng: 74.2263 },
  { name: "Badshahi Mosque", area: "Walled City, Lahore", lat: 31.588, lng: 74.3107 },
  { name: "Lahore Fort", area: "Walled City, Lahore", lat: 31.5882, lng: 74.3153 },
  { name: "Minar-e-Pakistan", area: "Iqbal Park, Lahore", lat: 31.5925, lng: 74.3095 },
  { name: "Anarkali Bazaar", area: "Lahore", lat: 31.571, lng: 74.3095 },
  { name: "Lahore Railway Station", area: "Empress Road, Lahore", lat: 31.5776, lng: 74.335 },
  { name: "Shalimar Gardens", area: "GT Road, Lahore", lat: 31.5856, lng: 74.3806 },
  { name: "Punjab University", area: "Canal Road, Lahore", lat: 31.4993, lng: 74.3006 },
  { name: "LUMS", area: "DHA Phase 5, Lahore", lat: 31.4712, lng: 74.4114 },
  { name: "Ferozepur Road", area: "Lahore", lat: 31.5, lng: 74.32 },
  { name: "Township", area: "Lahore", lat: 31.4514, lng: 74.3086 },

  // Karachi
  { name: "Jinnah International Airport", area: "Karachi", lat: 24.9065, lng: 67.1608 },
  { name: "Clifton", area: "Karachi", lat: 24.8138, lng: 67.0299 },
  { name: "Dolmen Mall Clifton", area: "Karachi", lat: 24.8007, lng: 67.0281 },
  { name: "Saddar", area: "Karachi", lat: 24.8607, lng: 67.0104 },
  { name: "DHA Karachi", area: "Defence, Karachi", lat: 24.8008, lng: 67.0645 },
  { name: "Gulshan-e-Iqbal", area: "Karachi", lat: 24.9204, lng: 67.0971 },

  // Islamabad / Rawalpindi
  { name: "Islamabad International Airport", area: "Islamabad", lat: 33.5604, lng: 72.8517 },
  { name: "Blue Area", area: "Islamabad", lat: 33.7089, lng: 73.0551 },
  { name: "F-7 Markaz", area: "Islamabad", lat: 33.7195, lng: 73.0551 },
  { name: "Centaurus Mall", area: "F-8, Islamabad", lat: 33.7076, lng: 73.0498 },
  { name: "Faisal Mosque", area: "Islamabad", lat: 33.7295, lng: 73.0372 },
  { name: "Saddar Rawalpindi", area: "Rawalpindi", lat: 33.5945, lng: 73.0479 },
];

/** Substring search over name and area, best (earliest) match first. */
export function searchDemoPlaces(query, limit = 6) {
  const q = String(query || "").trim().toLowerCase();
  if (q.length < 2) return [];

  return PLACES.map((p) => {
    const name = p.name.toLowerCase();
    const area = p.area.toLowerCase();
    let score = -1;
    if (name.startsWith(q)) score = 0;
    else if (name.includes(q)) score = 1;
    else if (area.includes(q)) score = 2;
    return { place: p, score };
  })
    .filter((r) => r.score >= 0)
    .sort((a, b) => a.score - b.score || a.place.name.localeCompare(b.place.name))
    .slice(0, limit)
    .map(({ place }) => ({
      id: `${place.name}|${place.area}`,
      main: place.name,
      secondary: place.area,
      location: { lat: place.lat, lng: place.lng },
    }));
}

const EARTH_RADIUS_KM = 6371;
/** City streets are rarely straight — scale crow-flies distance to road distance. */
const ROAD_FACTOR = 1.35;
/** Average city driving speed, km/h. */
const AVG_SPEED_KMH = 24;

export function haversineKm(a, b) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.sin(dLng / 2) ** 2 * Math.cos(lat1) * Math.cos(lat2);
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

/** Mirrors what RouteMap gets back from Google: distance + duration. */
export function demoRoute(origin, destination) {
  const straight = haversineKm(origin, destination);
  const distanceKm = Math.round(straight * ROAD_FACTOR * 10) / 10;
  const minutes = Math.max(3, Math.round((distanceKm / AVG_SPEED_KMH) * 60));
  const durationText = minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
  return { distanceKm, durationText, minutes };
}

/**
 * Projects lat/lng pairs into an SVG viewport, correcting longitude for
 * latitude so the route keeps its true shape rather than being stretched.
 */
export function projectToBox(points, width, height, pad = 44) {
  const midLat = points.reduce((s, p) => s + p.lat, 0) / points.length;
  const lngScale = Math.cos((midLat * Math.PI) / 180);

  const xs = points.map((p) => p.lng * lngScale);
  const ys = points.map((p) => -p.lat);

  const spanX = Math.max(...xs) - Math.min(...xs);
  const spanY = Math.max(...ys) - Math.min(...ys);
  // A single point (or a perfectly N-S / E-W pair) has zero span on an axis.
  const safeX = spanX || 1e-4;
  const safeY = spanY || 1e-4;

  const boxW = width - pad * 2;
  const boxH = height - pad * 2;
  const scale = Math.min(boxW / safeX, boxH / safeY);

  const offsetX = pad + (boxW - safeX * scale) / 2;
  const offsetY = pad + (boxH - safeY * scale) / 2;

  return points.map((p, i) => ({
    x: offsetX + (xs[i] - Math.min(...xs)) * scale,
    y: offsetY + (ys[i] - Math.min(...ys)) * scale,
  }));
}
