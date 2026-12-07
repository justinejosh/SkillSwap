import { HttpError } from "./http";

export function password(value: unknown): string {
  if (typeof value !== "string" || value.length < 12 || Buffer.byteLength(value, "utf8") > 72)
    throw new HttpError(422, "Password must have at least 12 characters and at most 72 UTF-8 bytes.");
  return value;
}
