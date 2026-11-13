# Kerbside — taxi & chauffeur booking app

An original ride-booking app for Android (also runs on iOS and web), built with
**React Native + Expo (SDK 58) + Expo Router + TypeScript**.

## Features

- **Book a ride** — pick pickup and drop-off from a searchable list of London places (airports, stations, landmarks), swap them, or tap a quick destination.
- **Fixed-price fare estimate** — distance and time based, per vehicle class, with minimum fares and an airport fee. Full breakdown before you book.
- **Vehicle classes** — Saloon, Electric, Executive, Estate, People Carrier (seats/luggage shown).
- **Book now or schedule** — up to 7 days ahead in 15-minute slots (min. 30 min notice).
- **Passengers, payment method** (card / cash / business account) and **notes for the driver**.
- **Live ride tracking** — driver assignment, car moving on the map, ETA, status timeline, driver card with plate, call and message buttons, cancellation.
- **Ride history** — Live / Upcoming / Past sections, booking reference, price, rating after the trip.
- **Account** — ride stats, payment methods, saved places, clear history.
- Bookings persist on the device (AsyncStorage).

### What is simulated (demo mode)

There is no backend yet, so these parts are mocked and clearly isolated:

| Area | Where | Replace with |
|---|---|---|
| Place search | `src/data/places.ts` | Google Places / Mapbox geocoding |
| Map | `src/components/CityMap.tsx` (SVG, no API key) | `react-native-maps` + Google Maps key |
| Driver dispatch & movement | `src/lib/ride.ts` (timeline: ~5s search, 30s approach, 10s wait, 40s trip) | real-time updates from your backend (WebSocket/Firebase) |
| Drivers | `src/data/drivers.ts` | backend driver assignment |
| Payments | static labels | Stripe |

Fare rules live in `src/data/vehicles.ts` and `src/lib/fare.ts`.

## Run it on your Android phone (quickest)

Requires [Node.js 20+](https://nodejs.org).

```bash
npm install
npx expo start
```

Install **Expo Go** from the Play Store, then scan the QR code shown in the terminal. Phone and PC must be on the same Wi-Fi (or run `npx expo start --tunnel`).

Android emulator: install Android Studio, start an emulator, then press `a` in the Expo terminal.

## Build an installable APK

Using Expo's cloud build service (free account at expo.dev, no Android Studio needed):

```bash
npm install -g eas-cli
eas login
eas build -p android --profile preview     # produces a downloadable .apk
```

For the Play Store use `--profile production` (produces an .aab), then `eas submit -p android`.

Local build instead (needs Android Studio + JDK 17):

```bash
npx expo run:android --variant release
```

## Project layout

```
src/
  app/                 Expo Router screens
    (tabs)/index.tsx   Home / book
    (tabs)/rides.tsx   Ride history
    (tabs)/account.tsx Account
    search.tsx         Location search (modal)
    book.tsx           Vehicle, schedule, payment, fare, confirm
    ride/[id].tsx      Live tracking & ride details
  components/          CityMap, shared UI
  data/                Places, vehicle classes, drivers (demo data)
  lib/                 Fare engine, geo helpers, ride timeline, theme
  store/               Booking state + persistence
```

Checks: `npx tsc --noEmit`.

## Next steps toward production

1. Backend (bookings, drivers, pricing) and authentication.
2. Real maps, geocoding and GPS pickup location (`expo-location`).
3. Payments (Stripe) and push notifications (`expo-notifications`).
4. A driver app and an admin/dispatch dashboard.
5. Replace the placeholder app icon in `assets/`.
