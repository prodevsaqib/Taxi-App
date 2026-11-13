import { Ionicons } from '@expo/vector-icons';
import { Redirect, router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Card, Chip, RouteSummary, SectionTitle } from '../components/ui';
import { VEHICLE_CLASSES, getVehicle, type VehicleClassId } from '../data/vehicles';
import { calculateFare, estimateTrip, formatGBP } from '../lib/fare';
import { colors, radius } from '../lib/theme';
import { dayLabel, formatDateTime, startOfDay } from '../lib/time';
import { useBooking } from '../store/BookingContext';
import type { PaymentMethod } from '../store/types';

const PAYMENTS: { id: PaymentMethod; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'card', label: 'Visa •• 4242', icon: 'card' },
  { id: 'cash', label: 'Cash', icon: 'cash' },
  { id: 'account', label: 'Business account', icon: 'briefcase' },
];

function timeSlots(day: Date): number[] {
  const slots: number[] = [];
  const earliest = Date.now() + 30 * 60000; // pre-book at least 30 min ahead
  const start = startOfDay(day).getTime();
  for (let m = 0; m < 24 * 60; m += 15) {
    const t = start + m * 60000;
    if (t >= earliest) slots.push(t);
  }
  return slots;
}

export default function BookScreen() {
  const insets = useSafeAreaInsets();
  const { draft, createBooking } = useBooking();
  const [vehicleId, setVehicleId] = useState<VehicleClassId>('saloon');
  const [mode, setMode] = useState<'now' | 'later'>('now');
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => new Date(Date.now() + i * 86400000)), []);
  const [dayIndex, setDayIndex] = useState(0);
  const slots = useMemo(() => timeSlots(days[dayIndex]), [days, dayIndex]);
  const [slot, setSlot] = useState<number | null>(null);
  const [passengers, setPassengers] = useState(1);
  const [payment, setPayment] = useState<PaymentMethod>('card');
  const [notes, setNotes] = useState('');

  const pickup = draft.pickup;
  const dropoff = draft.dropoff;
  const trip = useMemo(() => (pickup && dropoff ? estimateTrip(pickup, dropoff) : null), [pickup, dropoff]);
  if (!pickup || !dropoff || !trip) return <Redirect href="/" />;

  const vehicle = getVehicle(vehicleId);
  const fare = calculateFare(vehicle, trip, pickup, dropoff);
  const chosenSlot = slot && slots.includes(slot) ? slot : null;
  const canConfirm = mode === 'now' || chosenSlot !== null;

  const confirm = () => {
    const b = createBooking({
      vehicleId,
      passengers: Math.min(passengers, vehicle.seats),
      notes: notes.trim(),
      payment,
      scheduledFor: mode === 'later' ? chosenSlot : null,
    });
    router.replace(`/ride/${b.id}`);
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 140 }}>
        <Card>
          <RouteSummary pickup={pickup.name} dropoff={dropoff.name} />
          <View style={styles.tripRow}>
            <TripStat icon="navigate" value={`${trip.miles} mi`} />
            <TripStat icon="time" value={`~${trip.minutes} min`} />
            {fare.airportFee > 0 && <TripStat icon="airplane" value="Airport" />}
          </View>
        </Card>

        <SectionTitle>Vehicle</SectionTitle>
        {VEHICLE_CLASSES.map((v) => {
          const f = calculateFare(v, trip, pickup, dropoff);
          const on = v.id === vehicleId;
          return (
            <Pressable key={v.id} onPress={() => setVehicleId(v.id)} style={[styles.vehicle, on && styles.vehicleOn]}>
              <View style={[styles.vIcon, on && { backgroundColor: colors.amber }]}>
                <Ionicons name={v.icon} size={24} color={colors.ink} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.vName}>{v.name}</Text>
                <Text style={styles.vDesc}>{v.description}</Text>
                <View style={{ flexDirection: 'row', marginTop: 4 }}>
                  <Ionicons name="person" size={12} color={colors.muted} />
                  <Text style={styles.vMeta}> {v.seats}   </Text>
                  <Ionicons name="briefcase" size={12} color={colors.muted} />
                  <Text style={styles.vMeta}> {v.bags}</Text>
                </View>
              </View>
              <Text style={styles.vPrice}>{formatGBP(f.total)}</Text>
            </Pressable>
          );
        })}

        <SectionTitle>When</SectionTitle>
        <View style={styles.segment}>
          {(['now', 'later'] as const).map((m) => (
            <Pressable key={m} onPress={() => setMode(m)} style={[styles.segBtn, mode === m && styles.segOn]}>
              <Ionicons name={m === 'now' ? 'flash' : 'calendar'} size={16} color={mode === m ? '#fff' : colors.ink} />
              <Text style={[styles.segText, mode === m && { color: '#fff' }]}>{m === 'now' ? 'Now' : 'Schedule'}</Text>
            </Pressable>
          ))}
        </View>
        {mode === 'later' && (
          <View style={{ marginTop: 12 }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {days.map((d, i) => (
                <Chip key={i} label={dayLabel(d)} selected={i === dayIndex} onPress={() => { setDayIndex(i); setSlot(null); }} />
              ))}
            </ScrollView>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }}>
              {slots.map((t) => (
                <Chip
                  key={t}
                  label={new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  selected={t === chosenSlot}
                  onPress={() => setSlot(t)}
                />
              ))}
              {slots.length === 0 && <Text style={{ color: colors.muted }}>No more slots today. Pick another day.</Text>}
            </ScrollView>
            {chosenSlot && <Text style={styles.scheduled}>Pickup {formatDateTime(chosenSlot)}</Text>}
          </View>
        )}

        <SectionTitle>Passengers</SectionTitle>
        <Card style={styles.stepperCard}>
          <Text style={styles.label}>Passengers (max {vehicle.seats})</Text>
          <View style={styles.stepper}>
            <Pressable onPress={() => setPassengers((p) => Math.max(1, p - 1))} style={styles.stepBtn}>
              <Ionicons name="remove" size={18} color={colors.ink} />
            </Pressable>
            <Text style={styles.stepVal}>{Math.min(passengers, vehicle.seats)}</Text>
            <Pressable onPress={() => setPassengers((p) => Math.min(vehicle.seats, p + 1))} style={styles.stepBtn}>
              <Ionicons name="add" size={18} color={colors.ink} />
            </Pressable>
          </View>
        </Card>

        <SectionTitle>Payment</SectionTitle>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {PAYMENTS.map((p) => (
            <Chip key={p.id} label={p.label} icon={p.icon} selected={payment === p.id} onPress={() => setPayment(p.id)} />
          ))}
        </ScrollView>

        <SectionTitle>Note for driver</SectionTitle>
        <TextInput
          value={notes}
          onChangeText={setNotes}
          placeholder="e.g. Terminal 5 arrivals, flight BA117"
          placeholderTextColor={colors.muted}
          style={styles.notes}
          multiline
        />

        <SectionTitle>Fare breakdown</SectionTitle>
        <Card>
          <FareLine label="Base fare" value={fare.base} />
          <FareLine label={`Distance (${trip.miles} mi)`} value={fare.distance} />
          <FareLine label={`Time (~${trip.minutes} min)`} value={fare.time} />
          {fare.airportFee > 0 && <FareLine label="Airport fee" value={fare.airportFee} />}
          <View style={styles.fareDivider} />
          <View style={styles.fareRow}>
            <Text style={styles.fareTotalLabel}>Fixed price</Text>
            <Text style={styles.fareTotal}>{formatGBP(fare.total)}</Text>
          </View>
          <Text style={styles.fareNote}>Minimum fare for {vehicle.name} is {formatGBP(vehicle.minimumFare)}. Price is locked when you book.</Text>
        </Card>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.footerLabel}>{vehicle.name} · {mode === 'now' ? 'Now' : chosenSlot ? formatDateTime(chosenSlot) : 'Pick a time'}</Text>
          <Text style={styles.footerPrice}>{formatGBP(fare.total)}</Text>
        </View>
        <Button title={mode === 'now' ? 'Book now' : 'Schedule ride'} onPress={confirm} disabled={!canConfirm} variant="secondary" style={{ paddingHorizontal: 26 }} />
      </View>
    </View>
  );
}

