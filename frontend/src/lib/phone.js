import { parsePhoneNumberFromString } from "libphonenumber-js/min";

/**
 * Phone parsing and validation for every market (UK, US, Pakistan, and any
 * number written in international form).
 *
 * Copy of backend/src/phone.js (the authority) for instant feedback in forms.
 * Change both together.
 *
 * A number is stored as typed (for display) plus its E.164 form (`+447700900123`)
 * for matching. Older records only have `phoneDigits` in Pakistani local form,
 * so lookups also try that.
 */

const EXAMPLES = { GB: "07911 123456", US: "(201) 555-0123", PK: "0300 1234567" };

export function stripFormatting(input) {
  return String(input ?? "").replace(/[\s\-().]/g, "");
}

/** Legacy Pakistani-local digits, as stored before E.164: 03001234567 */
export function normalizePhone(input) {
  let s = stripFormatting(input);
  if (s.startsWith("+")) s = s.slice(1);
  else if (s.startsWith("00")) s = s.slice(2);
  if (s.startsWith("92") && s.length >= 12) s = `0${s.slice(2)}`;
  return s.replace(/\D/g, "");
}

/** Parses with the given default country; international (+…) input ignores it. */
export function parsePhone(input, country = "GB") {
  const raw = String(input ?? "").trim().replace(/^00/, "+");
  if (!raw) return null;
  const parsed = parsePhoneNumberFromString(raw, String(country || "GB").toUpperCase());
  return parsed && parsed.isValid() ? parsed : null;
}

/** Every E.164 form a typed number could mean in our markets (for login lookups). */
export function candidateE164(input, countries = ["GB", "US", "PK"]) {
  const set = new Set();
  for (const c of countries) {
    const p = parsePhone(input, c);
    if (p) set.add(p.number);
  }
  return [...set];
}

export function formatPhone(input, country = "GB") {
  const p = parsePhone(input, country);
  return p ? (p.country === String(country).toUpperCase() ? p.formatNational() : p.formatInternational()) : String(input ?? "");
}

/**
 * Returns { ok, digits, e164, error }. `required: false` lets an empty value
 * pass, for optional fields such as a passenger's contact number.
 */
export function validatePhone(input, { required = true, country = "GB" } = {}) {
  const raw = String(input ?? "").trim();
  if (!raw) {
    return required
      ? { ok: false, digits: "", e164: "", error: "Phone number is required" }
      : { ok: true, digits: "", e164: "" };
  }
  if (!/^\+?\d+$/.test(stripFormatting(raw))) {
    return { ok: false, digits: "", e164: "", error: "Phone number can only contain digits" };
  }
  const parsed = parsePhone(raw, country);
  if (!parsed) {
    const example = EXAMPLES[String(country).toUpperCase()] || "+44 7911 123456";
    return {
      ok: false,
      digits: normalizePhone(raw),
      e164: "",
      error: `Enter a valid phone number, e.g. ${example} (or +country code)`,
    };
  }
  return { ok: true, digits: normalizePhone(raw), e164: parsed.number };
}

/** Characters a phone field is allowed to contain as the user types. */
export const PHONE_INPUT_PATTERN = /[^\d+\s\-()]/g;
