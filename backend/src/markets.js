/**
 * Markets FleetLine sells into. A company picks one at signup; it sets the
 * operating currency, time zone, units, phone format, map region, tax and
 * the default tariff and vehicle classes. Everything stays editable per company.
 */

export const MARKETS = {
  GB: {
    code: "GB",
    name: "United Kingdom",
    currency: "GBP",
    locale: "en-GB",
    timezone: "Europe/London",
    timezones: ["Europe/London"],
    distanceUnit: "mi",
    dialCode: "+44",
    mapsRegion: "GB",
    tax: { name: "VAT", rate: 20, registrationThreshold: 90000 },
    licensing: true,
    vehicleTypes: [
      { id: "Saloon", seats: 4, multiplier: 1 },
      { id: "Estate", seats: 4, multiplier: 1.1 },
      { id: "MPV", seats: 6, multiplier: 1.5 },
      { id: "Executive", seats: 4, multiplier: 1.8 },
      { id: "Minibus", seats: 8, multiplier: 2 },
      { id: "WAV", seats: 4, multiplier: 1.5, accessible: true },
    ],
    tariff: {
      baseFare: 3.5,
      perUnit: 2.2, // per mile
      minimumFare: 6,
      perWaitingMinute: 0.35,
      freeWaitingMinutes: 5,
      surcharges: [
        { id: "night", name: "Night rate", kind: "time", start: "23:00", end: "06:00", multiplier: 1.5 },
        { id: "bank-holiday", name: "Bank holiday", kind: "bankHoliday", multiplier: 1.5 },
        { id: "christmas", name: "Christmas & New Year", kind: "dates", dates: ["12-25", "12-26", "01-01"], multiplier: 2 },
      ],
      extras: [
        { id: "child-seat", name: "Child seat", amount: 5 },
        { id: "meet-greet", name: "Meet & greet", amount: 10 },
        { id: "extra-luggage", name: "Extra luggage", amount: 5 },
        { id: "pet", name: "Pet", amount: 5 },
      ],
      fixedPrices: [],
      airportFees: [
        { id: "lhr", name: "Heathrow drop-off/pick-up", match: "heathrow", amount: 7 },
        { id: "lgw", name: "Gatwick drop-off/pick-up", match: "gatwick", amount: 7 },
        { id: "man", name: "Manchester Airport", match: "manchester airport", amount: 6 },
        { id: "bhx", name: "Birmingham Airport", match: "birmingham airport", amount: 6 },
        { id: "stn", name: "Stansted", match: "stansted", amount: 7 },
        { id: "ltn", name: "Luton Airport", match: "luton airport", amount: 7 },
      ],
      cancellationFee: 5,
    },
  },
  US: {
    code: "US",
    name: "United States",
    currency: "USD",
    locale: "en-US",
    timezone: "America/New_York",
    timezones: [
      "America/New_York",
      "America/Chicago",
      "America/Denver",
      "America/Phoenix",
      "America/Los_Angeles",
      "America/Anchorage",
      "Pacific/Honolulu",
    ],
    distanceUnit: "mi",
    dialCode: "+1",
    mapsRegion: "US",
    tax: { name: "Sales tax", rate: 0 },
    licensing: false,
    vehicleTypes: [
      { id: "Sedan", seats: 4, multiplier: 1 },
      { id: "SUV", seats: 6, multiplier: 1.4 },
      { id: "Black Car", seats: 4, multiplier: 1.9 },
      { id: "Van", seats: 8, multiplier: 1.8 },
      { id: "WAV", seats: 4, multiplier: 1.4, accessible: true },
    ],
    tariff: {
      baseFare: 4,
      perUnit: 2.6,
      minimumFare: 9,
      perWaitingMinute: 0.5,
      freeWaitingMinutes: 5,
      surcharges: [{ id: "night", name: "Late night", kind: "time", start: "00:00", end: "05:00", multiplier: 1.25 }],
      extras: [
        { id: "child-seat", name: "Child seat", amount: 10 },
        { id: "meet-greet", name: "Meet & greet", amount: 15 },
      ],
      fixedPrices: [],
      airportFees: [],
      cancellationFee: 5,
    },
  },
  PK: {
    code: "PK",
    name: "Pakistan",
    currency: "PKR",
    locale: "en-PK",
    timezone: "Asia/Karachi",
    timezones: ["Asia/Karachi"],
    distanceUnit: "km",
    dialCode: "+92",
    mapsRegion: "PK",
    tax: { name: "Sales tax on services", rate: 16 },
    licensing: false,
    vehicleTypes: [
      { id: "Sedan", seats: 4, multiplier: 1 },
      { id: "SUV", seats: 6, multiplier: 1.35 },
      { id: "Van", seats: 8, multiplier: 1.6 },
    ],
    tariff: {
      baseFare: 150,
      perUnit: 55, // per km
      minimumFare: 250,
      perWaitingMinute: 5,
      freeWaitingMinutes: 5,
      surcharges: [{ id: "night", name: "Night rate", kind: "time", start: "23:00", end: "06:00", multiplier: 1.2 }],
      extras: [],
      fixedPrices: [],
      airportFees: [],
      cancellationFee: 0,
    },
  },
};

export const DEFAULT_MARKET = "GB";

export function marketOf(code) {
  return MARKETS[String(code || "").toUpperCase()] || MARKETS[DEFAULT_MARKET];
}

/** UK licensing authorities operators most often hold PHV licences with. */
export const UK_LICENSING_AUTHORITIES = [
  "Transport for London (TfL)",
  "Birmingham City Council",
  "Manchester City Council",
  "Leeds City Council",
  "Liverpool City Council",
  "Bristol City Council",
  "Sheffield City Council",
  "Wolverhampton City Council",
  "Glasgow City Council",
  "City of Edinburgh Council",
  "Cardiff Council",
  "Belfast (DVA Northern Ireland)",
  "Other local council",
];
