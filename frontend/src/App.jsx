import { Navigate, Route, Routes } from "react-router-dom";
import DashboardLayout from "./layouts/DashboardLayout";
import BookingsBoard from "./pages/BookingsBoard";
import Currencies from "./pages/Currencies";
import DriverLogin from "./pages/DriverLogin";
import DriverTrips from "./pages/DriverTrips";
import Drivers from "./pages/Drivers";
import Landing from "./pages/Landing";
import Login from "./pages/Login";
import NewBooking from "./pages/NewBooking";
import Onboarding from "./pages/Onboarding";
import Overview from "./pages/Overview";
import PricingSignup from "./pages/PricingSignup";
import Reports from "./pages/Reports";

export default function App() {
  return (
    <div className="root">
      <Routes>
        {/* Public */}
        <Route path="/" element={<Landing />} />
        <Route path="/pricing" element={<PricingSignup />} />
        <Route path="/login" element={<Login />} />

        {/* Driver portal — separate session from the dispatcher console */}
        <Route path="/driver/login" element={<DriverLogin />} />
        <Route path="/driver" element={<DriverTrips />} />

        {/* Dashboard — the layout redirects to /login when signed out */}
        <Route path="/app" element={<DashboardLayout />}>
          <Route index element={<Navigate to="/app/overview" replace />} />
          <Route path="overview" element={<Overview />} />
          <Route path="bookings" element={<BookingsBoard />} />
          <Route path="bookings/new" element={<NewBooking />} />
          <Route path="drivers" element={<Drivers />} />
          <Route path="reports" element={<Reports />} />
          <Route path="onboarding" element={<Onboarding />} />
          <Route path="currencies" element={<Currencies />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  );
}
