import { BarChart3, ClipboardList, LayoutDashboard, Map, ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/*
 * Real FleetLine screens (public/shots, captured from the running app with
 * sample data) shown as 3D devices. Motion stops for people who ask their
 * device for less of it, and on touch screens there is no pointer tilt.
 */
const shot = (name) => `/shots/${name}.webp`;
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Follows the pointer by setting --rx / --ry on the element. */
function useTilt(max = 7) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || calm() || !window.matchMedia("(hover: hover)").matches) return;
    let frame = 0;
    const move = (e) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        el.style.setProperty("--ry", `${((e.clientX - r.left) / r.width - 0.5) * max}deg`);
        el.style.setProperty("--rx", `${((e.clientY - r.top) / r.height - 0.5) * -max}deg`);
      });
    };
    const leave = () => {
      cancelAnimationFrame(frame);
      el.style.setProperty("--ry", "0deg");
      el.style.setProperty("--rx", "0deg");
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
    };
  }, [max]);
  return ref;
}

export function BrowserFrame({ name, alt, eager, className = "" }) {
  return (
    <div className={`s-browser ${className}`}>
      <div className="s-browser-bar" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <img src={shot(name)} alt={alt} width="1600" height="1000" loading={eager ? "eager" : "lazy"} decoding="async" />
    </div>
  );
}

export function PhoneFrame({ name, alt, eager, className = "" }) {
  return (
    <div className={`s-phone ${className}`}>
      <img src={shot(name)} alt={alt} width="640" height="1385" loading={eager ? "eager" : "lazy"} decoding="async" />
    </div>
  );
}

/** Dispatch console tilted in space with the driver app floating in front. */
export function HeroStage() {
  const ref = useTilt(6);
  return (
    <div className="s-stage" ref={ref}>
      <div className="s-glow" aria-hidden="true" />
      <div className="s-scene">
        <BrowserFrame eager name="dispatch" alt="FleetLine dispatch console with a job queue, live London map and driver board" />
        <PhoneFrame eager name="driver-mobile" alt="FleetLine driver app showing a job with navigate, call and arrived buttons" className="s-hero-phone" />
      </div>
    </div>
  );
}

const SCREENS = [
  { id: "dispatch", icon: Map, label: "Dispatch", text: "Job queue, live map and driver board on one screen.", alt: "Dispatch console" },
  { id: "overview", icon: LayoutDashboard, label: "Dashboard", text: "Bookings, takings and licence alerts for today.", alt: "Dashboard with today's bookings and takings" },
  { id: "bookings", icon: ClipboardList, label: "Bookings", text: "Every job kept as a searchable licensing record.", alt: "Bookings list" },
  { id: "licensing", icon: ShieldCheck, label: "Licensing", text: "See who is licensed, expiring or blocked from work.", alt: "Licensing and compliance screen" },
  { id: "reports", icon: BarChart3, label: "Reports", text: "Takings by payment type and driver earnings.", alt: "Reports screen" },
];

/** Cover-flow of real screens. Pick a tab, or click a screen at the side. */
export function ScreenCarousel() {
  const [active, setActive] = useState(0);
  const [held, setHeld] = useState(false);
  const n = SCREENS.length;

  useEffect(() => {
    if (held || calm()) return;
    const t = setInterval(() => setActive((i) => (i + 1) % n), 5000);
    return () => clearInterval(t);
  }, [held, n]);

  const pick = (i) => {
    setHeld(true);
    setActive(i);
  };

  return (
    <div className="s-carousel" onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)} onFocus={() => setHeld(true)}>
      <div className="s-tabs" role="group" aria-label="FleetLine screens">
        {SCREENS.map((s, i) => (
          <button key={s.id} type="button" aria-pressed={i === active} onClick={() => pick(i)}>
            <s.icon size={16} /> {s.label}
          </button>
        ))}
      </div>
      <div className="s-flow">
        {SCREENS.map((s, i) => {
          let off = (i - active + n) % n;
          if (off > n / 2) off -= n;
          return (
            <div
              key={s.id}
              className="s-slide"
              style={{ "--off": off, "--abs": Math.abs(off), zIndex: 10 - Math.abs(off) }}
              aria-hidden={off !== 0}
              data-hidden={Math.abs(off) > 1}
              onClick={off ? () => pick(i) : undefined}
            >
              <BrowserFrame name={s.id} alt={s.alt} />
            </div>
          );
        })}
      </div>
      <p className="s-caption">{SCREENS[active].text}</p>
    </div>
  );
}

/** Three phones fanned out in 3D: passenger, dispatcher, driver. */
export function PhoneTrio() {
  const ref = useTilt(8);
  return (
    <div className="s-trio" ref={ref}>
      <PhoneFrame name="booking-mobile" alt="Passenger booking page in the operator's own colours" />
      <PhoneFrame name="dispatch-mobile" alt="Dispatch console on a phone" />
      <PhoneFrame name="driver-mobile" alt="Driver app" />
    </div>
  );
}

/** A single screen leaning into the page. */
export function TiltShot({ name, alt, flip }) {
  const ref = useTilt(6);
  return (
    <div className={`s-tilt${flip ? " s-tilt-flip" : ""}`} ref={ref}>
      <BrowserFrame name={name} alt={alt} />
    </div>
  );
}
