import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import CityMap from '../../components/CityMap';
import { Button, Chip } from '../../components/ui';
import { PLACES } from '../../data/places';
import { buildRoute } from '../../lib/geo';
import { PHASE_LABEL, getRideState } from '../../lib/ride';
import { colors, radius, shadow } from '../../lib/theme';
import { useBooking } from '../../store/BookingContext';

const QUICK = ['lhr', 'lgw', 'kgx', 'cnw', 'shd'];

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { draft, setDropoff, swapPlaces, bookings } = useBooking();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 2000);
    return () => clearInterval(t);
  }, []);

  const active = bookings.find((b) => b.status === 'active' && getRideState(b, now).phase !== 'completed');
  const route = draft.pickup && draft.dropoff ? buildRoute(draft.pickup, draft.dropoff) : undefined;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  return (
    <View style={styles.screen}>
      <CityMap pickup={draft.pickup} dropoff={draft.dropoff} activeRoute={route} height="52%" />

      <View style={[styles.brandBar, { top: insets.top + 10 }]}>
        <View style={styles.logo}>
          <Ionicons name="car-sport" size={16} color={colors.ink} />
        </View>
        <Text style={styles.brand}>Kerbside</Text>
      </View>

      <View style={styles.sheet}>
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 28 }} showsVerticalScrollIndicator={false}>
          {active && (
            <Pressable style={styles.activeBanner} onPress={() => router.push(`/ride/${active.id}`)}>
              <View style={styles.liveDot} />
              <View style={{ flex: 1 }}>
                <Text style={styles.activeTitle}>{PHASE_LABEL[getRideState(active, now).phase]}</Text>
                <Text style={styles.activeSub} numberOfLines={1}>
                  {active.driver.car} · {active.driver.plate}
                </Text>
              </View>
              <Text style={styles.activeLink}>Track</Text>
              <Ionicons name="chevron-forward" size={18} color="#fff" />
            </Pressable>
          )}

          <Text style={styles.greeting}>{greeting}</Text>
          <Text style={styles.title}>Where are you heading?</Text>

          <View style={styles.inputs}>
            <View style={{ flex: 1 }}>
              <Pressable style={styles.field} onPress={() => router.push('/search?field=pickup')}>
                <View style={[styles.dot, { backgroundColor: colors.pickup }]} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>Pickup</Text>
                  <Text style={styles.fieldValue} numberOfLines={1}>
                    {draft.pickup?.name ?? 'Choose pickup'}
                  </Text>
                </View>
              </Pressable>
              <View style={styles.divider} />
              <Pressable style={styles.field} onPress={() => router.push('/search?field=dropoff')}>
                <View style={[styles.dot, { backgroundColor: colors.dropoff, borderRadius: 2 }]} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>Drop-off</Text>
                  <Text style={[styles.fieldValue, !draft.dropoff && { color: colors.muted }]} numberOfLines={1}>
                    {draft.dropoff?.name ?? 'Where to?'}
                  </Text>
                </View>
              </Pressable>
            </View>
            <Pressable style={styles.swap} onPress={swapPlaces} accessibilityLabel="Swap pickup and drop-off">
              <Ionicons name="swap-vertical" size={20} color={colors.ink} />
            </Pressable>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 14 }}>
            {QUICK.map((id) => {
              const p = PLACES.find((x) => x.id === id)!;
              return (
                <Chip
                  key={id}
                  label={p.name.replace(' Airport', '')}
                  icon={p.kind === 'airport' ? 'airplane' : p.kind === 'station' ? 'train' : 'location'}
                  selected={draft.dropoff?.id === id}
                  onPress={() => setDropoff(p)}
                />
              );
            })}
          </ScrollView>

          <Button
            title={draft.dropoff ? 'See prices' : 'Choose a destination'}
            icon="arrow-forward"
            disabled={!draft.pickup || !draft.dropoff}
            onPress={() => router.push('/book')}
            style={{ marginTop: 18 }}
          />

          <View style={styles.perks}>
            <Perk icon="shield-checkmark" text="Licensed, vetted drivers" />
            <Perk icon="pricetag" text="Fixed price, agreed upfront" />
            <Perk icon="calendar" text="Book now or up to 7 days ahead" />
          </View>
        </ScrollView>
      </View>
    </View>
  );
}

function Perk({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10 }}>
      <Ionicons name={icon} size={16} color={colors.amber} style={{ marginRight: 10 }} />
      <Text style={{ color: colors.muted, fontSize: 14 }}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  brandBar: { position: 'absolute', left: 16, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.ink, paddingVertical: 8, paddingLeft: 8, paddingRight: 14, borderRadius: 999, ...shadow },
  logo: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.amber, alignItems: 'center', justifyContent: 'center', marginRight: 8 },
  brand: { color: '#fff', fontWeight: '800', fontSize: 16, letterSpacing: 0.3 },
  sheet: { flex: 1, marginTop: -24, backgroundColor: colors.bg, borderTopLeftRadius: 26, borderTopRightRadius: 26, ...shadow },
  greeting: { color: colors.muted, fontSize: 14, fontWeight: '600' },
  title: { color: colors.ink, fontSize: 24, fontWeight: '800', marginTop: 2, marginBottom: 14 },
  inputs: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderRadius: radius.lg, paddingHorizontal: 14, ...shadow },
  field: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
  fieldLabel: { fontSize: 12, color: colors.muted, fontWeight: '600' },
  fieldValue: { fontSize: 16, color: colors.text, fontWeight: '600', marginTop: 1 },
  dot: { width: 10, height: 10, borderRadius: 5, marginRight: 12 },
  divider: { height: 1, backgroundColor: colors.border, marginLeft: 22 },
  swap: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', marginLeft: 10 },
  activeBanner: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.ink, borderRadius: radius.md, padding: 14, marginBottom: 18 },
  liveDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.amber, marginRight: 12 },
  activeTitle: { color: '#fff', fontWeight: '700', fontSize: 15 },
  activeSub: { color: '#B8C2D1', fontSize: 13, marginTop: 2 },
  activeLink: { color: colors.amber, fontWeight: '700', marginRight: 2 },
  perks: { marginTop: 18 },
});
