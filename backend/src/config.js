import "dotenv/config";

export const config = {
  // On Windows App Service (iisnode) PORT is a named pipe, not a number, so keep it as-is.
  port: /^d+$/.test(process.env.PORT || "") ? Number(process.env.PORT) : process.env.PORT || 4000,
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
};

// The emulator serves a self-signed certificate. Node rejects it by default,
// so relax verification only when we are pointed at a local emulator.
export const isEmulator = /localhost|127\.0\.0\.1/.test(config.cosmos.endpoint);
if (isEmulator) {
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
}
