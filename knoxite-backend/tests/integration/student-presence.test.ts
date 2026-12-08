import test from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { createApp } from "../../app";
import { loadConfig } from "../../lib/config";
import { requireOwnedFixtureDatabase } from "./fixtureDatabase";

test("student presence uses authenticated sessions without renewing them", async () => {
  const url = requireOwnedFixtureDatabase(true);
  const db = new PrismaClient({ datasources: { db: { url } } });
  const restartedDb = new PrismaClient({ datasources: { db: { url } } });
  const config = loadConfig({
    JWT_SECRET: "synthetic-presence-test-jwt-secret".repeat(3),
    INSTITUTION_EMAIL_DOMAINS: "fixture.example",
    SESSION_TIMEOUTS_ENABLED: "true",
  });
  const servers: Server[] = [];
  const clients = new Set([db, restartedDb]);
  async function instance(client: PrismaClient) {
    const server = createApp(client, config).listen(0, "127.0.0.1");
    servers.push(server);
    clients.add(client);
    await once(server, "listening");
    const base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api`;
    return async function call(path: string, token?: string, body?: object, origin = config.origins[0]) {
      const response = await fetch(base + path, {
        method: body ? "POST" : "GET",
        headers: { Origin: origin, ...(body ? { "Content-Type": "application/json" } : {}),
          ...(token ? { Authorization: "Bearer " + token } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      return { status: response.status, data: response.status === 204 ? undefined : await response.json() };
    };
  }
  try {
    const password = "legacy-fixture-password";
    const passwordHash = await bcrypt.hash(password, 4);
    const student = await db.user.create({ data: { name: "Synthetic monitored student",
      email: "presencestudentlag@fixture.example", passwordHash, role: "USER", emailVerifiedAt: new Date() } });
    const admin = await db.user.create({ data: { name: "Synthetic administrator",
      email: "presenceadminlag@fixture.example", passwordHash, role: "ADMIN", emailVerifiedAt: new Date() } });
    const legacy = await instance(db);
    const login = async (email: string) => {
      const response = await legacy("/auth/login", undefined, { email, password });
      assert.equal(response.status, 200);
      return response.data.token as string;
    };
    const first = await login(student.email);
    const second = await login(student.email);
    const operator = await login(admin.email);
    const ids = `/admin/student-presence?ids=${student.id}`;
    assert.equal((await legacy(ids, operator)).data.presenceAvailable, false);
    assert.equal((await legacy("/auth/student-presence", first, {})).status, 503);
    const ledger = await db.$queryRaw`SELECT migration_name, checksum FROM _prisma_migrations ORDER BY migration_name`;
    const legacySessions = () => db.$queryRaw`
      SELECT id, userId, createdAt, expiresAt, revokedAt, lastInteractiveAt FROM AuthSession ORDER BY id`;
    const beforeMigration = await legacySessions();
    assert.equal(await db.authSession.count(), 3);
    await db.$executeRawUnsafe(readFileSync("prisma/additive/student-presence.sql", "utf8").trim().replace(/;$/, ""));
    assert.deepEqual(await legacySessions(), beforeMigration);
    const [column] = await db.$queryRaw<{ type: string; nullable: string }[]>`
      SELECT COLUMN_TYPE AS type, IS_NULLABLE AS nullable FROM information_schema.columns
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'AuthSession' AND COLUMN_NAME = 'lastPresenceAt'`;
    assert.deepEqual(column, { type: "datetime(3)", nullable: "YES" });
    const index = await db.$queryRaw<{ columnName: string; nonUnique: bigint }[]>`
      SELECT COLUMN_NAME AS columnName, NON_UNIQUE AS nonUnique FROM information_schema.statistics
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'AuthSession' AND INDEX_NAME = 'AuthSession_lastPresenceAt_idx'`;
    assert.deepEqual(index.map(row => [row.columnName, Number(row.nonUnique)]), [["lastPresenceAt", 1]]);
    const active = await instance(restartedDb);
    assert.equal((await active(ids, first)).status, 403);
    assert.equal((await active("/auth/student-presence", operator, {})).status, 403);
    assert.equal((await active("/auth/student-presence", first, {}, "https://invalid.example")).status, 403);
    assert.equal((await active("/auth/student-presence", first, { interaction: "stay" })).status, 422);
    assert.equal((await active(ids, operator)).data.activities[student.id].activity, "OFFLINE");
    const before = (await active("/auth/session-status", first)).data;
    assert.equal(before.studentPresence, true);
    assert.equal((await active("/auth/student-presence", first, {})).status, 204);
    const after = (await active("/auth/session-status", first)).data;
    assert.equal(after.idleExpiresAt, before.idleExpiresAt);
    assert.equal(after.absoluteExpiresAt, before.absoluteExpiresAt);
    const firstSeen = (await active(ids, operator)).data.activities[student.id];
    assert.equal(firstSeen.activity, "ONLINE");
    assert.ok(Number.isFinite(Date.parse(firstSeen.lastSeenAt)));
    assert.equal((await active("/auth/student-presence", first, {})).status, 204);
    assert.deepEqual((await active(ids, operator)).data.activities[student.id], firstSeen);
    const filtered = await active("/admin/users?role=USER&activity=ONLINE", operator);
    assert.deepEqual(filtered.data.users.map((user: { id: string }) => user.id), [student.id]);
    assert.equal((await active("/auth/student-presence", second, {})).status, 204);
    assert.equal((await active("/auth/logout", first, {})).status, 200);
    const restarted = await instance(new PrismaClient({ datasources: { db: { url } } }));
    assert.equal((await restarted(ids, operator)).data.activities[student.id].activity, "ONLINE");
    const secondSession = (jwt.decode(second) as { jti: string }).jti;
    // A closed browser or lost connection simply stops heartbeats.
    await db.$executeRaw`UPDATE AuthSession SET lastPresenceAt = TIMESTAMPADD(SECOND, -91, UTC_TIMESTAMP(3)) WHERE id = ${secondSession}`;
    const offline = (await restarted(ids, operator)).data.activities[student.id];
    assert.equal(offline.activity, "OFFLINE");
    assert.ok(offline.lastSeenAt);
    assert.equal((await active("/auth/student-presence", second, {})).status, 204);
    await db.user.update({ where: { id: student.id }, data: { isSuspended: true } });
    assert.equal((await active(ids, operator)).data.activities[student.id].activity, "OFFLINE");
    assert.equal((await active("/auth/student-presence", second, {})).status, 403);
    await db.user.update({ where: { id: student.id }, data: { isSuspended: false } });
    await db.$executeRaw`UPDATE AuthSession SET lastInteractiveAt = TIMESTAMPADD(MINUTE, -31, UTC_TIMESTAMP(3)) WHERE id = ${secondSession}`;
    assert.equal((await active("/auth/student-presence", second, {})).status, 401);
    assert.equal((await active(ids, operator)).data.activities[student.id].activity, "OFFLINE");
    assert.deepEqual(await db.$queryRaw`SELECT migration_name, checksum FROM _prisma_migrations ORDER BY migration_name`, ledger);
  } finally {
    await Promise.all(servers.map(server => new Promise<void>(resolve => server.close(() => resolve()))));
    await Promise.all([...clients].map(client => client.$disconnect()));
  }
});
