import { useState } from "react";
import { Phone } from "lucide-react";
import { PHONE_INPUT_PATTERN, validatePhone } from "../lib/phone";

/**
 * Phone field used everywhere a number is captured.
 *
 * Rejects non-phone characters as they are typed, and shows the validation
 * message once the field has been touched — so it never scolds someone who is
 * still halfway through typing.
 */
export function PhoneInput({
  id,
  value,
  onChange,
  required = true,
  placeholder = "0300 1234567",
  autoComplete = "tel",
  autoFocus,
}) {
  const [touched, setTouched] = useState(false);
  const result = validatePhone(value, { required });
  // Only complain about a blank optional field once something was typed.
  const showError = touched && !result.ok && (required || String(value ?? "").trim() !== "");

  return (
    <>
      <div className="input-wrap" data-invalid={showError ? "true" : undefined}>
        <Phone size={16} />
        <input
          id={id}
          className="input"
          type="tel"
          inputMode="tel"
          autoComplete={autoComplete}
          autoFocus={autoFocus}
          required={required}
          placeholder={placeholder}
          value={value}
          aria-invalid={showError || undefined}
          aria-describedby={showError ? `${id}-error` : undefined}
          onChange={(e) => onChange(e.target.value.replace(PHONE_INPUT_PATTERN, ""))}
          onBlur={() => setTouched(true)}
        />
      </div>
      {showError && (
        <div className="field-error" id={`${id}-error`} role="alert">
          {result.error}
        </div>
      )}
    </>
  );
}
