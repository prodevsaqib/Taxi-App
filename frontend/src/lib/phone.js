/**
 * Phone parsing and validation for the browser.
 *
 * Mirrors backend/src/phone.js so the inline error a user sees matches the one
 * the API would return. The server remains the authority — this copy only
 * exists so the form can respond immediately. Change both together.
 *
 * Accepted:
 *   0300 1234567       Pakistani mobile (11 digits, leading 03)
 *   +92 300 1234567    same number in international form
 *   042 35771234       Pakistani landline (10–11 digits, leading 0)
 *   +971 50 123 4567   any international number, 8–15 digits
 */

const FORMATTING = /[\s\-().]/g;

/** Characters a phone field is allowed to contain as the user types. */
export const PHONE_INPUT_PATTERN = /[^\d+\s\-()]/g;

export function stripFormatting(input) {
  return String(input ?? "").replace(FORMATTING, "");
}

export function normalizePhone(input) {
  let s = stripFormatting(input);
  if (s.startsWith("+")) s = s.slice(1);
  else if (s.startsWith("00")) s = s.slice(2);
  if (s.startsWith("92") && s.length >= 12) s = `0${s.slice(2)}`;
  return s.replace(/\D/g, "");
}

/** Pretty local form for display: 0300 1234567 */
export function formatPhone(input) {
  const d = normalizePhone(input);
  if (d.length === 11 && d.startsWith("0")) return `${d.slice(0, 4)} ${d.slice(4)}`;
  return stripFormatting(input) || d;
}

export function validatePhone(input, { required = true } = {}) {
  const raw = String(input ?? "").trim();

  if (!raw) {
    return required
      ? { ok: false, digits: "", error: "Phone number is required" }
      : { ok: true, digits: "" };
  }

  const cleaned = stripFormatting(raw);
  if (!/^\+?\d+$/.test(cleaned)) {
    return { ok: false, digits: "", error: "Phone number can only contain digits" };
  }

  const digits = normalizePhone(raw);

  if (digits.startsWith("03")) {
    return digits.length === 11
      ? { ok: true, digits }
      : {
          ok: false,
          digits,
          error: "Pakistani mobile numbers are 11 digits, e.g. 0300 1234567",
        };
  }

  if (digits.startsWith("0")) {
    return digits.length >= 10 && digits.length <= 11
      ? { ok: true, digits }
      : { ok: false, digits, error: "Enter a valid phone number, e.g. 0300 1234567" };
  }

  return digits.length >= 8 && digits.length <= 15
    ? { ok: true, digits }
    : {
        ok: false,
        digits,
        error: "Enter a valid number with country code, e.g. +971 50 123 4567",
      };
}
