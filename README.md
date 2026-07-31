# FleetLine — taxi dispatch app

A React + Node/Express dispatch system for taxi and car-hire fleets, backed by
Azure Cosmos DB (NoSQL API) and multi-currency throughout.

```
taxi-app/
├── frontend/   React 19 + Vite + React Router (UI)
└── backend/    Express 5 + @azure/cosmos (REST API)
```

## Prerequisites

- Node.js 20+
- Azure Cosmos DB Emulator running on `https://localhost:8081`

Start the emulator:

```powershell
& "C:\Program Files\Azure Cosmos DB Emulator\Microsoft.Azure.Cosmos.Emulator.exe" /NoExplorer /DisableRateLimiting
```

The emulator takes 1–3 minutes to come up. Data Explorer:
<https://localhost:8081/_explorer/index.html>

## Running

Two terminals.

```powershell
# 1. API  →  http://localhost:4000
cd backend
npm install
npm run dev
```

```powershell
# 2. UI  →  http://localhost:5173
cd frontend
npm install
npm run dev
```

The Vite dev server proxies `/api` to port 4000, so there is no CORS setup or
hardcoded host in the browser bundle.

On first run against an empty database the API creates the database,
containers, and seed data automatically. To reload it later:

```powershell
cd backend
npm run seed
```

**Dispatcher login** (`/login`): `ops@metrocabs.pk` / `fleetline`

**Driver login** (`/driver/login`): phone `0300 1234501`, PIN `4501` — every
seeded driver's PIN is the last four digits of their own phone number.

## Two kinds of user

| | Dispatcher | Driver |
| --- | --- | --- |
| Signs in at | `/login` | `/driver/login` |
| With | email + password | phone + 4-digit PIN |
| Sees | the whole fleet | only their own trips |
| Can | take bookings, assign drivers, report, manage rates | go online/offline, start and complete their trips |

Sessions are stored under separate `localStorage` keys, so one browser can be
signed in as both without collision.

Drivers cannot self-register: a dispatcher onboards them and sets the initial
PIN (**Driver onboarding**), and can reset it later from the **Drivers** page.

## Google Maps (address autocomplete + route map)

The **New booking** page can autocomplete addresses and draw the driving route
between pickup and drop-off, reading the real road distance off the map and
pricing the fare from it.

### Demo mode (default — no key needed)

With no key configured the app runs a built-in offline provider
([`lib/demoPlaces.js`](frontend/src/lib/demoPlaces.js)): ~42 real locations
across Lahore, Karachi and Islamabad with true coordinates. Autocomplete
filters that list, and the route is drawn as an SVG with distance from the
haversine formula × 1.35 (a typical road-vs-straight-line factor) and drive
time at 24 km/h city average.

The distance feeds the same tariff endpoint as live mode, so the whole
booking → distance → fare → currency chain is exercisable without a Google
account. A "Demo mode" note appears under the map so it is never mistaken for
live data.

### Live mode

Add a real key and every call switches to Google — no code changes.

This needs a Google Maps API key:

