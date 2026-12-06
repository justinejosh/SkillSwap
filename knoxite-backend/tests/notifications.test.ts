import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import type { PrismaClient } from "@prisma/client";
import { notificationsRouter } from "../routes/notifications";
import { errorHandler } from "../lib/http";

test("notification feed uses the authenticated recipient and only emits committed milestones", async () => {
  const at = new Date("2026-12-04T00:00:00Z");
  const scoped = { OR: [{ requesterId: "student" }, { receiverId: "student" }] };
  let bilateral = false;
  const swap = { id: "swap", integrityVerified: true, requesterId: "student", receiverId: "peer", agreementVersion: 2,
    requesterApprovedAt: null, receiverApprovedAt: at, completedAt: null, sessions: 2,
    requesterSessions: 2, receiverSessions: 2, sessionLogs: [{ confirmedAt: at }], reviews: [] };
  const db = {
    swapRequest: { findMany: async ({ where }: any) => {
      if (where.receiverId === "student") return [{ id: "incoming", createdAt: at }];
      assert.equal(where.requesterId, "student");
      return [{ id: "accepted", status: "ACCEPTED", updatedAt: at, linkedSwap: { id: "swap" } },
        { id: "declined", status: "REJECTED", updatedAt: at, linkedSwap: null }];
    } },
    swap: { findMany: async ({ where }: any) => {
      assert.deepEqual(where, { ...scoped, integrityVerified: true });
      return [{ ...swap, status: bilateral ? "CONFIRMED" : "PENDING_AGREEMENT", requesterApprovedAt: bilateral ? at : null }];
    } },
    message: { findMany: async ({ where }: any) => {
      assert.deepEqual(where, { receiverId: "student", senderId: { not: "student" }, swap: { ...scoped, integrityVerified: true } });
      return [{ id: "message", senderId: "peer", swapId: "swap", createdAt: at, sender: { name: "Synthetic Peer" }, swap: { status: "CONFIRMED" }, seenAt: bilateral ? at : null }];
    } },
    comment: { findMany: async ({ where }: any) => {
      assert.deepEqual(where, { authorId: { not: "student" }, post: { authorId: "student" } });
      return [{ id: "comment", postId: "thread", createdAt: at }];
    } },
    sessionConfirmation: { findMany: async ({ where }: any) => {
      assert.deepEqual(where, { participantId: { not: "student" }, swap: { ...scoped, integrityVerified: true } });
      return [{ id: "session", swapId: "swap", sessionNumber: 2, confirmedAt: at }];
    } },
    adminAudit: { findMany: async () => [] },
    notificationState: { findMany: async () => [] },
  };
  const app = express();
  app.use((req, _res, next) => { req.userId = "student"; req.userRole = "USER"; next(); });
  app.use("/notifications", notificationsRouter(db as unknown as PrismaClient));
  app.use(errorHandler);
  const server = app.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const endpoint = "http://127.0.0.1:" + (server.address() as { port: number }).port + "/notifications?userId=other";
    async function read() {
      const response = await fetch(endpoint);
      assert.equal(response.status, 200);
      return (await response.json() as { events: { kind: string; id: string; href: string; title: string; read: boolean }[] }).events;
    }
    const first = await read();
    assert.deepEqual(first.map(event => event.kind).sort(), ["accepted","approval","comment","declined","incoming","message","session"]);
    assert.equal(first.find(event => event.kind === "message")?.title, "New message from Synthetic Peer");
    assert.equal(first.find(event => event.kind === "message")?.read, false);
    bilateral = true;
    const second = await read();
    assert.equal(second.find(event => event.kind === "message")?.read, true);
    assert.equal(second.find(event => event.kind === "active")?.href, "/chat?partnerId=peer&swapId=swap");
    assert.equal(second.find(event => event.kind === "review")?.href, "/reputation?swapId=swap&partnerId=peer");
    assert.equal(new Set(second.map(event => event.id)).size, second.length);
    assert.deepEqual(await read(), second);
  } finally { server.close(); await once(server, "close"); }
});
