/**
 * Reference + demo data used by `npm run seed`.
 * All money here is expressed in the system base currency (PKR).
 */

export const CURRENCIES = [
  { code: "PKR", name: "Pakistani Rupee", symbol: "₨", decimals: 0, rateToBase: 1, active: true },
  { code: "USD", name: "US Dollar", symbol: "$", decimals: 2, rateToBase: 280, active: true },
  { code: "EUR", name: "Euro", symbol: "€", decimals: 2, rateToBase: 305, active: true },
  { code: "GBP", name: "British Pound", symbol: "£", decimals: 2, rateToBase: 355, active: true },
  { code: "AED", name: "UAE Dirham", symbol: "د.إ ", decimals: 2, rateToBase: 76.2, active: true },
  { code: "SAR", name: "Saudi Riyal", symbol: "﷼ ", decimals: 2, rateToBase: 74.6, active: true },
  { code: "INR", name: "Indian Rupee", symbol: "₹", decimals: 2, rateToBase: 3.3, active: true },
];

export const PLANS = [
  {
    id: "starter",
    name: "Starter",
    priceBase: 15000,
    tagline: "For small fleets getting organized",
    featured: false,
    order: 1,
    features: ["Up to 10 drivers", "Manual dispatch", "Basic reporting", "Email support"],
  },
  {
    id: "growth",
    name: "Growth",
    priceBase: 45000,
    tagline: "For growing city operations",
    featured: true,
    order: 2,
    features: [
      "Up to 60 drivers",
      "Auto-assign dispatch",
      "Advanced reporting & filters",
      "Priority support",
      "Driver onboarding portal",
    ],
  },
  {
    id: "fleet",
    name: "Fleet",
    priceBase: 120000,
    tagline: "For multi-city fleets at scale",
    featured: false,
    order: 3,
    features: [
      "Unlimited drivers",
      "Auto-assign + zones",
      "Custom reporting & exports",
      "Dedicated account manager",
      "API access",
    ],
  },
];

export const DEMO_COMPANY = {
  id: "metro-cabs",
  name: "Metro Cabs",
  email: "ops@metrocabs.pk",
  password: "fleetline",
  phone: "0300 1234567",
  plan: "growth",
  displayCurrency: "PKR",
};

