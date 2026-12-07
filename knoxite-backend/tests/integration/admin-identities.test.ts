import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcrypt";
import { createApp } from "../../app";
import { loadConfig } from "../../lib/config";
import { namedAdministrators } from "../../lib/adminLogin";
import { provisionNamedAdministrator } from "../../services/adminRecovery";
import { seedAcademicCatalog } from "../../services/academics";
import { requireOwnedFixtureDatabase } from "./fixtureDatabase";

test("four named administrators provision separately, verify contacts, recover and retain audit identity", async () => {
  const db = new PrismaClient({ datasources: { db: { url: requireOwnedFixtureDatabase(true) } } });
  const config = loadConfig({
    JWT_SECRET: "synthetic-admin-recovery-fixture".repeat(3), INSTITUTION_EMAIL_DOMAINS: "fixture.example",
    EMAIL_VERIFICATION_REQUIRED: "true",
  });
  const mail: { to: string; link: string }[] = [];
  const server = createApp(db, config, async (to, link) => { mail.push({ to, link }); }).listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    await db.$executeRawUnsafe(readFileSync("prisma/additive/admin-recovery-contact.sql", "utf8").trim().replace(/;$/, ""));
    await seedAcademicCatalog(db);
    const program = await db.program.findFirstOrThrow({ include: { yearLevels: true } });
    const year = program.yearLevels[0];
    const studentEmail = "syntheticstudentlag@fixture.example";
    const studentPassword = "synthetic-student-password";
    const avatarUrl = "https://fixture.example/avatar.png";
    const student = await db.user.create({ data: {
      email: studentEmail, name: "Synthetic student", role: "USER", programId: program.id,
      yearLevelId: year.id, emailVerifiedAt: new Date(), passwordHash: await bcrypt.hash(studentPassword, 4), avatarUrl,
    } });
    const base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api`;
    async function request(path: string, body?: unknown, token?: string, method = "POST") {
      const response = await fetch(base + path, { method, headers: {
        "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}),
      }, body: body == null ? undefined : JSON.stringify(body) });
      return { status: response.status, data: response.status === 204 ? null : await response.json() };
    }
    const login = (email: string, password: string) => request("/auth/login", { email, password });
    const mailToken = () => new URLSearchParams(new URL(mail.at(-1)!.link).hash.slice(1)).get("token");
    const studentLogin = await login(studentEmail, studentPassword);
    assert.equal(studentLogin.status, 200);
    assert.equal((await request("/admin/users", undefined, studentLogin.data.token, "GET")).status, 403);
    assert.equal((await request("/auth/admin-recovery", undefined, studentLogin.data.token, "GET")).status, 403);
    assert.equal((await request("/auth/register", { name: "Synthetic", email: "justine@knoxite.admin", password: studentPassword, role: "ADMIN" })).status, 422);
    const ids = new Set<string>();
    for (const [index, loginId] of Object.keys(namedAdministrators).entries()) {
      const recoveryEmail = index === 0 ? studentEmail : `synthetic-admin-${index}@fixture.example`;
      const initialPassword = `synthetic-distinct-initial-${index}`;
      const input = { loginId, recoveryEmail, initialPassword };
      const created = await provisionNamedAdministrator(db, input);
      ids.add(created.id);
      assert.equal(created.created, true);
      assert.deepEqual(await provisionNamedAdministrator(db, { ...input, loginId: loginId.toUpperCase() }), { id: created.id, created: false });
      await assert.rejects(provisionNamedAdministrator(db, { ...input, recoveryEmail: "collision@fixture.example" }));
      const unverifiedCount = mail.length;
      assert.equal((await request("/auth/request-password-reset", { email: loginId })).status, 202);
      assert.equal(mail.length, unverifiedCount);
      const first = await login(loginId.toUpperCase(), initialPassword);
      assert.equal(first.status, 200);
      assert.equal(first.data.user.id, created.id);
      const session = first.data.token;
      assert.equal((await request("/auth/admin-recovery/verify-request", { currentPassword: "wrong" }, session)).status, 403);
      assert.equal((await request("/auth/admin-recovery/verify-request", { currentPassword: initialPassword }, session)).status, 202);
      assert.equal(mail.at(-1)?.to, recoveryEmail);
      const verification = mailToken();
      const replacement = `synthetic-distinct-replacement-${index}`;
      assert.equal((await request("/auth/reset-password", { token: verification, newPassword: replacement })).status, 422);
      assert.equal((await request("/auth/verify-email", { token: verification })).status, 200);
      assert.equal((await request("/auth/verify-email", { token: verification })).status, 422);
      const named = await db.user.findUniqueOrThrow({ where: { id: created.id } });
      assert.equal(named.emailVerifiedAt, null);
      assert.equal(named.role, "ADMIN");
      assert.equal((await request("/auth/request-password-reset", { email: loginId })).status, 202);
      assert.equal(mail.at(-1)?.to, recoveryEmail);
      const reset = mailToken();
      assert.equal((await request("/auth/reset-password", { token: reset, newPassword: replacement })).status, 200);
      assert.equal((await request("/auth/reset-password", { token: reset, newPassword: replacement })).status, 422);
      assert.equal((await request("/admin/users", undefined, session, "GET")).status, 401);
      const next = await login(loginId, replacement);
      assert.equal(next.status, 200);
      assert.equal(next.data.user.id, created.id);
      const change = { newPassword: `synthetic-final-password-${index}`, confirmPassword: `synthetic-final-password-${index}` };
      assert.equal((await request("/auth/password", { currentPassword: "wrong", ...change }, next.data.token)).status, 403);
      assert.equal((await request("/auth/password", { currentPassword: replacement, ...change, confirmPassword: "wrong" }, next.data.token)).status, 422);
      assert.equal((await request("/auth/password", { currentPassword: replacement, ...change }, next.data.token)).status, 200);
      assert.equal((await request("/admin/users", undefined, next.data.token, "GET")).status, 401);
      const final = await login(loginId, change.newPassword);
      assert.equal(final.status, 200);
      assert.equal(final.data.user.id, created.id);
      const directory = await request(`/admin/users?role=USER&programId=${program.id}&yearLevelId=${year.id}`, undefined, final.data.token, "GET");
      assert.equal(directory.status, 200);
      assert.equal(directory.data.total, 1);
      const row = directory.data.users[0];
      assert.equal(row.id, student.id);
      assert.equal(row.program.code, program.code);
      assert.equal(row.yearLevel.name, year.name);
      assert.equal(row.activity, "UNAVAILABLE");
      assert.equal(row.accountStatus, "Not suspended");
      for (const field of ["passwordHash", "avatarUrl", "authSessions", "emailVerifiedAt", "recoveryEmail"]) assert.equal(row[field], undefined);
      await db.user.update({ where: { id: student.id }, data: { avatarUrl } });
      assert.equal((await request(`/admin/users/${student.id}/avatar`, {
        reason: "SPAM", fingerprint: createHash("sha256").update(avatarUrl).digest("hex"),
      }, final.data.token, "DELETE")).status, 204);
      assert.equal(await db.adminAudit.count({ where: { administratorId: created.id, subjectUserId: student.id } }), 1);
    }
    assert.equal(ids.size, 4);
    assert.equal((await login(studentEmail, studentPassword)).data.user.id, student.id);
    assert.deepEqual(await db.user.findUniqueOrThrow({ where: { id: student.id } }), { ...student, avatarUrl: null });
    assert.ok(mail.every(message => !message.to.endsWith("@knoxite.admin")));
  } finally {
    if (server.listening) { server.close(); await once(server, "close"); }
    await db.$disconnect();
  }
});
