import { HttpError } from "./http";
import { passwordMismatch, passwordPolicyError } from "./newPasswordRequirements";

export function password(value: unknown, confirmation?: unknown): string {
  if (typeof value !== "string") throw new HttpError(422, "Enter a new password.");
  const error = passwordPolicyError(value);
  if (error) throw new HttpError(422, error);
  if (confirmation !== undefined && value !== confirmation) throw new HttpError(422, passwordMismatch);
  return value;
}
