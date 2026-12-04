import { createHash } from "node:crypto";
import type { Request, RequestHandler } from "express";
import { HttpError } from "./http";

export const minute = 60_000;
const maxIdentityBuckets = 4096;
type Bucket = { count: number; until: number; pending: number };

export function retryAfter(res: Parameters<RequestHandler>[1], seconds: number, message = "Too many attempts. Try again later."): never {
  res.setHeader("Retry-After", seconds);
  throw new HttpError(429, message, { retryAfterSeconds: seconds });
}

export function networkKey(req: Request) {
  // Use only the TCP peer until the operator verifies every ingress path.
  return req.socket.remoteAddress?.replace(/^::ffff:/i, "") || "unknown";
}

export function emailKey(req: Request) {
  const value = req.body?.email;
  if (typeof value !== "string" || value.length > 191) return undefined;
  const email = value.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : undefined;
}

export function fieldKey(field: string, pattern: RegExp) {
  return (req: Request) => {
    const value = req.body?.[field];
    return typeof value === "string" && value.length <= 100 && pattern.test(value) ? value : undefined;
  };
}

export function bucketStore(capacity = maxIdentityBuckets) {
  const entries = new Map<string, Bucket>();
  let sweepAt = 0;
  function sweep(now: number) {
    for (const [key, bucket] of entries)
      if (!bucket.pending && bucket.until <= now) entries.delete(key);
    sweepAt = now + 1000;
  }
  return {
    get(key: string, now: number, window: number) {
      if (now >= sweepAt) sweep(now);
      let bucket = entries.get(key);
      if (bucket && bucket.until <= now && !bucket.pending) {
        entries.delete(key);
        bucket = undefined;
      }
      if (!bucket) {
        if (entries.size >= capacity) return undefined;
        bucket = { count: 0, until: now + window, pending: 0 };
        entries.set(key, bucket);
      }
      return bucket;
    },
    delete(key: string) { entries.delete(key); },
    size: () => entries.size,
  };
}

export const digestKey = (value: string) => createHash("sha256").update(value).digest("hex");
export const remaining = (until: number, now: number) => Math.max(1, Math.ceil((until - now) / 1000));

type Policy = {
  network: number;
  aggregate: number;
  window: number;
  identity?: { limit: number; window: number; key: (req: Request) => string | undefined };
};

export function authAttemptLimit(policy: Policy, clock = Date.now): RequestHandler {
  const identities = bucketStore();
  const networks = bucketStore(1024);
  const aggregate = bucketStore(1);
  return (req, res, next) => {
    const now = clock();
    const network = networks.get(networkKey(req), now, policy.window);
    const all = aggregate.get("all", now, policy.window)!;
    if (!network) retryAfter(res, 60);
    const shared = [[network, policy.network], [all, policy.aggregate]] as const;
    const blocked = shared.filter(([bucket, limit]) => bucket.count >= limit);
    if (blocked.length) retryAfter(res, Math.max(...blocked.map(([bucket]) => remaining(bucket.until, now))));
    const identity = policy.identity?.key(req);
    if (identity && policy.identity) {
      const entry = identities.get(digestKey(identity), now, policy.identity.window);
      if (!entry) retryAfter(res, 60);
      if (entry.count >= policy.identity.limit) retryAfter(res, remaining(entry.until, now));
      entry.count++;
    }
    for (const [bucket] of shared) bucket.count++;
    next();
  };
}

export function authWorkQueue(concurrency = 4, maxQueued = 128) {
  let active = 0;
  const waiting: (() => void)[] = [];
  return (handler: RequestHandler): RequestHandler => async (req, res, next) => {
    if (res.destroyed) return;
    if (active >= concurrency) {
      if (waiting.length >= maxQueued) retryAfter(res, 2, "Authentication is busy. Try again shortly.");
      const admitted = await new Promise<boolean>(resolve => {
        const admit = () => {
          res.off("close", abandon);
          resolve(true);
        };
        const abandon = () => {
          const index = waiting.indexOf(admit);
          if (index >= 0) waiting.splice(index, 1);
          resolve(false);
        };
        waiting.push(admit);
        res.once("close", abandon);
      });
      if (!admitted) return;
    } else {
      active++;
    }
    try {
      if (!res.destroyed) await handler(req, res, next);
    } finally {
      const admit = waiting.shift();
      if (admit) admit();
      else active--;
    }
  };
}
