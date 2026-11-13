import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Card, SectionTitle } from '../../components/ui';
import { formatGBP } from '../../lib/fare';
import { colors } from '../../lib/theme';
import { useBooking } from '../../store/BookingContext';

export default function AccountScreen() {
  const { bookings, clearHistory } = useBooking();
  const done = bookings.filter((b) => b.status === 'completed');
  const spent = done.reduce((s, b) => s + b.fare.total, 0);
  const miles = done.reduce((s, b) => s + b.trip.miles, 0);

  const onClear = () => {
    const run = () => clearHistory();
    if (Platform.OS === 'web') {
      // eslint-disable-next-line no-alert
      if (globalThis.confirm?.('Clear past rides?')) run();
    } else {
      Alert.alert('Clear past rides?', 'Completed and cancelled rides will be removed from this device.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Clear', style: 'destructive', onPress: run },
      ]);
    }
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
      <Card style={styles.profile}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>G</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>Guest rider</Text>
          <Text style={styles.muted}>Sign-in coming soon</Text>
        </View>
      </Card>

      <View style={styles.stats}>
        <Stat label="Rides" value={String(done.length)} />
        <Stat label="Miles" value={miles.toFixed(0)} />
        <Stat label="Spent" value={formatGBP(spent)} />
      </View>

      <SectionTitle>Saved places</SectionTitle>
      <Card style={{ paddingVertical: 4 }}>
        <Row icon="home" label="Home" value="Add" />
        <Row icon="briefcase" label="Work" value="Add" />
      </Card>

      <SectionTitle>Payment</SectionTitle>
      <Card style={{ paddingVertical: 4 }}>
        <Row icon="card" label="Visa •• 4242" value="Default" />
        <Row icon="cash" label="Cash" />
        <Row icon="business" label="Business account" />
      </Card>

      <SectionTitle>More</SectionTitle>
      <Card style={{ paddingVertical: 4 }}>
        <Row icon="help-buoy" label="Help & support" />
        <Row icon="document-text" label="Terms & privacy" />
        <Row icon="trash" label="Clear past rides" danger onPress={onClear} />
      </Card>
      <Text style={[styles.muted, { textAlign: 'center', marginTop: 24 }]}>Kerbside v1.0.0 · demo build</Text>
    </ScrollView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.muted}>{label}</Text>
    </Card>
  );
}

function Row({ icon, label, value, danger, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; value?: string; danger?: boolean; onPress?: () => void }) {
  return (
    <Pressable style={styles.row} onPress={onPress}>
      <Ionicons name={icon} size={20} color={danger ? colors.danger : colors.ink} style={{ marginRight: 14 }} />
      <Text style={[styles.rowLabel, danger && { color: colors.danger }]}>{label}</Text>
      {value && <Text style={styles.muted}>{value}</Text>}
      <Ionicons name="chevron-forward" size={16} color={colors.muted} style={{ marginLeft: 6 }} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  profile: { flexDirection: 'row', alignItems: 'center' },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center', marginRight: 14 },
  avatarText: { color: colors.amber, fontWeight: '800', fontSize: 22 },
  name: { fontSize: 18, fontWeight: '800', color: colors.text },
  muted: { color: colors.muted, fontSize: 13 },
  stats: { flexDirection: 'row', gap: 10, marginTop: 12 },
  stat: { flex: 1, alignItems: 'center', paddingVertical: 14 },
  statValue: { fontSize: 18, fontWeight: '800', color: colors.ink },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14 },
  rowLabel: { flex: 1, fontSize: 15, color: colors.text, fontWeight: '500' },
});
