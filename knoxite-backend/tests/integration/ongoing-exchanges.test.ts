import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { PrismaClient, SwapStatus } from "@prisma/client";
import bcrypt from "bcrypt";
import { createApp } from "../../app";
import { loadConfig } from "../../lib/config";
import { requireOwnedFixtureDatabase } from "./fixtureDatabase";

test("ongoing exchange directory is admin-only, paginated, and based on recorded bilateral confirmations", async () => {
  const db = new PrismaClient({ datasources: { db: { url: requireOwnedFixtureDatabase() } } });
  const config = loadConfig({
    JWT_SECRET: "synthetic-ongoing-exchange-fixture".repeat(3),
    INSTITUTION_EMAIL_DOMAINS: "fixture.example",
  });
  const server = createApp(db, config).listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api`;
    const password = "synthetic-exchange-password";
    const passwordHash = await bcrypt.hash(password, 4);
    const [admin, requester, receiver, other] = await Promise.all([
      db.user.create({ data: { name: "Fixture Administrator", email: "fixtureadminlag@fixture.example", passwordHash,
        role: "ADMIN", avatarUrl: "https://fixture.example/admin-private-avatar.png", emailVerifiedAt: new Date() } }),
      db.user.create({ data: { name: "Mika Directory Fixture", email: "fixturemikalag@fixture.example", passwordHash,
        avatarUrl: "https://fixture.example/student-avatar.png", emailVerifiedAt: new Date() } }),
      db.user.create({ data: { name: "Andrei Directory Fixture", email: "fixtureandreilag@fixture.example", avatarUrl: "" } }),
      db.user.create({ data: { name: "Other Directory Fixture", email: "fixtureotherlag@fixture.example" } }),
    ]);
    const [python, web] = await Promise.all([
      db.skill.create({ data: { name: "Fixture Python Basics", category: "technology" } }),
      db.skill.create({ data: { name: "Fixture Web Design", category: "technology" } }),
    ]);
    const now = Date.now();
    const days = (offset: number) => new Date(now + offset * 86400_000);
    const agreedAt = days(-6), latestConfirmedAt = days(-3), upcomingAt = days(3);
    const seed = { requesterId: requester.id, receiverId: receiver.id, offeredSkillId: python.id, wantedSkillId: web.id };
    const ongoing = await db.swap.create({ data: { ...seed, status: "CONFIRMED", integrityVerified: true, createdAt: days(-2),
      requesterApprovedAt: days(-7), receiverApprovedAt: agreedAt, sessions: 4, requesterSessions: 2, receiverSessions: 1 } });
    const legacy = await db.swap.create({ data: { ...seed, requesterId: other.id, status: "CONFIRMED", createdAt: days(-4),
      sessions: 2, requesterSessions: 2, receiverSessions: 2 } });
    await db.swap.createMany({ data: [
      ...Array.from({ length: 10 }, (_, index) => ({ ...seed, requesterId: other.id, status: SwapStatus.CONFIRMED,
        createdAt: days(-8 - index) })),
      ...[SwapStatus.PENDING_AGREEMENT, SwapStatus.COMPLETED, SwapStatus.CANCELLED].map(status => ({ ...seed, status })),
    ] });
    await db.sessionConfirmation.createMany({ data: [
      { swapId: ongoing.id, sessionNumber: 1, participantId: requester.id, confirmedAt: days(-4) },
      { swapId: ongoing.id, sessionNumber: 1, participantId: receiver.id, confirmedAt: latestConfirmedAt },
      { swapId: ongoing.id, sessionNumber: 2, participantId: requester.id, confirmedAt: days(-2) },
      { swapId: ongoing.id, sessionNumber: 3, participantId: admin.id, confirmedAt: days(-1) },
      { swapId: ongoing.id, sessionNumber: 5, participantId: requester.id, confirmedAt: days(-1) },
      { swapId: ongoing.id, sessionNumber: 5, participantId: receiver.id, confirmedAt: days(-1) },
    ] });
    await db.swapSession.createMany({ data: [
      { swapId: ongoing.id, sessionNumber: 2, scheduledAt: days(1), meetingLink: "https://fixture.example/private-meeting" },
      { swapId: ongoing.id, sessionNumber: 3, scheduledAt: upcomingAt, endsAt: new Date(+upcomingAt + 3600_000) },
      { swapId: ongoing.id, sessionNumber: 4, scheduledAt: days(-1) },
    ] });
    await db.message.create({ data: { swapId: ongoing.id, senderId: requester.id, receiverId: receiver.id, content: "Private chat fixture" } });

    async function login(email: string) {
      const response = await fetch(base + "/auth/login", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }),
      });
      assert.equal(response.status, 200);
      return (await response.json()).token as string;
    }
    const operator = await login(admin.email);
    const student = await login(requester.email);
    function read(path: string, token?: string, method = "GET") {
      return fetch(base + path, { method, headers: token ? { Authorization: `Bearer ${token}` } : {} });
    }
    const endpoint = "/admin/ongoing-exchanges";
    assert.equal((await read(endpoint)).status, 401);
    assert.equal((await read(endpoint, student)).status, 403);
    assert.equal((await read(endpoint, operator, "POST")).status, 404);
    assert.equal((await read(endpoint + "?page=0", operator)).status, 422);

    const snapshot = await db.swap.findMany({ orderBy: { id: "asc" } });
    const metrics = await (await read("/analytics", operator)).json();
    const response = await read(endpoint, operator);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    const page = await response.json();
    assert.equal(metrics.swapMetrics.activeSwaps, 12);
    assert.equal(page.ongoingTotal, metrics.swapMetrics.activeSwaps);
    assert.equal(page.total, 12);
    assert.equal(page.exchanges.length, 10);

    const [summary, historicalSummary] = page.exchanges;
    assert.deepEqual(summary, {
      participants: [
        { name: requester.name, avatarUrl: requester.avatarUrl, skill: python.name },
        { name: receiver.name, avatarUrl: "", skill: web.name },
      ],
      status: "Ongoing", agreedAt: agreedAt.toISOString(), sessionCount: 4, confirmedSessions: 1,
      latestConfirmed: { number: 1, confirmedAt: latestConfirmedAt.toISOString() },
      sessions: [
        { number: 1, requesterConfirmedAt: days(-4).toISOString(), receiverConfirmedAt: latestConfirmedAt.toISOString() },
        { number: 2, requesterConfirmedAt: days(-2).toISOString(), receiverConfirmedAt: null },
      ],
      upcoming: [{ number: 3, startsAt: upcomingAt.toISOString(), endsAt: new Date(+upcomingAt + 3600_000).toISOString() }],
    });
    assert.equal(historicalSummary.agreedAt, null);
    assert.equal(historicalSummary.confirmedSessions, 0);
    assert.equal(historicalSummary.sessionCount, 2);
    assert.equal(historicalSummary.latestConfirmed, null);
    assert.deepEqual(historicalSummary.sessions, []);

    for (const [value, expected] of [["mika", 1], ["andrei", 12], ["web design", 12], ["Python Basics", 12], ["%", 0]] as const) {
      const filtered = await (await read(endpoint + "?" + new URLSearchParams({ search: value }), operator)).json();
      assert.equal(filtered.total, expected, value);
      assert.equal(filtered.ongoingTotal, 12);
    }
    const second = await (await read(endpoint + "?page=2", operator)).json();
    assert.equal(second.page, 2);
    assert.equal(second.exchanges.length, 2);
    const clamped = await (await read(endpoint + "?page=99", operator)).json();
    assert.deepEqual(clamped, second);

    const serialized = JSON.stringify(page);
    for (const sensitive of [legacy.id, ongoing.id, requester.id, receiver.id, admin.id,
      requester.email, receiver.email, "Private chat fixture", "private-meeting", "admin-private-avatar"]) {
      assert.equal(serialized.includes(sensitive), false);
    }
    assert.deepEqual(await db.swap.findMany({ orderBy: { id: "asc" } }), snapshot);
    assert.equal(await db.sessionConfirmation.count(), 6);
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
    await db.$disconnect();
  }
});
