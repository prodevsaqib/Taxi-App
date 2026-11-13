import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import CityMap from '../../components/CityMap';
import { Button, Card, RouteSummary, SectionTitle } from '../../components/ui';
import { getVehicle } from '../../data/vehicles';
import { formatGBP } from '../../lib/fare';
import { buildRoute, driverStart, pointAlong, routeUntil } from '../../lib/geo';
import { PHASE_LABEL, getRideState, type RidePhase } from '../../lib/ride';
import { colors, radius } from '../../lib/theme';
import { formatDateTime } from '../../lib/time';
import { useBooking } from '../../store/BookingContext';

const STEPS: { phase: RidePhase; label: string }[] = [
  { phase: 'searching', label: 'Driver assigned' },
  { phase: 'enRoute', label: 'On the way to you' },
  { phase: 'arrived', label: 'Arrived at pickup' },
  { phase: 'onTrip', label: 'On trip' },
  { phase: 'completed', label: 'Arrived' },
];
const ORDER: RidePhase[] = ['searching', 'enRoute', 'arrived', 'onTrip', 'completed'];

function confirmAction(title: string, message: string, onYes: () => void) {
  if (Platform.OS === 'web') {
    // eslint-disable-next-line no-alert
    if (globalThis.confirm?.(`${title}\n\n${message}`)) onYes();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Keep ride', style: 'cancel' },
    { text: 'Cancel ride', style: 'destructive', onPress: onYes },
  ]);
}

