import type { Place } from '../data/places';
import type { VehicleClass } from '../data/vehicles';

const ROAD_FACTOR = 1.35; // straight-line distance → realistic road distance
const AVG_MPH_CITY = 14;
const AVG_MPH_MOTORWAY = 32;
const AIRPORT_FEE = 5;

export function haversineMiles(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 3958.8;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export type TripEstimate = { miles: number; minutes: number };

export function estimateTrip(pickup: Place, dropoff: Place): TripEstimate {
  const miles = Math.max(0.5, haversineMiles(pickup, dropoff) * ROAD_FACTOR);
  // Longer trips get faster average speeds (more A-roads / motorway).
  const mph = miles > 10 ? AVG_MPH_MOTORWAY : AVG_MPH_CITY + (AVG_MPH_MOTORWAY - AVG_MPH_CITY) * (miles / 10);
  const minutes = Math.max(4, Math.round((miles / mph) * 60));
  return { miles: Math.round(miles * 10) / 10, minutes };
}

export type FareBreakdown = {
  base: number;
  distance: number;
  time: number;
  airportFee: number;
  total: number;
};

export function calculateFare(vehicle: VehicleClass, trip: TripEstimate, pickup: Place, dropoff: Place): FareBreakdown {
  const base = vehicle.baseFare;
  const distance = vehicle.perMile * trip.miles;
  const time = vehicle.perMinute * trip.minutes;
  const airportFee = pickup.kind === 'airport' || dropoff.kind === 'airport' ? AIRPORT_FEE : 0;
  const subtotal = base + distance + time + airportFee;
  const total = Math.max(vehicle.minimumFare, Math.round(subtotal * 2) / 2);
  return { base, distance, time, airportFee, total };
}

export const formatGBP = (n: number) => `£${n.toFixed(2)}`;
