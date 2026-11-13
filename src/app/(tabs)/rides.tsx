import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, SectionList, StyleSheet, Text, View } from 'react-native';

import { Button, RouteSummary, StatusPill } from '../../components/ui';
import { getVehicle } from '../../data/vehicles';
import { formatGBP } from '../../lib/fare';
import { PHASE_LABEL, getRideState } from '../../lib/ride';
import { colors, radius, shadow } from '../../lib/theme';
import { formatDateTime } from '../../lib/time';
import { useBooking } from '../../store/BookingContext';
import type { Booking } from '../../store/types';

export default function RidesScreen() {
  const { bookings, loaded } = useBooking();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 3000);
    return () => clearInterval(t);
  }, []);

  const sections = useMemo(() => {
    const live = bookings.filter((b) => b.status === 'active');
    const upcoming = bookings
      .filter((b) => b.status === 'scheduled')
      .sort((a, b) => (a.scheduledFor ?? 0) - (b.scheduledFor ?? 0));
    const past = bookings.filter((b) => b.status === 'completed' || b.status === 'cancelled');
    return [
      { title: 'Live now', data: live },
      { title: 'Upcoming', data: upcoming },
      { title: 'Past rides', data: past },
    ].filter((s) => s.data.length);
  }, [bookings]);

  if (loaded && bookings.length === 0) {
    return (
      <View style={styles.empty}>
        <View style={styles.emptyIcon}>
          <Ionicons name="car-outline" size={36} color={colors.ink} />
        </View>
        <Text style={styles.emptyTitle}>No rides yet</Text>
        <Text style={styles.emptySub}>Your upcoming and past bookings will appear here.</Text>
        <Button title="Book a ride" onPress={() => router.navigate('/')} style={{ marginTop: 20, alignSelf: 'stretch' }} />
      </View>
    );
  }

  return (
    <SectionList
      sections={sections}
      keyExtractor={(b) => b.id}
      contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
      stickySectionHeadersEnabled={false}
      renderSectionHeader={({ section }) => <Text style={styles.section}>{section.title}</Text>}
      renderItem={({ item }) => <RideRow booking={item} now={now} />}
    />
  );
}

function RideRow({ booking, now }: { booking: Booking; now: number }) {
  const state = getRideState(booking, now);
  const tone =
    booking.status === 'active' ? 'live' : booking.status === 'scheduled' ? 'upcoming' : booking.status === 'cancelled' ? 'cancelled' : 'done';
  const when = booking.scheduledFor ?? booking.createdAt;
  return (
    <Pressable style={({ pressed }) => [styles.row, pressed && { opacity: 0.85 }]} onPress={() => router.push(`/ride/${booking.id}`)}>
      <View style={styles.rowTop}>
        <Text style={styles.when}>{formatDateTime(when)}</Text>
        <StatusPill label={PHASE_LABEL[state.phase]} tone={tone} />
      </View>
      <RouteSummary pickup={booking.pickup.name} dropoff={booking.dropoff.name} />
      <View style={styles.rowBottom}>
        <Text style={styles.meta}>
          {getVehicle(booking.vehicleId).name} · {booking.reference}
        </Text>
        <Text style={styles.price}>{booking.status === 'cancelled' ? '£0.00' : formatGBP(booking.fare.total)}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { fontSize: 13, fontWeight: '700', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 10, marginTop: 12 },
  row: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 16, marginBottom: 12, ...shadow },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  when: { fontSize: 15, fontWeight: '700', color: colors.text },
  rowBottom: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border },
  meta: { color: colors.muted, fontSize: 13 },
  price: { color: colors.ink, fontWeight: '800', fontSize: 15 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  emptyIcon: { width: 80, height: 80, borderRadius: 40, backgroundColor: colors.amberSoft, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontSize: 20, fontWeight: '800', color: colors.ink, marginTop: 16 },
  emptySub: { color: colors.muted, textAlign: 'center', marginTop: 6 },
});
