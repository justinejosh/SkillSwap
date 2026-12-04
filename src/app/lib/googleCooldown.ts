import { ApiError } from "./api";
import { API_BASE_URL } from "@/config";

const deadlines = new Map<string, number>();
const key = (linking: boolean) => `knoxite-google-cooldown:${API_BASE_URL}:${linking ? "link" : "login"}`;

export function googleCooldown(linking: boolean) {
  let saved = 0;
  try { saved = Number(sessionStorage.getItem(key(linking))) || 0; } catch { /* Memory still works when storage is unavailable. */ }
  return Math.max(saved, deadlines.get(key(linking)) || 0);
}

export function recordGoogleCooldown(error: unknown, linking: boolean) {
  if (!(error instanceof ApiError) || error.status !== 429) return googleCooldown(linking);
  const now = Date.now();
  const value = error.retryAfter?.trim() || "";
  const delay = /^\d+$/.test(value) ? Number(value) * 1000 : Date.parse(value) - now;
  // Missing/malformed gateway headers must not cause an immediate retry loop.
  const until = Math.max(googleCooldown(linking), now + (Number.isFinite(delay) ? Math.max(0, delay) : 60_000));
  deadlines.set(key(linking), until);
  try { sessionStorage.setItem(key(linking), String(until)); } catch { /* Never persist a proof, nonce or credential. */ }
  return until;
}