function TripStat({ icon, value }: { icon: keyof typeof Ionicons.glyphMap; value: string }) {
  return (
    <View style={styles.tripStat}>
      <Ionicons name={icon} size={14} color={colors.muted} />
      <Text style={styles.tripStatText}>{value}</Text>
    </View>
  );
}

function FareLine({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.fareRow}>
      <Text style={styles.fareLabel}>{label}</Text>
      <Text style={styles.fareValue}>{formatGBP(value)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tripRow: { flexDirection: 'row', marginTop: 14, gap: 8 },
  tripStat: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.bg, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  tripStatText: { marginLeft: 6, fontWeight: '600', color: colors.text, fontSize: 13 },
  vehicle: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderRadius: radius.md, padding: 14, marginBottom: 10, borderWidth: 2, borderColor: 'transparent' },
  vehicleOn: { borderColor: colors.ink },
  vIcon: { width: 50, height: 50, borderRadius: 14, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', marginRight: 14 },
  vName: { fontSize: 16, fontWeight: '700', color: colors.text },
  vDesc: { fontSize: 13, color: colors.muted, marginTop: 1 },
  vMeta: { fontSize: 12, color: colors.muted },
  vPrice: { fontSize: 17, fontWeight: '800', color: colors.ink },
  segment: { flexDirection: 'row', backgroundColor: colors.card, borderRadius: radius.md, padding: 4, borderWidth: 1, borderColor: colors.border },
  segBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 11, borderRadius: radius.sm, gap: 6 },
  segOn: { backgroundColor: colors.ink },
  segText: { fontWeight: '700', color: colors.ink },
  scheduled: { marginTop: 10, color: colors.ink, fontWeight: '600' },
  stepperCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12 },
  label: { fontSize: 15, color: colors.text, fontWeight: '500' },
  stepper: { flexDirection: 'row', alignItems: 'center' },
  stepBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  stepVal: { width: 36, textAlign: 'center', fontSize: 17, fontWeight: '700', color: colors.text },
  notes: { backgroundColor: colors.card, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: 14, minHeight: 70, fontSize: 15, color: colors.text, textAlignVertical: 'top' },
  fareRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 },
  fareLabel: { color: colors.muted, fontSize: 14 },
  fareValue: { color: colors.text, fontSize: 14, fontWeight: '500' },
  fareDivider: { height: 1, backgroundColor: colors.border, marginVertical: 8 },
  fareTotalLabel: { fontSize: 16, fontWeight: '700', color: colors.text },
  fareTotal: { fontSize: 18, fontWeight: '800', color: colors.ink },
  fareNote: { marginTop: 8, color: colors.muted, fontSize: 12 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, paddingHorizontal: 16, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border },
  footerLabel: { color: colors.muted, fontSize: 13 },
  footerPrice: { color: colors.ink, fontSize: 22, fontWeight: '800' },
});
