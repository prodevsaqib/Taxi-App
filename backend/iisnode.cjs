// Entry point for Azure App Service on Windows. iisnode loads its script with
// require(), and the API is an ES module, so hand off with a dynamic import.
import("./src/server.js").catch((err) => {
  console.error(err);
  process.exit(1);
});
