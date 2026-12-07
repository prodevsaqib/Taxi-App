# FleetLine mobile API

Two apps use this API:

- **Passenger app**: one branded app per taxi company. Base path `/api/mobile/v1/operators/{slug}`.
- **Driver app**: one app for every company. Base path `/api/driver`.

Live server: `https://taxi-app-9e8db886-fjc2g4f7b7h9dgbp.westus3-01.azurewebsites.net`

## Conventions

- JSON in and out. Send `Content-Type: application/json`.
- Sign-in returns `{ token }`. Send it on later calls as `Authorization: Bearer <token>`.
- Any `401` means the token is missing, expired or revoked: sign the user in again.
- Errors look like `{ "error": "A sentence you can show the user" }`. Other codes used: `400` bad input, `404` not found or not yours, `409` not allowed in the current state, `429` too many attempts (see the `Retry-After` header), `5xx` server error.
- Times are ISO 8601 in UTC. Show them in `market.timezone` from the operator profile.
- Money: show `formatted`, or use `amount` with `currency`. The currency follows the company's country and never changes.
- Distances are in `market.distanceUnit` (`mi` in the UK and US, `km` in Pakistan).
- Locations are `{ "lat": 51.53, "lng": -0.12 }`.

---

## Passenger app

`{slug}` is the company's booking slug. Put it in the app's config (for example `EXPO_PUBLIC_OPERATOR_SLUG`). Passenger accounts belong to that one company. Tokens last 30 days.

### Company profile (public)

`GET /api/mobile/v1/operators/{slug}`

Returns the app's branding and options:

```json
{
  "slug": "metro-cabs",
  "name": "Metro Cabs",
  "logoUrl": null,
  "primaryColor": "#0f766e",
  "accentColor": "#f59e0b",
  "supportPhone": "020 7946 0018",
  "licence": { "authority": "Transport for London (TfL)", "number": "12345" },
  "market": { "country": "GB", "currency": "GBP", "timezone": "Europe/London", "locale": "en-GB", "distanceUnit": "mi", "dialCode": "+44", "mapsRegion": "GB" },
  "vehicleTypes": [{ "id": "Saloon", "seats": 4, "multiplier": 1 }, { "id": "WAV", "seats": 4, "multiplier": 1.5, "accessible": true }],
  "extras": [{ "id": "child-seat", "name": "Child seat", "amount": 5 }],
  "paymentMethods": ["cash", "card"],
  "prebookDaysAhead": 30,
  "privacyEmail": "privacy@example.com",
  "drivers": { "selfSignup": false, "signIn": "phone-and-pin", "joinText": "To drive for Metro Cabs, contact the office on 020 7946 0018. They will give you a PIN for the driver app." },
  "emailVerificationRequired": true
}
```

**Passenger or driver?** Only passengers sign up in the app. Drivers never register themselves: the company adds each driver in its dashboard, licence checks included, and gives them a PIN. A sign-in screen can offer "I'm a passenger" (email and password, below) and "I'm a driver" (mobile and PIN, see Driver app). Show `drivers.joinText` to someone who wants to drive.

A `404` means the company is not taking app bookings (unknown slug, suspended, or its trial has ended).

### Address search (public)

Google Places runs through the server, so the app ships no Google key. Make up a `sessionToken` (any random string, such as a UUID) when the user starts typing, and send the same one to autocomplete and to the details call for the place they pick. Google then bills the search once.

`GET /api/mobile/v1/operators/{slug}/places/autocomplete?q=kings%20cross&lat=51.5&lng=-0.12&sessionToken=…`

