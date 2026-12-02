import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Dev-time calls to /api go to the Express backend, so the browser sees
    // one origin and there is no CORS or hardcoded host in the client.
    proxy: {
      "/api": {
        target: process.env.API_PROXY || "http://localhost:4000",
        changeOrigin: true,
      },
    },
  },
});
