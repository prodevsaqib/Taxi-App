import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";

/**
 * Live dispatch map: drivers as callsign markers coloured by status, open
 * jobs as pick-up pins. Uses Leaflet with OpenStreetMap tiles (no API key);
 * set VITE_MAP_TILES to a commercial tile URL for production traffic.
 */
const TILES = import.meta.env.VITE_MAP_TILES || "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTRIBUTION = import.meta.env.VITE_MAP_ATTRIBUTION || '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

export const DRIVER_COLORS = { waiting: "#16a34a", "on-trip": "#d97706", offline: "#64748b", blocked: "#dc2626" };
export const JOB_COLORS = { waiting: "#dc2626", scheduled: "#7c3aed", assigned: "#d97706", arrived: "#2563eb", "in-progress": "#0d9488" };

const CENTRES = { GB: [51.5074, -0.1278], US: [40.7128, -74.006], PK: [31.5204, 74.3587] };

function driverIcon(d, selected) {
  const blocked = d.complianceStatus?.status === "blocked";
  const color = blocked ? DRIVER_COLORS.blocked : DRIVER_COLORS[d.status] || DRIVER_COLORS.offline;
  return L.divIcon({
    className: "k-car-marker",
    html: `<div style="background:${color};${selected ? "outline:3px solid #0f172a;" : ""}">${d.callsign || d.name.split(" ").map((s) => s[0]).join("")}</div>`,
    iconSize: [0, 0],
  });
}

function jobIcon(b) {
  return L.divIcon({
    className: "k-job-marker",
    html: `<div style="background:${JOB_COLORS[b.status] || "#64748b"}"></div>`,
    iconSize: [0, 0],
  });
}

export function LiveMap({ drivers = [], jobs = [], country = "GB", selectedJobId, selectedDriverId, onSelectDriver, onSelectJob, route }) {
  const el = useRef(null);
  const map = useRef(null);
  const layer = useRef(null);
  const fitted = useRef(false);
  const lastPoints = useRef([]);
  const userMoved = useRef(false);

  useEffect(() => {
    if (map.current || !el.current) return;
    map.current = L.map(el.current, { zoomControl: true, attributionControl: true }).setView(CENTRES[country] || CENTRES.GB, 12);
    L.tileLayer(TILES, { maxZoom: 19, attribution: ATTRIBUTION }).addTo(map.current);
    layer.current = L.layerGroup().addTo(map.current);
    // Only the dispatcher's own panning or zooming stops the auto-fit.
    map.current.on("dragstart", () => (userMoved.current = true));
    el.current.addEventListener("wheel", () => (userMoved.current = true), { passive: true });
    map.current.zoomControl.getContainer().addEventListener("click", () => (userMoved.current = true));
    // The pane may be laid out after mount (tabs on phones): re-measure, and
    // re-fit to the fleet until the dispatcher moves the map themselves.
    const ro = new ResizeObserver(() => {
      if (!map.current) return;
      map.current.invalidateSize();
      if (!userMoved.current && lastPoints.current.length && el.current?.clientWidth > 120) {
        map.current.fitBounds(lastPoints.current, { padding: [40, 40], maxZoom: 13, animate: false });
      }
    });
    ro.observe(el.current);
    return () => {
      ro.disconnect();
      map.current?.remove();
      map.current = null;
    };
  }, [country]);

  useEffect(() => {
    if (!map.current) return;
    const group = layer.current;
    group.clearLayers();
    const points = [];

    for (const b of jobs) {
      const p = b.pickupLocation;
      if (!p?.lat) continue;
      points.push([p.lat, p.lng]);
      const m = L.marker([p.lat, p.lng], { icon: jobIcon(b), zIndexOffset: b.id === selectedJobId ? 1000 : 0 })
        .bindTooltip(`${b.id} · ${b.customer}<br>${b.pickup}`, { direction: "top" })
        .on("click", () => onSelectJob?.(b));
      group.addLayer(m);
    }
    for (const d of drivers) {
      const p = d.location;
      if (!p?.lat || d.status === "offline") continue;
      points.push([p.lat, p.lng]);
      const m = L.marker([p.lat, p.lng], { icon: driverIcon(d, d.id === selectedDriverId), zIndexOffset: 500 })
        .bindTooltip(`${d.callsign ? `${d.callsign} · ` : ""}${d.name}<br>${d.vehicle || ""} ${d.plate || ""}`, { direction: "top" })
        .on("click", () => onSelectDriver?.(d));
      group.addLayer(m);
    }
    if (route?.from?.lat && route?.to?.lat) {
      group.addLayer(
        L.polyline(
          [
            [route.from.lat, route.from.lng],
            [route.to.lat, route.to.lng],
          ],
          { color: "#0f766e", weight: 4, dashArray: "8 8" },
        ),
      );
    }
    lastPoints.current = points;
    if (!fitted.current && points.length && el.current?.clientWidth > 120) {
      map.current.fitBounds(points, { padding: [40, 40], maxZoom: 13, animate: false });
      fitted.current = true;
      userMoved.current = false;
    }
  }, [drivers, jobs, selectedJobId, selectedDriverId, onSelectDriver, onSelectJob, route]);

  // Pan to the selected job.
  useEffect(() => {
    const job = jobs.find((j) => j.id === selectedJobId);
    if (job?.pickupLocation?.lat && map.current) map.current.panTo([job.pickupLocation.lat, job.pickupLocation.lng]);
  }, [selectedJobId, jobs]);

  return <div ref={el} className="k-map" />;
}
