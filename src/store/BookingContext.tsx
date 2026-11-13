import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { assignDriver } from '../data/drivers';
import { DEFAULT_PICKUP, type Place } from '../data/places';
import { getVehicle, type VehicleClassId } from '../data/vehicles';
import { calculateFare, estimateTrip } from '../lib/fare';
import { getRideState } from '../lib/ride';
import type { Booking, Draft, PaymentMethod } from './types';

const STORAGE_KEY = 'kerbside.bookings.v1';

type NewBooking = {
  vehicleId: VehicleClassId;
  passengers: number;
  notes: string;
  payment: PaymentMethod;
  scheduledFor: number | null;
};

type Ctx = {
  draft: Draft;
  setPickup: (p: Place) => void;
  setDropoff: (p: Place | null) => void;
  swapPlaces: () => void;
  bookings: Booking[];
  loaded: boolean;
  createBooking: (b: NewBooking) => Booking;
  cancelBooking: (id: string) => void;
  dispatchNow: (id: string) => void;
  completeBooking: (id: string) => void;
  rateBooking: (id: string, rating: number) => void;
  clearHistory: () => void;
};

const BookingContext = createContext<Ctx | null>(null);

const makeId = () => Math.random().toString(36).slice(2, 10);
const makeRef = () => `KB-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;

/** Bring stored bookings up to date (dispatch due scheduled rides, finish elapsed ones). */
function reconcile(list: Booking[], now: number): Booking[] {
  return list.map((b) => {
    let next = b;
    if (next.status === 'scheduled' && next.scheduledFor && next.scheduledFor <= now) {
      next = { ...next, status: 'active', dispatchedAt: next.scheduledFor };
    }
    if (next.status === 'active' && getRideState(next, now).phase === 'completed') {
      next = { ...next, status: 'completed' };
    }
    return next;
  });
}

export function BookingProvider({ children }: { children: React.ReactNode }) {
  const [draft, setDraft] = useState<Draft>({ pickup: DEFAULT_PICKUP, dropoff: null });
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (raw) setBookings(reconcile(JSON.parse(raw) as Booking[], Date.now()));
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  useEffect(() => {
    if (!loaded) return;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(bookings)).catch(() => {});
  }, [bookings, loaded]);

  const update = useCallback((id: string, fn: (b: Booking) => Booking) => {
    setBookings((list) => list.map((b) => (b.id === id ? fn(b) : b)));
  }, []);

  const createBooking = useCallback(
    (input: NewBooking) => {
      const { pickup, dropoff } = draft;
      if (!pickup || !dropoff) throw new Error('Pickup and drop-off are required');
      const trip = estimateTrip(pickup, dropoff);
      const fare = calculateFare(getVehicle(input.vehicleId), trip, pickup, dropoff);
      const now = Date.now();
      const booking: Booking = {
        id: makeId(),
        reference: makeRef(),
        pickup,
        dropoff,
        ...input,
        createdAt: now,
        trip,
        fare,
        status: input.scheduledFor ? 'scheduled' : 'active',
        dispatchedAt: input.scheduledFor ? undefined : now,
        driver: assignDriver(input.vehicleId),
      };
      setBookings((list) => [booking, ...list]);
      setDraft((d) => ({ ...d, dropoff: null }));
      return booking;
    },
    [draft],
  );

  const value = useMemo<Ctx>(
    () => ({
      draft,
      setPickup: (p) => setDraft((d) => ({ ...d, pickup: p })),
      setDropoff: (p) => setDraft((d) => ({ ...d, dropoff: p })),
      swapPlaces: () => setDraft((d) => (d.dropoff ? { pickup: d.dropoff, dropoff: d.pickup } : d)),
      bookings,
      loaded,
      createBooking,
      cancelBooking: (id) => update(id, (b) => ({ ...b, status: 'cancelled' })),
      dispatchNow: (id) => update(id, (b) => ({ ...b, status: 'active', dispatchedAt: Date.now() })),
      completeBooking: (id) => update(id, (b) => (b.status === 'active' ? { ...b, status: 'completed' } : b)),
      rateBooking: (id, rating) => update(id, (b) => ({ ...b, rating })),
      clearHistory: () =>
        setBookings((list) => list.filter((b) => b.status === 'active' || b.status === 'scheduled')),
    }),
    [draft, bookings, loaded, createBooking, update],
  );

  return <BookingContext.Provider value={value}>{children}</BookingContext.Provider>;
}

export function useBooking() {
  const ctx = useContext(BookingContext);
  if (!ctx) throw new Error('useBooking must be used inside BookingProvider');
  return ctx;
}
