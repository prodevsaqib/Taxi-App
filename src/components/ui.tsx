import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { colors, radius, shadow } from '../lib/theme';

export function Button({
  title,
  onPress,
  variant = 'primary',
  disabled,
  loading,
  icon,
  style,
}: {
  title: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  disabled?: boolean;
  loading?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  style?: ViewStyle;
}) {
  const bg = { primary: colors.ink, secondary: colors.amber, ghost: 'transparent', danger: 'transparent' }[variant];
  const fg = { primary: '#fff', secondary: colors.ink, ghost: colors.ink, danger: colors.danger }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.btn,
        { backgroundColor: bg, opacity: disabled ? 0.4 : pressed ? 0.85 : 1 },
        (variant === 'ghost' || variant === 'danger') && { borderWidth: 1, borderColor: variant === 'danger' ? colors.danger : colors.border },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon && <Ionicons name={icon} size={18} color={fg} style={{ marginRight: 8 }} />}
          <Text style={[styles.btnText, { color: fg }]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle | ViewStyle[] }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return <Text style={styles.section}>{children}</Text>;
}

export function Chip({ label, selected, onPress, icon }: { label: string; selected?: boolean; onPress?: () => void; icon?: keyof typeof Ionicons.glyphMap }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, selected && styles.chipOn]}>
      {icon && <Ionicons name={icon} size={14} color={selected ? '#fff' : colors.ink} style={{ marginRight: 6 }} />}
      <Text style={[styles.chipText, selected && { color: '#fff' }]}>{label}</Text>
    </Pressable>
  );
}

export function StatusPill({ label, tone }: { label: string; tone: 'live' | 'upcoming' | 'done' | 'cancelled' }) {
  const map = {
    live: { bg: '#E3F6EE', fg: colors.success },
    upcoming: { bg: colors.amberSoft, fg: '#9A6200' },
    done: { bg: '#EEF1F5', fg: colors.muted },
    cancelled: { bg: '#FBE9E9', fg: colors.danger },
  }[tone];
  return (
    <View style={[styles.pill, { backgroundColor: map.bg }]}>
      <Text style={[styles.pillText, { color: map.fg }]}>{label}</Text>
    </View>
  );
}

export function RouteSummary({ pickup, dropoff }: { pickup: string; dropoff: string }) {
  return (
    <View style={{ flexDirection: 'row' }}>
      <View style={{ alignItems: 'center', marginRight: 12, paddingTop: 5 }}>
        <View style={[styles.dot, { backgroundColor: colors.pickup }]} />
        <View style={styles.connector} />
        <View style={[styles.dot, { backgroundColor: colors.dropoff, borderRadius: 2 }]} />
      </View>
      <View style={{ flex: 1, justifyContent: 'space-between', gap: 14 }}>
        <Text style={styles.routeText} numberOfLines={1}>{pickup}</Text>
        <Text style={styles.routeText} numberOfLines={1}>{dropoff}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  btn: { height: 54, borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  btnText: { fontSize: 16, fontWeight: '700' },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 16, ...shadow },
  section: { fontSize: 13, fontWeight: '700', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 10, marginTop: 20 },
  chip: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, marginRight: 8 },
  chipOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: { fontSize: 14, fontWeight: '600', color: colors.ink },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, alignSelf: 'flex-start' },
  pillText: { fontSize: 12, fontWeight: '700' },
  dot: { width: 10, height: 10, borderRadius: 5 },
  connector: { width: 2, flex: 1, minHeight: 16, backgroundColor: colors.border, marginVertical: 3 },
  routeText: { fontSize: 15, color: colors.text, fontWeight: '500' },
});
