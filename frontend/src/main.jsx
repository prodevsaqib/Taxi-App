import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";
import { DriverAuthProvider } from "./context/DriverAuthContext.jsx";
import { loadMapsConfig } from "./lib/googleMaps.js";
import "./styles.css";
import "./app.css";

// Google Maps settings come from the API server; load them before the first render.
await loadMapsConfig();

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <DriverAuthProvider>
          <App />
        </DriverAuthProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
