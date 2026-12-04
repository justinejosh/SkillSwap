import test from "node:test";
import assert from "node:assert/strict";
import express, { type Request, type Response } from "express";
import { once } from "node:events";
import { authAttemptLimit, authWorkQueue, bucketStore, emailKey, minute } from "../lib/authLimits";
import { errorHandler } from "../lib/http";

test("rate limits distinguish verified socket peers, ignore forwarding headers, and bound rotating identifiers", () => {
  let now = 1000;
  const limit = authAttemptLimit({ network: 2, aggregate: 4, window: minute,
    identity: { limit: 1, window: 2 * minute, key: emailKey } }, () => now);
  function request(peer: string, email: string, forwarded: string) {
    const headers = new Map();
    const req = { socket: { remoteAddress: peer }, body: { email }, headers: { "x-forwarded-for": forwarded } } as unknown as Request;
    const res = { setHeader: (key: string, value: number) => headers.set(key, value) } as unknown as Response;
    let accepted = false;
    try { limit(req, res, () => { accepted = true; }); }
    catch (error: any) {
      assert.equal(error.status, 429);
      assert.equal(error.details.retryAfterSeconds, headers.get("Retry-After"));
      return error.details.retryAfterSeconds;
    }
    assert.equal(accepted, true);
    return 0;
  }
  assert.equal(request("192.0.2.1", "alice@example.test", "198.51.100.1"), 0);
  assert.equal(request("192.0.2.1", " ALICE@EXAMPLE.TEST ", "198.51.100.2"), 120);
  assert.equal(request("192.0.2.1", "bob@example.test", "198.51.100.3"), 0);
  assert.equal(request("192.0.2.1", "carol@example.test", "198.51.100.4"), 60);
  assert.equal(request("192.0.2.2", "carol@example.test", "198.51.100.5"), 0);
  assert.equal(request("192.0.2.3", "dan@example.test", ""), 0);
  assert.equal(request("192.0.2.4", "eve@example.test", ""), 60);
  now += minute - 1000;
  assert.equal(request("192.0.2.4", "eve@example.test", ""), 1);
  now += 1000;
  assert.equal(request("192.0.2.4", "eve@example.test", ""), 0);
});

test("bounded identity store refuses overflow without evicting active buckets", () => {
  const store = bucketStore(2);
  const first = store.get("first", 0, 1000)!;
  first.pending++;
  assert.ok(store.get("second", 0, 1000));
  assert.equal(store.get("overflow", 0, 1000), undefined);
  assert.equal(store.size(), 2);
  assert.ok(store.get("third", 1000, 1000));
  assert.equal(store.get("first", 1000, 1000), first);
  assert.equal(store.size(), 2);
});

test("auth work queue bounds active and waiting requests and reports temporary overload", async () => {
  const app = express();
  const queue = authWorkQueue(1, 2);
  let release!: () => void, active = 0, peak = 0;
  const held = new Promise<void>(resolve => release = resolve);
  app.post("/", queue(async (_req, res) => {
    active++;
    peak = Math.max(peak, active);
    await held;
    active--;
    res.sendStatus(200);
  }));
  app.use(errorHandler);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = "http://127.0.0.1:" + (server.address() as {port:number}).port;
  try {
    const requests = Array.from({ length: 4 }, () => fetch(url, { method: "POST" }));
    const overload = await Promise.race(requests);
    assert.equal(overload.status, 429);
    assert.equal(overload.headers.get("Retry-After"), "2");
    release();
    const responses = await Promise.all(requests);
    await Promise.all(responses.map(res => res.text()));
    assert.deepEqual(responses.map(res => res.status).sort(), [200, 200, 200, 429]);
    assert.equal(peak, 1);
  } finally {
    release();
    server.close();
    await once(server, "close");
  }
});
