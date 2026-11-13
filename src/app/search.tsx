import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { searchPlaces, type Place } from '../data/places';
import { colors, radius } from '../lib/theme';
import { useBooking } from '../store/BookingContext';

const ICON: Record<NonNullable<Place['kind']>, keyof typeof Ionicons.glyphMap> = {
  airport: 'airplane',
  station: 'train',
  landmark: 'business',
  area: 'location',
};

export default function SearchScreen() {
  const { field } = useLocalSearchParams<{ field?: string }>();
  const isPickup = field === 'pickup';
  const { setPickup, setDropoff, draft } = useBooking();
  const [q, setQ] = useState('');
  const results = useMemo(() => searchPlaces(q), [q]);

  const choose = (p: Place) => {
    if (isPickup) setPickup(p);
    else setDropoff(p);
    router.back();
  };

  return (
    <View style={styles.screen}>
      <View style={styles.searchBox}>
        <Ionicons name="search" size={18} color={colors.muted} />
        <TextInput
          autoFocus
          value={q}
          onChangeText={setQ}
          placeholder={isPickup ? 'Search pickup location' : 'Search destination'}
          placeholderTextColor={colors.muted}
          style={styles.input}
          returnKeyType="search"
        />
        {q.length > 0 && (
          <Pressable onPress={() => setQ('')} hitSlop={10}>
            <Ionicons name="close-circle" size={18} color={colors.muted} />
          </Pressable>
        )}
      </View>
      <FlatList
        data={results}
        keyExtractor={(p) => p.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 40 }}
        ListEmptyComponent={<Text style={styles.empty}>No matching places. Try an airport, station or area.</Text>}
        renderItem={({ item }) => {
          const current = (isPickup ? draft.pickup : draft.dropoff)?.id === item.id;
          return (
            <Pressable style={({ pressed }) => [styles.row, pressed && { backgroundColor: '#EEF1F5' }]} onPress={() => choose(item)}>
              <View style={styles.icon}>
                <Ionicons name={ICON[item.kind ?? 'area']} size={18} color={colors.ink} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{item.name}</Text>
                <Text style={styles.addr}>{item.address}</Text>
              </View>
              {current && <Ionicons name="checkmark-circle" size={20} color={colors.success} />}
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  searchBox: { flexDirection: 'row', alignItems: 'center', margin: 16, paddingHorizontal: 14, height: 50, backgroundColor: colors.card, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  input: { flex: 1, fontSize: 16, marginHorizontal: 10, color: colors.text },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12 },
  icon: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#E8ECF2', alignItems: 'center', justifyContent: 'center', marginRight: 14 },
  name: { fontSize: 16, fontWeight: '600', color: colors.text },
  addr: { fontSize: 13, color: colors.muted, marginTop: 2 },
  empty: { textAlign: 'center', color: colors.muted, marginTop: 40, paddingHorizontal: 30 },
});
