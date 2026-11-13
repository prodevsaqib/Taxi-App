import type { Driver } from '../data/drivers';
import type { Place } from '../data/places';
import type { VehicleClassId } from '../data/vehicles';
import type { FareBreakdown, TripEstimate } from '../lib/fare';

export type PaymentMethod = 'card' | 'cash' | 'account';

export type Booking = {
  id: string;
  reference: string;
  pickup: Place;
  dropoff: Place;
  vehicleId: VehicleClassId;
  passengers: number;
  notes: string;
  payment: PaymentMethod;
  /** null = ASAP */
  scheduledFor: number | null;
  createdAt: number;
  dispatchedAt?: number;
  trip: TripEstimate;
  fare: FareBreakdown;
  status: 'scheduled' | 'active' | 'completed' | 'cancelled';
  driver: Driver;
  rating?: number;
};

export type Draft = {
  pickup: Place | null;
  dropoff: Place | null;
};
