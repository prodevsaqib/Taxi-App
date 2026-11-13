import type { Booking } from '../store/types';

// Demo dispatch timeline (seconds after the ride is dispatched).
// A real app would receive these updates from the backend / driver app.
export const TIMELINE = {
  searching: 5,
  enRoute: 30,
  arrived: 10,
  onTrip: 40,
};

export type RidePhase = 'scheduled' | 'searching' | 'enRoute' | 'arrived' | 'onTrip' | 'completed' | 'cancelled';

export type RideState = {
  phase: RidePhase;
  /** 0..1 progress within the current moving phase (enRoute / onTrip). */
  progress: number;
  /** Rough minutes remaining in the current phase, scaled to the real trip length for display. */
  etaMinutes: number;
};

export function getRideState(b: Booking, now: number): RideState {
  if (b.status === 'cancelled') return { phase: 'cancelled', progress: 0, etaMinutes: 0 };
  if (b.status === 'completed') return { phase: 'completed', progress: 1, etaMinutes: 0 };
  if (b.status === 'scheduled' || !b.dispatchedAt) return { phase: 'scheduled', progress: 0, etaMinutes: 0 };

  let t = (now - b.dispatchedAt) / 1000;
  const { searching, enRoute, arrived, onTrip } = TIMELINE;
  const pickupEta = 6; // displayed minutes for the driver to reach the pickup
  if (t < searching) return { phase: 'searching', progress: t / searching, etaMinutes: pickupEta };
  t -= searching;
  if (t < enRoute) {
    const p = t / enRoute;
    return { phase: 'enRoute', progress: p, etaMinutes: Math.max(1, Math.ceil(pickupEta * (1 - p))) };
  }
  t -= enRoute;
  if (t < arrived) return { phase: 'arrived', progress: 1, etaMinutes: 0 };
  t -= arrived;
  if (t < onTrip) {
    const p = t / onTrip;
    return { phase: 'onTrip', progress: p, etaMinutes: Math.max(1, Math.ceil(b.trip.minutes * (1 - p))) };
  }
  return { phase: 'completed', progress: 1, etaMinutes: 0 };
}

export const PHASE_LABEL: Record<RidePhase, string> = {
  scheduled: 'Scheduled',
  searching: 'Finding your driver',
  enRoute: 'Driver on the way',
  arrived: 'Driver has arrived',
  onTrip: 'On your way',
  completed: 'Completed',
  cancelled: 'Cancelled',
};
