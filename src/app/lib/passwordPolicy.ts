export const passwordGuidance = "Use at least 12 characters and at most 72 UTF-8 bytes.";

export function passwordPolicyError(password: string) {
  return password.length < 12 || new TextEncoder().encode(password).length > 72 ? passwordGuidance : "";
}
