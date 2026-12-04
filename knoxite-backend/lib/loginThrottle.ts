import type { RequestHandler } from "express";
import { bucketStore, digestKey, emailKey, minute, networkKey, remaining, retryAfter } from "./authLimits";

export const LOGIN_FAILURE_LIMIT = 10;
export const LOGIN_WINDOW_MS = 15 * minute;

export function loginThrottle(now: () => number = Date.now): RequestHandler {
  const accounts = bucketStore();
  const networks = bucketStore(1024);
  const aggregate = bucketStore(1);
  const message = "Too many unsuccessful sign-in attempts. Wait before trying again.";
  return (req, res, next) => {
    const time = now();
    const network = networks.get(networkKey(req), time, LOGIN_WINDOW_MS);
    const all = aggregate.get("all", time, LOGIN_WINDOW_MS)!;
    const email = emailKey(req);
    const key = email ? digestKey(email) : "invalid";
    const account = accounts.get(key, time, LOGIN_WINDOW_MS);
    if (!account || !network) retryAfter(res, 60, message);
    const blocked = [[account, LOGIN_FAILURE_LIMIT], [network, 80], [all, 320]] as const;
    const exhausted = blocked.filter(([bucket, limit]) => bucket.count >= limit);
    if (exhausted.length) retryAfter(res, Math.max(...exhausted.map(([bucket]) => remaining(bucket.until, time))), message);
    if (account.count + account.pending >= LOGIN_FAILURE_LIMIT) retryAfter(res, 1, message);
    for (const [bucket] of blocked) bucket.pending++;
    let settled = false;
    const settle = (failed: boolean) => {
      if (settled) return;
      settled = true;
      for (const [bucket] of blocked) {
        bucket.pending--;
        if (failed) bucket.count++;
      }
      if (!account.pending && !account.count) accounts.delete(key);
    };
    res.once("finish", () => settle(res.statusCode === 401));
    res.once("close", () => { if (!res.writableFinished) settle(true); });
    next();
  };
}