export const DRIVERS = [
  { id: "D-01", name: "Ahmed Raza", phone: "0300 1234501", vehicle: "Toyota Corolla", plate: "LEA-2234", type: "Sedan", rating: 4.8, trips: 342, status: "waiting" },
  { id: "D-02", name: "Bilal Khan", phone: "0300 1234502", vehicle: "Honda Civic", plate: "LEB-9981", type: "Sedan", rating: 4.6, trips: 210, status: "on-trip" },
  { id: "D-03", name: "Hassan Ali", phone: "0300 1234503", vehicle: "Suzuki Cultus", plate: "LEC-1102", type: "Sedan", rating: 4.9, trips: 580, status: "waiting" },
  { id: "D-04", name: "Usman Tariq", phone: "0300 1234504", vehicle: "Toyota Hiace", plate: "LED-4471", type: "Van", rating: 4.5, trips: 96, status: "offline" },
  { id: "D-05", name: "Faisal Mahmood", phone: "0300 1234505", vehicle: "KIA Sportage", plate: "LEE-7723", type: "SUV", rating: 4.7, trips: 275, status: "on-trip" },
  { id: "D-06", name: "Zeeshan Iqbal", phone: "0300 1234506", vehicle: "Honda City", plate: "LEF-3390", type: "Sedan", rating: 4.4, trips: 150, status: "waiting" },
  { id: "D-07", name: "Kamran Shah", phone: "0300 1234507", vehicle: "Suzuki Wagon R", plate: "LEG-6612", type: "Sedan", rating: 4.3, trips: 88, status: "offline" },
  { id: "D-08", name: "Imran Sheikh", phone: "0300 1234508", vehicle: "Toyota Yaris", plate: "LEH-2205", type: "Sedan", rating: 4.8, trips: 410, status: "waiting" },
  { id: "D-09", name: "Tariq Javed", phone: "0300 1234509", vehicle: "Toyota Corolla", plate: "LEI-9012", type: "Sedan", rating: 4.6, trips: 198, status: "on-trip" },
  { id: "D-10", name: "Waqas Ahmed", phone: "0300 1234510", vehicle: "Honda Civic", plate: "LEJ-5541", type: "Sedan", rating: 4.9, trips: 620, status: "waiting" },
  { id: "D-11", name: "Adnan Malik", phone: "0300 1234511", vehicle: "KIA Sportage", plate: "LEK-3378", type: "SUV", rating: 4.2, trips: 64, status: "offline" },
  { id: "D-12", name: "Shahid Nawaz", phone: "0300 1234512", vehicle: "Suzuki Cultus", plate: "LEL-8890", type: "Sedan", rating: 4.7, trips: 305, status: "waiting" },
  { id: "D-13", name: "Asad Chaudhry", phone: "0300 1234513", vehicle: "Toyota Hiace", plate: "LEM-1123", type: "Van", rating: 4.5, trips: 142, status: "on-trip" },
  { id: "D-14", name: "Rizwan Butt", phone: "0300 1234514", vehicle: "Honda City", plate: "LEN-4456", type: "Sedan", rating: 4.6, trips: 233, status: "waiting" },
  { id: "D-15", name: "Naveed Akhtar", phone: "0300 1234515", vehicle: "Toyota Yaris", plate: "LEO-7789", type: "Sedan", rating: 4.4, trips: 110, status: "offline" },
  { id: "D-16", name: "Salman Yousuf", phone: "0300 1234516", vehicle: "Toyota Corolla", plate: "LEP-2290", type: "Sedan", rating: 4.8, trips: 390, status: "waiting" },
];

/**
 * `dayOffset` is days back from today, `time` is 24h local. Fares are base (PKR).
 * Currency is the currency the ride was actually quoted in — a mix, so the
 * multi-currency conversion has something real to chew on.
 */
