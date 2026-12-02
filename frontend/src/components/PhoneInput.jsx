import { useState } from "react";
import { PHONE_INPUT_PATTERN, validatePhone } from "../lib/phone";

/**
 * Phone field used everywhere a number is captured. Validates for the
 * operator's country (UK numbers by default) and accepts +country codes.
 * Shows its error only once the field has been left, so it never scolds
 * someone halfway through typing.
 */
export function PhoneInput({ id, value, onChange, required = true, placeholder = "07911 123456", autoComplete = "tel", autoFocus, country = "GB", className = "k-input" }) {
  const [touched, setTouched] = useState(false);
  const result = validatePhone(value, { required, country });
  const showError = touched && !result.ok && (required || String(value ?? "").trim() !== "");

  return (
    <>
      <input
        id={id}
        className={className}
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
      {showError && (
        <span className="k-field-error" id={`${id}-error`} role="alert">
          {result.error}
        </span>
      )}
    </>
  );
}
