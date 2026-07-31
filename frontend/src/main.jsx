import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";
import { CurrencyProvider } from "./context/CurrencyContext.jsx";
import { DriverAuthProvider } from "./context/DriverAuthContext.jsx";
import "./styles.css";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <DriverAuthProvider>
          <CurrencyProvider>
            <App />
          </CurrencyProvider>
        </DriverAuthProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
