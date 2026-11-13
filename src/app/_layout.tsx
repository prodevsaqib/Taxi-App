import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';

import { colors } from '../lib/theme';
import { BookingProvider } from '../store/BookingContext';

export default function RootLayout() {
  return (
    <BookingProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerTintColor: colors.ink,
          headerTitleStyle: { fontWeight: '700' },
          headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.bg },
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="search" options={{ title: 'Search location', presentation: 'modal' }} />
        <Stack.Screen name="book" options={{ title: 'Choose your ride' }} />
        <Stack.Screen name="ride/[id]" options={{ title: 'Your ride' }} />
      </Stack>
    </BookingProvider>
  );
}