- `q` needs at least 2 characters (shorter returns no suggestions).
- `lat` and `lng` (the phone's position) are optional; they rank nearby places first. Results stay inside the company's country.

```json
{ "suggestions": [{ "placeId": "ChIJ…", "title": "King's Cross", "subtitle": "London, UK" }] }
```

`GET /api/mobile/v1/operators/{slug}/places/{placeId}?sessionToken=…`

```json
{ "placeId": "ChIJ…", "name": "King's Cross", "address": "Euston Rd, London N1C 4QP, UK", "lat": 51.5308, "lng": -0.1238, "types": ["train_station"] }
```

Use `address` (or `name`) with `lat`/`lng` as the pick-up or destination of a quote or booking. A `503` means search is down or not set up on the server. The app should then let the user pin the place on the map, or pick a saved place, instead of blocking the booking. Both calls allow 300 requests per 15 minutes per phone network address.

### Quote (public)

`POST /api/mobile/v1/operators/{slug}/quote`

```json
{
  "pickup": "King's Cross Station, N1C 4QP",
  "pickupLocation": { "lat": 51.5308, "lng": -0.1238 },
  "dropoff": "The Shard, SE1 9SY",
  "dropoffLocation": { "lat": 51.5045, "lng": -0.0865 },
  "distanceKm": 4.8,
  "pickupAt": "2026-12-05T09:30:00Z",
  "extras": ["child-seat"]
}
```

- `distanceKm` is optional. Send the road distance from your maps SDK if you have it; otherwise the server estimates it from the two points.
- `pickupAt` is optional. Leave it out for now. It matters for night, bank-holiday and other time-based rates.
- The address text helps airport and fixed-price rules match.

Response:

```json
{
  "currency": "GBP",
  "distance": { "value": 3, "unit": "mi" },
  "distanceKm": 4.8,
  "options": [
    { "vehicleType": "Saloon", "seats": 4, "accessible": false, "total": 10.1, "formatted": "£10.10", "lines": [{ "label": "Base fare", "amount": 3.5 }], "surcharge": null }
  ]
}
```

### Accounts

| Method | Path | Body | Returns |
|---|---|---|---|
| POST | `/auth/register` | `{ name, email, phone, password }` (password 8+ characters; phone must be valid for the company's country) | `201 { token, passenger, verificationRequired: true }`, or `409` if the email is already registered. A 6-digit code is emailed. |
| POST | `/auth/login` | `{ email, password }` | `{ token, passenger, verificationRequired }` or `401` |
| POST | `/auth/verify-email` | `{ code }` (token needed) | `{ passenger }` with `emailVerified: true`, or `400 { code: "INVALID_CODE" }` |
| POST | `/auth/resend-verification` | (token needed) | `{ sent: true }`, `{ alreadyVerified: true }`, or `429` within a minute of the last code |
| POST | `/auth/forgot-password` | `{ email }` | Always `{ sent: true }`, whether or not the email has an account. Emails a 6-digit code when it does. |
| POST | `/auth/reset-password` | `{ email, code, newPassword }` | `{ token, passenger }`: signed in, every older session ends, and the email counts as verified. `400 { code: "INVALID_CODE" }` on a wrong or expired code. |
| GET | `/me` | | `passenger` |
| PATCH | `/me` | any of `{ name, phone }`; to change the password, `{ currentPassword, newPassword }` | `{ passenger }`. A password change also returns a new `token`, and every older token stops working. |
| POST | `/auth/logout-all` | | Signs out every device |
| DELETE | `/me` | `{ password }` | `{ deleted: true }`. Returns `409` while a ride is open. Past rides stay with the company as licensing records. Required for the app stores. |
| PUT | `/places` | `{ places: [{ label, address, lat, lng }] }`, up to 10 | Saved places, such as Home and Work |
| POST | `/devices` | `{ pushToken, platform: "ios" \| "android" }` | Registers the phone for ride notifications (see Push notifications). Up to 5 phones per passenger. |

`passenger` is `{ id, name, email, emailVerified, phone, places, createdAt }`.

**Email verification.** A new account is signed in straight away, but it cannot book until the email is verified. `POST /bookings` returns `403 { error, code: "EMAIL_NOT_VERIFIED" }`; every other call works. After register, or after a login whose `verificationRequired` is true, show a code screen with a "Send a new code" button. Codes are 6 digits, last 30 minutes, and lock after 5 wrong tries (ask for a new one). Accounts made before verification existed count as verified.

### Rides

**Book**: `POST /bookings`

```json
{
  "pickup": "King's Cross Station, N1C 4QP",
  "pickupLocation": { "lat": 51.5308, "lng": -0.1238 },
  "dropoff": "The Shard, SE1 9SY",
  "dropoffLocation": { "lat": 51.5045, "lng": -0.0865 },
  "distanceKm": 4.8,
  "vehicleType": "Saloon",
  "pickupAt": null,
  "passengers": 2,
  "luggage": 1,
  "extras": [],
  "notes": "Meet at the main entrance",
  "flightNumber": "BA117",
  "paymentMethod": "cash"
}
```

- `pickupLocation` and `dropoffLocation` are required.
- Leave out `pickupAt`, or send null, for an immediate ride. A booked ride is sent to the nearest licensed, available driver straight away.
- A `pickupAt` more than 30 minutes ahead makes a pre-booking. It is released to dispatch 20 minutes before pick-up (the company can change this). Anything sooner is dispatched straight away.
- The fare is fixed when the ride is booked. `paymentMethod` is `cash` or `card`. Card means paying the driver in the car; in-app card payment is not built yet.
- Returns `201` and a **ride**.

**List**: `GET /bookings?scope=active|upcoming|past&limit=50`

- `active`: a driver is being found, or is on the way or on the trip.
- `upcoming`: future pre-bookings.
- `past`: completed, cancelled or no-show.
- No scope returns every ride.

**One ride and live tracking**: `GET /bookings/{id}`

Poll every 5 to 10 seconds while the ride screen is open. It includes `driverLocation` and `etaMinutes` while the driver is on the way or on the trip.

**Cancel**: `POST /bookings/{id}/cancel` with body `{ reason? }`. Allowed until the driver arrives (`canCancel` is true). After that it returns `409`, and the passenger should call the office (`supportPhone`).

**Rate**: `POST /bookings/{id}/rating` with body `{ stars: 1-5, comment? }`. Completed rides only.

A **ride** looks like this:

```json
{
  "id": "BK-MX8WIA73Q",
  "status": "assigned",
  "phase": "driver_on_way",
  "phaseText": "Driver on the way",
  "pickup": { "address": "King's Cross Station, N1C 4QP", "location": { "lat": 51.5308, "lng": -0.1238 } },
  "dropoff": { "address": "The Shard, SE1 9SY", "location": { "lat": 51.5045, "lng": -0.0865 } },
  "vias": [],
  "pickupAt": "2026-12-04T11:40:00.000Z",
  "asap": true,
  "vehicleType": "Saloon",
  "passengers": 2,
  "luggage": 1,
  "notes": "",
  "flightNumber": null,
  "paymentMethod": "cash",
  "distance": { "value": 3, "unit": "mi" },
  "fare": { "amount": 10.1, "currency": "GBP", "formatted": "£10.10", "lines": [] },
  "driver": { "firstName": "Dan", "callsign": "101", "badge": "PHV1", "vehicle": "Toyota Prius", "colour": "Silver", "registration": "AB12 CDE" },
  "driverLocation": { "lat": 51.532, "lng": -0.125, "heading": null, "at": "2026-12-04T11:39:50.000Z" },
  "etaMinutes": 3,
  "canCancel": true,
  "rating": null,
  "createdAt": "2026-12-04T11:39:00.000Z",
  "completedAt": null,
  "cancelledAt": null
}
```

`phase` values, in order:

| phase | Meaning |
|---|---|
| `scheduled` | Pre-booked for later |
| `finding_driver` | Looking for a driver |
| `driver_on_way` | Driver allocated and driving to the pick-up |
| `driver_arrived` | Driver is at the pick-up |
| `on_trip` | Passenger on board |
| `completed` | Finished |
| `cancelled` | Cancelled |
| `no_show` | Driver marked the passenger as not there |

`driverLocation` is null when the driver's phone has not sent a position in the last 10 minutes. The app shows the driver's first name and vehicle; it never receives the driver's phone number.

### Push notifications

After sign-in, register the phone's push token with `POST /devices`. The passenger then gets a notification at each step of the ride:

| event | Title | When |
|---|---|---|
| `confirmed` | Booking confirmed | Booked |
| `assigned` | Driver on the way | A driver is allocated |
| `arrived` | Your driver is here | Driver at the pick-up |
| `in-progress` | On your way | Passenger on board |
| `completed` | Thanks for riding | Trip finished, prompting a rating |
| `cancelled` | Booking cancelled | Cancelled by anyone |
| `no-show` | Missed pick-up | Driver could not find the passenger |

Each notification carries `data: { bookingId, event, status }`, so tapping it can open that ride.

Two kinds of token work:

- **Expo apps:** send the `ExponentPushToken[…]` from `expo-notifications`. This works with no server setup. Optionally set `EXPO_ACCESS_TOKEN` on the server if Expo push security is turned on.
- **Native Android or iOS apps:** send the Firebase (FCM) registration token. The server needs `FCM_PROJECT_ID`, `FCM_CLIENT_EMAIL` and `FCM_PRIVATE_KEY` from a Firebase service account. Until those are set, these notifications are logged as failed.

Use the Android notification channel id `rides`. Tokens the push service reports as dead are removed automatically. Every notification is written to the company's message log. Keep polling the ride while its screen is open: a notification can arrive late or not at all.

---

## Driver app

The company creates each driver in the dashboard with a mobile number and a PIN. Tokens last 7 days.

| Method | Path | Body | Returns |
|---|---|---|---|
| POST | `/api/driver/login` | `{ phone, pin }` | `{ token, driver, company }`. `401` for a wrong phone or PIN; more than 5 sign-in attempts for one phone in 15 minutes return `429`, `403` if the driver or company is disabled. |
| GET | `/api/driver/me` | | The driver, including `complianceStatus` (documents expiring or expired) |
| PATCH | `/api/driver/availability` | `{ online: true \| false }` | Goes online or offline. Refused while a licence document has lapsed, or while the driver is on a job. |
| POST | `/api/driver/location` | `{ lat, lng, heading?, speed? }` | Send every 10 to 15 seconds while online. It drives dispatch, the live map and passenger tracking. |
| GET | `/api/driver/trips` | | `{ driver, active: [booking], history: [booking], completedCount }` |
| PATCH | `/api/driver/trips/{id}` | `{ status, reason? }` | The updated booking |

Allowed status changes:

- From `assigned`: `arrived`, `in-progress`, or `waiting` (this rejects the job and sends it back to dispatch).
- From `arrived`: `in-progress` or `no-show`.
- From `in-progress`: `completed`.

Waiting time after `arrived` is added to the fare automatically when the trip starts.

## Not built yet

- **Phone sign-in with a text code**: needs an SMS provider (Twilio keys). Email codes are used instead.
- **In-app card payments**: card means paying the driver in the car.

## Testing

Both suites run against a running API and delete all their dummy data afterwards:

- `npm run e2e:mobile` in `backend/`: the passenger and driver flows (23 checks).
- `npm run e2e`: the rest of the platform (47 checks).

Run the API with `EMAIL_MODE=log PUSH_MODE=log` for these: codes are then returned to the test as `devCode` instead of emailed. Never set `EMAIL_MODE=log` on the live server.
