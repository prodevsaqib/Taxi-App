import { marketOf } from "./markets.js";

/**
 * Driver and vehicle licensing checks.
 *
 * In the UK a private hire operator may only dispatch a driver who holds a
 * current PHV driver licence from the same licensing authority, in a licensed
 * PHV vehicle with valid MOT and hire-and-reward insurance. FleetLine tracks
 * each document's number and expiry, warns ahead of expiry and refuses to
 * dispatch a driver whose required documents are missing or expired.
 */

export const DOCS = {
  GB: [
    { key: "phvDriverLicence", label: "PHV driver licence (badge)", scope: "driver", required: true, fields: ["number", "authority", "expiry"] },
    { key: "dvlaLicence", label: "DVLA driving licence", scope: "driver", required: true, fields: ["number", "expiry"] },
    { key: "dbs", label: "Enhanced DBS check", scope: "driver", required: true, fields: ["number", "expiry"] },
    { key: "rightToWork", label: "Right to work check", scope: "driver", required: true, fields: ["expiry"], noExpiryOk: true },
    { key: "phvVehicleLicence", label: "PHV vehicle licence (plate)", scope: "vehicle", required: true, fields: ["number", "authority", "expiry"] },
    { key: "mot", label: "MOT certificate", scope: "vehicle", required: true, fields: ["expiry"] },
    { key: "insurance", label: "Hire & reward insurance", scope: "vehicle", required: true, fields: ["number", "provider", "expiry"] },
    { key: "v5c", label: "V5C logbook", scope: "vehicle", required: false, fields: ["number"], noExpiryOk: true },
  ],
  US: [
    { key: "driverLicence", label: "Driver's license", scope: "driver", required: true, fields: ["number", "expiry"] },
    { key: "tlcLicence", label: "TLC / for-hire licence", scope: "driver", required: false, fields: ["number", "expiry"] },
    { key: "insurance", label: "Commercial insurance", scope: "vehicle", required: true, fields: ["number", "provider", "expiry"] },
    { key: "registration", label: "Vehicle registration", scope: "vehicle", required: true, fields: ["number", "expiry"] },
  ],
  PK: [
    { key: "drivingLicence", label: "Driving licence", scope: "driver", required: true, fields: ["number", "expiry"] },
    { key: "cnic", label: "CNIC", scope: "driver", required: true, fields: ["number", "expiry"] },
    { key: "registration", label: "Vehicle registration", scope: "vehicle", required: true, fields: ["number"], noExpiryOk: true },
  ],
};

export const EXPIRY_WARNING_DAYS = 30;

export function docsFor(company) {
  return DOCS[marketOf(company?.country).code] || [];
}

function daysUntil(dateStr, now = new Date()) {
  if (!dateStr) return null;
  const d = new Date(`${String(dateStr).slice(0, 10)}T23:59:59Z`);
  if (Number.isNaN(d.getTime())) return null;
  return Math.floor((d - now) / 86_400_000);
}

/**
 * Returns { ok, status: "compliant"|"expiring"|"blocked", docs: [...], issues: [...] }.
 * `ok` is false when the driver must not be dispatched.
 */
export function driverCompliance(driver, company, now = new Date()) {
  const defs = docsFor(company);
  const held = driver?.compliance || {};

  // Records from before compliance tracking (and markets without rules) pass.
  if (!defs.length || (!driver?.compliance && marketOf(company?.country).code !== "GB")) {
    return { ok: true, status: "compliant", docs: [], issues: [] };
  }

  const docs = defs.map((def) => {
    const doc = held[def.key] || {};
    const days = daysUntil(doc.expiry, now);
    let status;
    if (!doc.number && !doc.expiry && !doc.verified) status = "missing";
    else if (days === null) status = def.noExpiryOk ? "valid" : "missing";
    else if (days < 0) status = "expired";
    else if (days <= EXPIRY_WARNING_DAYS) status = "expiring";
    else status = "valid";
    return { key: def.key, label: def.label, scope: def.scope, required: def.required, status, expiry: doc.expiry || null, daysLeft: days, number: doc.number || null };
  });

  const blocking = docs.filter((d) => d.required && (d.status === "missing" || d.status === "expired"));
  const expiring = docs.filter((d) => d.status === "expiring");

  // UK: the driver's badge and the vehicle plate must come from the operator's authority.
  const authority = company?.licensing?.authority;
  const crossLicensed = [];
  if (marketOf(company?.country).code === "GB" && authority) {
    for (const key of ["phvDriverLicence", "phvVehicleLicence"]) {
      const a = held[key]?.authority;
      if (a && a !== authority) crossLicensed.push({ key, label: defs.find((d) => d.key === key).label, authority: a });
    }
  }

  const issues = [
    ...blocking.map((d) => ({ ...d, message: `${d.label} ${d.status === "expired" ? `expired ${d.expiry}` : "missing"}` })),
    ...crossLicensed.map((c) => ({ ...c, status: "authority", message: `${c.label} is issued by ${c.authority}, not ${authority}` })),
    ...expiring.map((d) => ({ ...d, message: `${d.label} expires in ${d.daysLeft} days (${d.expiry})` })),
  ];
  const ok = blocking.length === 0 && crossLicensed.length === 0 && !driver?.suspended;
  return {
    ok,
    status: !ok ? "blocked" : expiring.length ? "expiring" : "compliant",
    docs,
    issues: driver?.suspended ? [{ status: "suspended", message: "Suspended by the operator" }, ...issues] : issues,
  };
}

/** Sanitises a compliance object posted by the dashboard. */
export function cleanCompliance(input, company) {
  const out = {};
  for (const def of docsFor(company)) {
    const d = input?.[def.key];
    if (!d) continue;
    out[def.key] = {
      number: String(d.number ?? "").trim().slice(0, 60) || null,
      authority: String(d.authority ?? "").trim().slice(0, 80) || null,
      provider: String(d.provider ?? "").trim().slice(0, 80) || null,
      expiry: /^\d{4}-\d{2}-\d{2}$/.test(String(d.expiry ?? "")) ? d.expiry : null,
      verified: Boolean(d.verified),
      verifiedAt: d.verified ? d.verifiedAt || new Date().toISOString() : null,
      fileUrl: /^https:\/\//.test(d.fileUrl || "") ? String(d.fileUrl).slice(0, 500) : null,
    };
  }
  return out;
}
