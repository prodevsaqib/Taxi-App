import "dotenv/config";

export const config = {
  // On Windows App Service (iisnode) PORT is a named pipe, not a number, so keep it as-is.
  port: /^\d+$/.test(process.env.PORT || "") ? Number(process.env.PORT) : process.env.PORT || 4000,
  cosmos: {
    endpoint: process.env.COSMOS_ENDPOINT || "https://localhost:8081",
    key:
      process.env.COSMOS_KEY ||
      // Well-known public key baked into every Cosmos DB emulator install.
      "C2y6yDjf5/R+ob0N8A7Cgv30VRDJIWEHLM+4QDU5DE2nQ9nDuVTqobD4b8mGGyPMbIZnqyMsEcaGQy67XIw/Jw==",
    database: process.env.COSMOS_DATABASE || "fleetline",
    // RU/s shared by every container in the database. Sharing keeps all five
    // containers inside a 400 RU/s budget (free tier caps an account at 1000).
    // Set to 0 for a serverless account, which does not accept throughput.
    databaseThroughput: Number(process.env.COSMOS_DATABASE_THROUGHPUT ?? 400),
  },
  baseCurrency: (process.env.BASE_CURRENCY || "PKR").toUpperCase(),
  auth: {
    // Signs session tokens. Set a long random value in production; without one
    // a random secret is generated and every restart signs everybody out.
    secret: process.env.AUTH_SECRET || "",
    // Unlocks platform-admin routes (seed, global exchange rates, super-admin
    // console) through an X-Admin-Key header. Unset = closed outside localhost.
    adminKey: process.env.ADMIN_KEY || "",
  },
  // Comma-separated browser origins allowed to call the API. Empty = any origin
  // (tokens travel in a header, not a cookie, so this is defence in depth).
  corsOrigins: (process.env.CORS_ORIGINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
  // Browser-side Google Maps settings, served to the frontend by GET /api/config.
  // The key ends up in the browser either way, so restrict it by HTTP referrer.
  googleMaps: {
    apiKey: process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY || "",
    mapId: process.env.GOOGLE_MAPS_MAP_ID || process.env.VITE_GOOGLE_MAPS_MAP_ID || "",
    region: process.env.GOOGLE_MAPS_REGION || process.env.VITE_GOOGLE_MAPS_REGION || "",
  },
};

// The emulator serves a self-signed certificate. Node rejects it by default,
// so relax verification only when we are pointed at a local emulator.
export const isEmulator = /localhost|127\.0\.0\.1/.test(config.cosmos.endpoint);
// Local development: talking to the emulator and not running on App Service.
config.isLocal = isEmulator && !process.env.WEBSITE_SITE_NAME;
if (isEmulator) {
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
}
