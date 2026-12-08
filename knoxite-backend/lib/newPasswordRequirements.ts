export const minimumPasswordLength = 8;
export const maximumPasswordBytes = 72;
export const passwordMismatch = "Passwords must match.";

const encoder = new TextEncoder();

export function newPasswordRequirements(value: string) {
  return [
    { label: `At least ${minimumPasswordLength} characters`, met: Array.from(value).length >= minimumPasswordLength },
    { label: "One uppercase letter (A–Z)", met: /[A-Z]/.test(value) },
    { label: "One lowercase letter (a–z)", met: /[a-z]/.test(value) },
    { label: "One number (0–9)", met: /[0-9]/.test(value) },
    { label: "One symbol, such as !, @, #, or $", met: /[\x21-\x2f\x3a-\x40\x5b-\x60\x7b-\x7e]/.test(value) },
    { label: "Within the length limit", met: encoder.encode(value).length <= maximumPasswordBytes },
  ];
}

export function passwordPolicyError(value: string) {
  if (encoder.encode(value).length > maximumPasswordBytes)
    return "This password is too long. Use a shorter password, especially if it includes emoji or accented letters.";
  const missing = newPasswordRequirements(value).filter(rule => !rule.met).map(rule => rule.label);
  return missing.length ? "Your password needs " + missing.map(label => label[0].toLowerCase() + label.slice(1)).join(", ") + "." : "";
}
