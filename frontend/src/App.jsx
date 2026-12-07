import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { Spinner } from "./components/kit";
import AppLayout from "./layouts/AppLayout";
import Landing from "./pages/public/Landing";

const AdminConsole = lazy(() => import("./pages/admin/AdminConsole"));
const Accounts = lazy(() => import("./pages/app/Accounts"));
const Billing = lazy(() => import("./pages/app/Billing"));
const Bookings = lazy(() => import("./pages/app/Bookings"));
const Compliance = lazy(() => import("./pages/app/Compliance"));
const Dispatch = lazy(() => import("./pages/app/Dispatch"));
const Drivers = lazy(() => import("./pages/app/Drivers"));
const NewBooking = lazy(() => import("./pages/app/NewBooking"));
const Overview = lazy(() => import("./pages/app/Overview"));
const Privacy = lazy(() => import("./pages/app/Privacy"));
const Reports = lazy(() => import("./pages/app/Reports"));
const Settings = lazy(() => import("./pages/app/Settings"));
const DriverApp = lazy(() => import("./pages/driver/DriverApp").then((m) => ({ default: m.DriverApp })));
const DriverLogin = lazy(() => import("./pages/driver/DriverApp").then((m) => ({ default: m.DriverLogin })));
const Login = lazy(() => import("./pages/public/Auth").then((m) => ({ default: m.Login })));
const Signup = lazy(() => import("./pages/public/Auth").then((m) => ({ default: m.Signup })));
const VerifyEmail = lazy(() => import("./pages/public/Auth").then((m) => ({ default: m.VerifyEmail })));
const ForgotPassword = lazy(() => import("./pages/public/Auth").then((m) => ({ default: m.ForgotPassword })));
const Book = lazy(() => import("./pages/public/Book"));
const Help = lazy(() => import("./pages/public/Help"));
const Legal = lazy(() => import("./pages/public/Legal"));
const Pricing = lazy(() => import("./pages/public/Pricing"));
const Track = lazy(() => import("./pages/public/Track"));

export default function App() {
  return (
    <Suspense fallback={<Spinner />}>
    <Routes>
      {/* Marketing site */}
      <Route path="/" element={<Landing />} />
      <Route path="/pricing" element={<Pricing />} />
      <Route path="/signup" element={<Signup />} />
      <Route path="/login" element={<Login />} />
      <Route path="/verify-email" element={<VerifyEmail />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/help" element={<Help />} />
      <Route path="/legal/:doc" element={<Legal />} />

      {/* Passenger-facing, white-labelled per operator */}
      <Route path="/book/:slug" element={<Book />} />
      <Route path="/track/:token" element={<Track />} />

      {/* Driver app */}
      <Route path="/driver/login" element={<DriverLogin />} />
      <Route path="/driver" element={<DriverApp />} />

      {/* Operator console — the layout redirects to /login when signed out */}
      <Route path="/app" element={<AppLayout />}>
        <Route index element={<Dispatch />} />
        <Route path="overview" element={<Overview />} />
        <Route path="bookings" element={<Bookings />} />
        <Route path="bookings/new" element={<NewBooking />} />
        <Route path="drivers" element={<Drivers />} />
        <Route path="drivers/new" element={<Drivers />} />
        <Route path="compliance" element={<Compliance />} />
        <Route path="accounts" element={<Accounts />} />
        <Route path="reports" element={<Reports />} />
        <Route path="settings" element={<Settings />} />
        <Route path="billing" element={<Billing />} />
        <Route path="privacy" element={<Privacy />} />
        {/* Old links */}
        <Route path="onboarding" element={<Navigate to="/app/drivers/new" replace />} />
        <Route path="currencies" element={<Navigate to="/app/settings" replace />} />
      </Route>

      {/* FleetLine staff */}
      <Route path="/admin" element={<AdminConsole />} />

      <Route path="/pricing-signup" element={<Navigate to="/signup" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </Suspense>
  );
}
