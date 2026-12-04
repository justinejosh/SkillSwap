import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import type { PrismaClient } from "@prisma/client";
import { swapRouters } from "../routes/swaps";
import type { AppConfig } from "../lib/config";
import { errorHandler } from "../lib/http";

test("session route records Sessions 1 and 2 for both participants with server timestamps", async () => {
  const started = new Date(Date.now() - 2000);
  const swap = { id: "isolated", requesterId: "a", receiverId: "b", status: "CONFIRMED",
    integrityVerified: true, requesterApprovedAt: started, receiverApprovedAt: started,
    requesterSessions: 0, receiverSessions: 0, sessions: 2, agreementVersion: 2, duration: null };
  type Confirmation = { participantId: string; sessionNumber: number; actualCompletedAt: Date };
  const confirmations: Confirmation[] = [];
  const db = {
    $queryRaw: async () => [],
    $transaction: async (work: (tx: unknown) => Promise<unknown>) => work(db),
    swap: {
      findUnique: async () => ({ ...swap }),
      update: async ({ data }: { data: Partial<Record<"requesterSessions" | "receiverSessions", { increment: number }>> }) => {
        for (const field of ["requesterSessions", "receiverSessions"] as const) swap[field] += data[field]?.increment || 0;
        return { ...swap };
      },
    },
    swapSession: { findUnique: async () => null },
    sessionConfirmation: {
      findUnique: async ({ where }: { where: { swapId_participantId_sessionNumber: Confirmation } }) => {
        const key = where.swapId_participantId_sessionNumber;
        return confirmations.find(row => row.participantId === key.participantId && row.sessionNumber === key.sessionNumber) || null;
      },
      create: async ({ data }: { data: Confirmation }) => { confirmations.push(data); return data; },
    },
  };
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { req.userId = req.get("X-Fixture-Actor"); req.userRole = "USER"; next(); });
  app.use("/swaps", swapRouters(db as unknown as PrismaClient, {} as AppConfig).swaps);
  app.use(errorHandler);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = "http://127.0.0.1:" + (server.address() as { port: number }).port;
  const post = async (actor: string, sessionNumber: number, expected: number, extra = {}) => {
    const response = await fetch(base + "/swaps/isolated/log-session", {
      method: "POST", headers: { "X-Fixture-Actor": actor, "Content-Type": "application/json" },
      body: JSON.stringify({ sessionNumber, completedNow: true, ...extra }),
    });
    const body = await response.json();
    assert.equal(response.status, expected, JSON.stringify(body));
    return body;
  };
  try {
    await post("outsider", 1, 403);
    await post("a", 2, 422);
    await post("a", 1, 422, { completedAt: started.toISOString() });
    for (const session of [1, 2]) {
      const a = await post("a", session, 200);
      assert.equal(a.requesterSessions, session);
      assert.equal(a.receiverSessions, session - 1);
      await post("a", session, 200);
      const b = await post("b", session, 200);
      assert.equal(b.requesterSessions, session);
      assert.equal(b.receiverSessions, session);
    }
    assert.equal(confirmations.length, 4);
    assert(confirmations.every(row => +row.actualCompletedAt >= +started && +row.actualCompletedAt <= Date.now()));
  } finally { server.close(); await once(server, "close"); }
});