export default function RideScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { bookings, cancelBooking, completeBooking, dispatchNow, rateBooking } = useBooking();
  const booking = bookings.find((b) => b.id === id);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 400);
    return () => clearInterval(t);
  }, []);

  const state = booking ? getRideState(booking, now) : null;

  useEffect(() => {
    if (booking && booking.status === 'active' && state?.phase === 'completed') completeBooking(booking.id);
  }, [booking, state?.phase, completeBooking]);

  const routes = useMemo(() => {
    if (!booking) return null;
    const start = driverStart(booking.pickup);
    return { approach: buildRoute(start, booking.pickup), trip: buildRoute(booking.pickup, booking.dropoff), start };
  }, [booking]);

  if (!booking || !state || !routes) {
    return (
      <View style={styles.center}>
        <Text style={{ color: colors.muted }}>Ride not found.</Text>
        <Button title="Back to booking" onPress={() => router.replace('/')} style={{ marginTop: 16 }} />
      </View>
    );
  }

  const { phase, progress, etaMinutes } = state;
  const vehicle = getVehicle(booking.vehicleId);
  const showDriver = phase !== 'scheduled' && phase !== 'searching' && phase !== 'cancelled';

  // Map content per phase
  let car: { point: { lat: number; lng: number }; heading: number } | null = null;
  let route = routes.trip;
  let active = routes.trip;
  let focus: { lat: number; lng: number }[] | undefined;
  if (phase === 'enRoute') {
    car = pointAlong(routes.approach, progress);
    route = routes.approach;
    active = routeUntil(routes.approach, progress);
    focus = [routes.start, booking.pickup];
  } else if (phase === 'arrived') {
    car = { point: booking.pickup, heading: 0 };
    route = routes.approach;
    active = routes.approach;
    focus = [routes.start, booking.pickup];
  } else if (phase === 'onTrip') {
    car = pointAlong(routes.trip, progress);
    active = routeUntil(routes.trip, progress);
  } else if (phase === 'completed') {
    car = { point: booking.dropoff, heading: 0 };
  } else if (phase === 'searching') {
    active = [];
  }

  const headline =
    phase === 'enRoute' ? `Arriving in ${etaMinutes} min` :
    phase === 'onTrip' ? `${etaMinutes} min to destination` :
    phase === 'scheduled' && booking.scheduledFor ? formatDateTime(booking.scheduledFor) :
    phase === 'completed' ? "You've arrived" : PHASE_LABEL[phase];

  const canCancel = phase === 'scheduled' || phase === 'searching' || phase === 'enRoute' || phase === 'arrived';
  const stepIndex = ORDER.indexOf(phase);

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
      <CityMap pickup={booking.pickup} dropoff={booking.dropoff} route={route} activeRoute={active} car={car} focus={focus} height={300} />

      <View style={{ padding: 16, marginTop: -30 }}>
        <Card>
          <Text style={styles.phase}>{PHASE_LABEL[phase]}</Text>
          <Text style={styles.headline}>{headline}</Text>
          {phase === 'searching' && <Text style={styles.sub}>Matching you with the nearest {vehicle.name.toLowerCase()} driver…</Text>}
          {phase === 'arrived' && <Text style={styles.sub}>Your driver is waiting at {booking.pickup.name}. Free waiting time: 5 min.</Text>}
          {phase === 'scheduled' && <Text style={styles.sub}>We'll assign a driver before your pickup and notify you.</Text>}
          {phase === 'cancelled' && <Text style={styles.sub}>This booking was cancelled. You have not been charged.</Text>}

          {stepIndex >= 0 && (
            <View style={styles.steps}>
              {STEPS.map((s, i) => (
                <View key={s.phase} style={styles.step}>
                  <View style={[styles.stepDot, i <= stepIndex && { backgroundColor: colors.amber, borderColor: colors.amber }]} />
                  {i < STEPS.length - 1 && <View style={[styles.stepLine, i < stepIndex && { backgroundColor: colors.amber }]} />}
                </View>
              ))}
            </View>
          )}
          {stepIndex >= 0 && <Text style={styles.stepLabel}>{STEPS[stepIndex].label}</Text>}
        </Card>

        {showDriver && (
          <Card style={{ marginTop: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{booking.driver.name[0]}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.driverName}>{booking.driver.name}</Text>
                <Text style={styles.sub}>
                  <Ionicons name="star" size={12} color={colors.amber} /> {booking.driver.rating.toFixed(2)} · {booking.driver.trips.toLocaleString()} trips
                </Text>
              </View>
              <View style={styles.plate}>
                <Text style={styles.plateText}>{booking.driver.plate}</Text>
              </View>
            </View>
            <Text style={[styles.sub, { marginTop: 10 }]}>{booking.driver.colour} {booking.driver.car}</Text>
            {phase !== 'completed' && (
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                <Button title="Call" icon="call" variant="ghost" style={{ flex: 1, height: 46 }} onPress={() => Linking.openURL(`tel:${booking.driver.phone}`).catch(() => {})} />
                <Button title="Message" icon="chatbubble" variant="ghost" style={{ flex: 1, height: 46 }} onPress={() => Linking.openURL(`sms:${booking.driver.phone}`).catch(() => {})} />
              </View>
            )}
          </Card>
        )}

        {phase === 'completed' && (
          <Card style={{ marginTop: 12, alignItems: 'center' }}>
            <Text style={styles.driverName}>{booking.rating ? 'Thanks for your rating!' : `Rate your ride with ${booking.driver.name}`}</Text>
            <View style={{ flexDirection: 'row', marginTop: 10 }}>
              {[1, 2, 3, 4, 5].map((n) => (
                <Pressable key={n} onPress={() => rateBooking(booking.id, n)} hitSlop={6} style={{ marginHorizontal: 4 }}>
                  <Ionicons name={(booking.rating ?? 0) >= n ? 'star' : 'star-outline'} size={32} color={colors.amber} />
                </Pressable>
              ))}
            </View>
          </Card>
        )}

        <SectionTitle>Trip details</SectionTitle>
        <Card>
          <RouteSummary pickup={booking.pickup.name} dropoff={booking.dropoff.name} />
          <View style={styles.divider} />
          <Detail label="Booking ref" value={booking.reference} />
          <Detail label="Pickup time" value={booking.scheduledFor ? formatDateTime(booking.scheduledFor) : `ASAP (booked ${formatDateTime(booking.createdAt)})`} />
          <Detail label="Vehicle" value={vehicle.name} />
          <Detail label="Passengers" value={String(booking.passengers)} />
          <Detail label="Distance" value={`${booking.trip.miles} mi · ~${booking.trip.minutes} min`} />
          <Detail label="Payment" value={booking.payment === 'card' ? 'Visa •• 4242' : booking.payment === 'cash' ? 'Cash' : 'Business account'} />
          {booking.notes ? <Detail label="Note" value={booking.notes} /> : null}
          <View style={styles.divider} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={styles.totalLabel}>{phase === 'completed' ? 'Total charged' : 'Fixed price'}</Text>
            <Text style={styles.total}>{phase === 'cancelled' ? '£0.00' : formatGBP(booking.fare.total)}</Text>
          </View>
        </Card>

        {phase === 'scheduled' && (
          <Button title="Dispatch now (demo)" icon="flash" variant="secondary" style={{ marginTop: 16 }} onPress={() => dispatchNow(booking.id)} />
        )}
        {canCancel && (
          <Button
            title="Cancel ride"
            variant="danger"
            style={{ marginTop: 12 }}
            onPress={() => confirmAction('Cancel this ride?', 'Free cancellation before the driver arrives.', () => cancelBooking(booking.id))}
          />
        )}
        {(phase === 'completed' || phase === 'cancelled') && (
          <Button title="Book another ride" icon="car" style={{ marginTop: 16 }} onPress={() => router.replace('/')} />
        )}
      </View>
    </ScrollView>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detail}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  phase: { color: colors.muted, fontWeight: '700', fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.8 },
  headline: { color: colors.ink, fontSize: 24, fontWeight: '800', marginTop: 4 },
  sub: { color: colors.muted, fontSize: 14, marginTop: 4 },
  steps: { flexDirection: 'row', alignItems: 'center', marginTop: 18 },
  step: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  stepDot: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: colors.border, backgroundColor: '#fff' },
  stepLine: { flex: 1, height: 3, backgroundColor: colors.border, marginHorizontal: 4, borderRadius: 2 },
  stepLabel: { marginTop: 8, color: colors.text, fontWeight: '600' },
  avatar: { width: 50, height: 50, borderRadius: 25, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  avatarText: { color: colors.amber, fontSize: 20, fontWeight: '800' },
  driverName: { fontSize: 17, fontWeight: '700', color: colors.text },
  plate: { backgroundColor: '#FFD43B', borderRadius: 6, paddingHorizontal: 10, paddingVertical: 6, borderWidth: 1, borderColor: '#111' },
  plateText: { fontWeight: '800', letterSpacing: 1, color: '#111' },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: 12 },
  detail: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5, gap: 16 },
  detailLabel: { color: colors.muted, fontSize: 14 },
  detailValue: { color: colors.text, fontSize: 14, fontWeight: '500', flexShrink: 1, textAlign: 'right' },
  totalLabel: { fontSize: 16, fontWeight: '700', color: colors.text },
  total: { fontSize: 18, fontWeight: '800', color: colors.ink },
});