1. Create one in the [Google Cloud console](https://console.cloud.google.com/google/maps-apis/credentials).
2. Enable **Maps JavaScript API**, **Places API (New)** and **Routes API**.
3. Restrict the key to HTTP referrer `http://localhost:5173/*` for local use.
4. Copy `frontend/.env.example` to `frontend/.env` and set the key:

```
VITE_GOOGLE_MAPS_API_KEY=your-key-here
VITE_GOOGLE_MAPS_REGION=PK
```

5. Restart the Vite dev server — Vite only reads `.env` at startup.

Mode is chosen automatically: a value matching a real Google key (`AIza…`)
selects live mode, anything else (blank, `demo`, a placeholder) selects demo
mode. A fake key is never sent to Google, since Google would reject it and
render a broken map.

Implementation notes:

- Autocomplete uses `AutocompleteSuggestion.fetchAutocompleteSuggestions()`
  rather than the prebuilt widget, so the dropdown matches the app's styling.
  Requests are debounced 250 ms and share a session token per lookup, which is
  how Google expects autocomplete to be billed.
- The route uses `google.maps.routes.Route.computeRoutes()`.
  `DirectionsService` / `DirectionsRenderer` were deprecated on 25 Feb 2026,
  so they are deliberately not used.
- Advanced markers require a map ID; `DEMO_MAP_ID` is the development default.

## Cosmos DB layout

Database `fleetline`:

| Container    | Partition key | Holds                                              |
| ------------ | ------------- | -------------------------------------------------- |
| `companies`  | `/id`         | Fleet operators + credentials + reporting currency |
| `drivers`    | `/companyId`  | Drivers, vehicles, availability, documents         |
| `bookings`   | `/companyId`  | Rides, status, driver assignment, fares            |
| `currencies` | `/code`       | Currency catalogue and exchange rates              |
| `plans`      | `/id`         | Subscription tiers                                 |

Operational containers are partitioned by `companyId` so one operator's rows
live in the same partition and queries stay single-partition.

Connection settings live in `backend/.env` (copy from `.env.example`). Because
the emulator serves a self-signed certificate, `config.js` relaxes TLS
verification **only** when the endpoint is localhost.

## Multi-currency model

Every amount is stored **once**, in the system base currency (`BASE_CURRENCY`,
default `PKR`), in a `*Base` field. A currency document records `rateToBase` —
how many base units one unit of that currency is worth:

```
base   = amount × rateToBase
amount = base ÷ rateToBase
```

- Any endpoint returning money accepts `?currency=XXX` and returns
  `{ amount, currency, symbol, formatted, base, baseCurrency }`, so the UI
  renders `formatted` directly and never does FX maths itself.
- Bookings additionally snapshot the currency and rate they were **quoted** at
  (`quoteCurrency`, `quoteRateToBase`, `quoteAmount`), so a historical fare
  keeps its original value even after rates move.
- The currency picker in the top bar switches the whole dashboard, and the
  choice is persisted to the operator's company record.
- **Dashboard → Currencies** manages the catalogue: edit rates, add currencies.
  Seeded with PKR, USD, EUR, GBP, AED, SAR, INR.

## API

| Method | Route                          | Purpose                             |
| ------ | ------------------------------ | ----------------------------------- |
| GET    | `/api/health`                  | API + Cosmos connectivity           |
| POST   | `/api/seed`                    | Reload reference/demo data          |
| POST   | `/api/auth/signup` `/login`    | Company account                     |
| PATCH  | `/api/auth/company/:id`        | Update profile / reporting currency |
| GET    | `/api/currencies`              | Catalogue + base currency           |
| PUT    | `/api/currencies/:code`        | Add / update a rate                 |
| GET    | `/api/plans`                   | Pricing tiers in a currency         |
| GET    | `/api/drivers`                 | Filter, search, sort drivers        |
| POST   | `/api/drivers`                 | Onboard a driver                    |
| PATCH  | `/api/drivers/:id`             | Update driver / availability        |
| GET    | `/api/bookings`                | Filter bookings                     |
| GET    | `/api/bookings/estimate`       | Tariff estimate                     |
| POST   | `/api/bookings`                | Take a booking (auto/manual assign) |
| PATCH  | `/api/bookings/:id/assign`     | Assign a driver                     |
| PATCH  | `/api/bookings/:id/status`     | Advance ride status                 |
| PUT    | `/api/drivers/:id/pin`         | Set / reset a driver's login PIN     |
| GET    | `/api/stats/overview`          | Dashboard headline numbers          |
| GET    | `/api/stats/reports`           | Filtered report + totals            |
| POST   | `/api/driver/login`            | Driver sign in (phone + PIN)        |
| GET    | `/api/driver/me`               | Driver's own record                 |
| GET    | `/api/driver/trips`            | Driver's active trips + history     |
| PATCH  | `/api/driver/availability`     | Driver goes online / offline        |
| PATCH  | `/api/driver/trips/:id`        | Driver starts / completes a trip    |

## Routes (UI)

| Path                 | Page                                   |
| -------------------- | -------------------------------------- |
| `/`                  | Marketing landing page                 |
| `/pricing`           | Plan picker + signup                   |
| `/login`             | Login                                  |
| `/app/overview`      | Live dashboard                         |
| `/app/bookings`      | Today's dispatch board                 |
| `/app/bookings/new`  | Take a booking                         |
| `/app/drivers`       | Fleet roster                           |
| `/app/reports`       | Filterable reporting                   |
| `/app/onboarding`    | Driver onboarding wizard               |
| `/app/currencies`    | Exchange-rate management               |
| `/driver/login`      | Driver sign in (phone + PIN)           |
| `/driver`            | Driver's trips + availability toggle   |

Everything under `/app` requires a signed-in operator; the layout redirects to
`/login` otherwise. `/driver` redirects to `/driver/login`.

## Notes

- Passwords and driver PINs are hashed with `scrypt` and never leave the
  server — `publicDriver()` strips them from every driver response, and the
  driver PATCH route allowlists fields so a client cannot post its own hash.
- Driver routes re-read the driver from Cosmos and verify the record being
  touched belongs to them, so a tampered `driverId` cannot reach another
  driver's trips. That is ownership checking, **not** session security: there
  are no tokens yet, and the session is a `localStorage` record. Swap in real
  auth tokens before deploying anywhere public.
- A 4-digit PIN is only appropriate behind rate limiting, which this does not
  have yet.
- `npm audit` reports a React Router advisory affecting **RSC mode** only. This
  app uses client-side `BrowserRouter`, so it is not exposed.
