/* Design tokens. Kept in JS because SVG/inline props need the raw values;
   the same palette is mirrored as CSS custom properties in styles.css. */
export const C = {
  ink: "#0E1420",
  inkRaise: "#141B2A",
  inkCard: "#161E30",
  inkBorder: "#252E42",
  inkBorderLight: "#2E3A52",
  paper: "#F7F5F0",
  paperRaise: "#FFFFFF",
  paperBorder: "#E4E0D6",
  amber: "#FFB020",
  amberDeep: "#E89A0C",
  cyan: "#22D3EE",
  coral: "#FF5B5B",
  green: "#34D399",
  slateOnDark: "#8B93A6",
  slateOnLight: "#63697A",
  textOnDark: "#F2F1EC",
  textOnLight: "#141A26",
};

export const STATUS_META = {
  waiting: { label: "Waiting", color: C.cyan, bg: "rgba(34,211,238,0.12)" },
  assigned: { label: "Assigned", color: C.amber, bg: "rgba(255,176,32,0.14)" },
  "in-progress": { label: "In progress", color: C.amber, bg: "rgba(255,176,32,0.14)" },
  completed: { label: "Completed", color: C.green, bg: "rgba(52,211,153,0.14)" },
  cancelled: { label: "Cancelled", color: C.coral, bg: "rgba(255,91,91,0.14)" },
  offline: { label: "Offline", color: C.slateOnDark, bg: "rgba(139,147,166,0.14)" },
  "on-trip": { label: "On trip", color: C.amber, bg: "rgba(255,176,32,0.14)" },
};

export const BOOKING_STATUSES = ["waiting", "assigned", "in-progress", "completed", "cancelled"];
export const VEHICLE_TYPES = ["Sedan", "SUV", "Van"];
