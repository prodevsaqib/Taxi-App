import { Router } from "express";

/**
 * Look-ups the booking screens use: UK postcodes and flight status.
 *
 * Postcodes come from postcodes.io (free, no key, Royal Mail/ONS open data).
 * Flights come from AeroDataBox via RapidAPI when AERODATABOX_API_KEY is set;
 * without a key the flight field still saves, it just is not tracked.
 */
const router = Router();
const cache = new Map();

async function cached(key, ms, fn) {
  const hit = cache.get(key);
  if (hit && hit.until > Date.now()) return hit.value;
  const value = await fn();
  cache.set(key, { value, until: Date.now() + ms });
  if (cache.size > 2000) cache.delete(cache.keys().next().value);
  return value;
}

const POSTCODE = /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i;

/** GET /api/lookup/postcode/:postcode — { postcode, lat, lng, district, ward, region } */
router.get("/postcode/:postcode", async (req, res, next) => {
  try {
    const pc = String(req.params.postcode || "").toUpperCase().replace(/\s+/g, "");
    if (!POSTCODE.test(pc)) return res.status(400).json({ error: "That is not a valid UK postcode" });
    const data = await cached(`pc:${pc}`, 24 * 3600_000, async () => {
      const r = await fetch(`https://api.postcodes.io/postcodes/${encodeURIComponent(pc)}`, { signal: AbortSignal.timeout(5000) });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(`postcodes.io ${r.status}`);
      return (await r.json()).result;
    });
    if (!data) return res.status(404).json({ error: "Postcode not found" });
    res.json({
      postcode: data.postcode,
      lat: data.latitude,
      lng: data.longitude,
      district: data.admin_district,
      ward: data.admin_ward,
      region: data.region || data.country,
      outcode: data.outcode,
    });
  } catch (err) {
    next(err);
  }
});

/** GET /api/lookup/postcodes?q=SW1A — autocomplete partial postcodes. */
router.get("/postcodes", async (req, res, next) => {
  try {
    const q = String(req.query.q || "").trim();
    if (q.length < 2) return res.json([]);
    const list = await cached(`pcq:${q.toUpperCase()}`, 3600_000, async () => {
      const r = await fetch(`https://api.postcodes.io/postcodes/${encodeURIComponent(q)}/autocomplete`, { signal: AbortSignal.timeout(5000) });
      if (!r.ok) return [];
      return (await r.json()).result || [];
    });
    res.json(list || []);
  } catch (err) {
    next(err);
  }
});

export const flightsConfigured = () => Boolean(process.env.AERODATABOX_API_KEY);

/** GET /api/lookup/flight/:number?date=YYYY-MM-DD — scheduled/estimated arrival. */
router.get("/flight/:number", async (req, res, next) => {
  try {
    const number = String(req.params.number || "").toUpperCase().replace(/\s+/g, "");
    if (!/^[A-Z0-9]{2}\d{1,4}[A-Z]?$/.test(number)) return res.status(400).json({ error: "Enter a flight number like BA117" });
    if (!flightsConfigured()) {
      return res.json({ number, tracked: false, message: "Flight tracking is not switched on for this server" });
    }
    const date = /^\d{4}-\d{2}-\d{2}$/.test(req.query.date || "") ? req.query.date : new Date().toISOString().slice(0, 10);
    const data = await cached(`fl:${number}:${date}`, 5 * 60_000, async () => {
      const r = await fetch(`https://aerodatabox.p.rapidapi.com/flights/number/${number}/${date}`, {
        headers: { "X-RapidAPI-Key": process.env.AERODATABOX_API_KEY, "X-RapidAPI-Host": "aerodatabox.p.rapidapi.com" },
        signal: AbortSignal.timeout(8000),
      });
      if (r.status === 404 || r.status === 204) return [];
      if (!r.ok) throw new Error(`Flight lookup failed (${r.status})`);
      return r.json();
    });
    const f = Array.isArray(data) ? data[data.length - 1] : null;
    if (!f) return res.status(404).json({ error: `No ${number} flight found on ${date}` });
    res.json({
      number,
      tracked: true,
      status: f.status,
      from: f.departure?.airport?.name,
      to: f.arrival?.airport?.name,
      terminal: f.arrival?.terminal || null,
      scheduledArrival: f.arrival?.scheduledTime?.utc || null,
      estimatedArrival: f.arrival?.revisedTime?.utc || f.arrival?.predictedTime?.utc || null,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