export const BOOKINGS = [
  { id: "BK-1042", customer: "Ayesha Farooq", pickup: "DHA Phase 5", dropoff: "Allama Iqbal Airport", status: "in-progress", driver: "Bilal Khan", fareBase: 850, currency: "PKR", dayOffset: 0, time: "09:12" },
  { id: "BK-1043", customer: "Omar Sultan", pickup: "Gulberg III", dropoff: "Emporium Mall", status: "in-progress", driver: "Faisal Mahmood", fareBase: 420, currency: "PKR", dayOffset: 0, time: "09:40" },
  { id: "BK-1044", customer: "Sana Malik", pickup: "Johar Town", dropoff: "Mall Road", status: "in-progress", driver: "Tariq Javed", fareBase: 610, currency: "PKR", dayOffset: 0, time: "10:02" },
  { id: "BK-1045", customer: "Bilawal Chaudhry", pickup: "Model Town", dropoff: "Liberty Market", status: "assigned", driver: "Asad Chaudhry", fareBase: 380, currency: "PKR", dayOffset: 0, time: "10:15" },
  { id: "BK-1046", customer: "Mehreen Aslam", pickup: "Bahria Town", dropoff: "Wapda Town", status: "assigned", driver: "Bilal Khan", fareBase: 700, currency: "PKR", dayOffset: 0, time: "10:20" },
  { id: "BK-1047", customer: "Danish Iqbal", pickup: "Cavalry Ground", dropoff: "Packages Mall", status: "waiting", driver: null, fareBase: 0, currency: "PKR", dayOffset: 0, time: "10:31" },
  { id: "BK-1048", customer: "Hira Nawaz", pickup: "MM Alam Road", dropoff: "Fortress Stadium", status: "waiting", driver: null, fareBase: 0, currency: "PKR", dayOffset: 0, time: "10:36" },
  { id: "BK-1049", customer: "Fahad Rashid", pickup: "Liberty Market", dropoff: "DHA Phase 5", status: "waiting", driver: null, fareBase: 0, currency: "PKR", dayOffset: 0, time: "10:44" },
  { id: "BK-1030", customer: "Noor ul Ain", pickup: "Johar Town", dropoff: "Gulberg III", status: "completed", driver: "Ahmed Raza", fareBase: 460, currency: "PKR", dayOffset: 0, time: "07:20" },
  { id: "BK-1031", customer: "Junaid Baig", pickup: "Model Town", dropoff: "Allama Iqbal Airport", status: "completed", driver: "Waqas Ahmed", fareBase: 920, currency: "USD", dayOffset: 0, time: "07:55" },
  { id: "BK-1032", customer: "Rabia Saeed", pickup: "Emporium Mall", dropoff: "MM Alam Road", status: "completed", driver: "Hassan Ali", fareBase: 340, currency: "PKR", dayOffset: 0, time: "08:10" },
  { id: "BK-1010", customer: "Talha Zafar", pickup: "DHA Phase 5", dropoff: "Mall Road", status: "completed", driver: "Shahid Nawaz", fareBase: 560, currency: "PKR", dayOffset: 1, time: "18:40" },
  { id: "BK-1011", customer: "Ayesha Farooq", pickup: "Wapda Town", dropoff: "Johar Town", status: "completed", driver: "Imran Sheikh", fareBase: 480, currency: "AED", dayOffset: 1, time: "17:12" },
  { id: "BK-1012", customer: "Omar Sultan", pickup: "Bahria Town", dropoff: "Liberty Market", status: "cancelled", driver: "Zeeshan Iqbal", fareBase: 0, currency: "PKR", dayOffset: 1, time: "16:03" },
  { id: "BK-1013", customer: "Sana Malik", pickup: "Gulberg III", dropoff: "Packages Mall", status: "completed", driver: "Rizwan Butt", fareBase: 390, currency: "PKR", dayOffset: 1, time: "14:45" },
  { id: "BK-1014", customer: "Bilawal Chaudhry", pickup: "Cavalry Ground", dropoff: "DHA Phase 5", status: "completed", driver: "Ahmed Raza", fareBase: 630, currency: "PKR", dayOffset: 1, time: "13:18" },
  { id: "BK-0990", customer: "Mehreen Aslam", pickup: "Model Town", dropoff: "Emporium Mall", status: "cancelled", driver: null, fareBase: 0, currency: "PKR", dayOffset: 2, time: "11:20" },
  { id: "BK-0991", customer: "Danish Iqbal", pickup: "Fortress Stadium", dropoff: "Mall Road", status: "completed", driver: "Waqas Ahmed", fareBase: 410, currency: "PKR", dayOffset: 2, time: "09:55" },
  { id: "BK-0992", customer: "Hira Nawaz", pickup: "Johar Town", dropoff: "Allama Iqbal Airport", status: "completed", driver: "Hassan Ali", fareBase: 980, currency: "GBP", dayOffset: 3, time: "20:30" },
  { id: "BK-0993", customer: "Fahad Rashid", pickup: "DHA Phase 5", dropoff: "Liberty Market", status: "completed", driver: "Shahid Nawaz", fareBase: 350, currency: "PKR", dayOffset: 3, time: "18:10" },
  { id: "BK-0994", customer: "Noor ul Ain", pickup: "Gulberg III", dropoff: "Wapda Town", status: "cancelled", driver: null, fareBase: 0, currency: "PKR", dayOffset: 4, time: "15:40" },
  { id: "BK-0995", customer: "Junaid Baig", pickup: "MM Alam Road", dropoff: "Bahria Town", status: "completed", driver: "Imran Sheikh", fareBase: 720, currency: "SAR", dayOffset: 4, time: "13:05" },
];
