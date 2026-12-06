import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import test from "node:test";
import bcrypt from "bcrypt";
import { PrismaClient } from "@prisma/client";
import type { TokenPayload } from "google-auth-library";
import { createApp } from "../../app";
import { loadConfig } from "../../lib/config";
import { HttpError } from "../../lib/http";
import { seedAcademicCatalog } from "../../services/academics";
import { issueSession } from "../../services/authSessions";
import { assertRuntimeSchema } from "../../services/schemaReadiness";
import { loadUserMetrics } from "../../services/userMetrics";
import { restrictionKeyId } from "../../services/deletedAccounts";
import { googleTestEnvironment } from "../googleFixture";
import { requireOwnedFixtureDatabase } from "./fixtureDatabase";

test("account deletion and confidential safety cancellation on independently disposable MySQL", async t => {
  const db = new PrismaClient({ datasources: { db: { url: requireOwnedFixtureDatabase() } } });
  t.after(() => db.$disconnect());
  const env = googleTestEnvironment();
  const key = randomBytes(48).toString("hex");
  const config = loadConfig({ ...env, ACCOUNT_DELETION_ENABLED: "true",
    ACCOUNT_DELETION_PRIVACY_REVIEW_REFERENCE: "DISPOSABLE TEST ONLY", ACCOUNT_DELETION_REPORT_HOLD_DAYS: "3",
    ACCOUNT_DELETION_FINGERPRINT_KEY: key,
  });
  await assertRuntimeSchema(db, config);
  const password = "synthetic-password-proof";
  const hash = await bcrypt.hash(password, 4);
  await seedAcademicCatalog(db);
  const course = await db.program.findUniqueOrThrow({ where: { code: "BSCS" }, include: { yearLevels: true } });
  const academic = { programId: course.id, yearLevelId: course.yearLevels[0].id };
  const [learn, teach] = await Promise.all(["Practice SQL", "Practice TypeScript"].map(name => db.skill.create({ data: { name, category: "technology" } })));
  const create = async (name: string, role: "USER" | "ADMIN" = "USER", google = false) => {
    const user = await db.user.create({ data: { name, email: name.toLowerCase() + "lag@fixture.example", role, passwordHash: google ? null : hash, emailVerifiedAt: new Date(), ...academic } });
    const session = await db.$transaction(tx => issueSession(tx, config, user, "Synthetic test"));
    return { ...user, token: session.token };
  };
  type Student = Awaited<ReturnType<typeof create>>;
  const swap = (a: Student, b: Student, status: "CONFIRMED" | "COMPLETED" = "CONFIRMED") => db.swap.create({ data: {
    requesterId: a.id, receiverId: b.id, offeredSkillId: learn.id, wantedSkillId: teach.id, status, sessions: 1, integrityVerified: true,
    requesterApprovedAt: new Date(), receiverApprovedAt: new Date(),
    ...(status === "COMPLETED" ? { completedAt: new Date(), requesterSessions: 1, receiverSessions: 1 } : {}),
  } });
  const credentials = new Map<string, TokenPayload>();
  const listen = async (cfg = config) => {
    const server = createApp(db, cfg, async () => {}, undefined, async credential => {
      const claims = credentials.get(credential);
      if (!claims) throw new HttpError(401, "Synthetic proof rejected.");
      return claims;
    }).listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(async () => { server.close(); await once(server, "close"); });
    const base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api`;
    return async (path: string, method = "GET", token?: string, body?: unknown, status?: number) => {
      const response = await fetch(base + path, { method, headers: {
        Origin: config.origins[0], ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body ? { "Content-Type": "application/json" } : {}),
      }, body: body ? JSON.stringify(body) : undefined });
      const json = response.status === 204 ? undefined : await response.json();
      if (status !== undefined) assert.equal(response.status, status, `${method} ${path}: ${JSON.stringify(json)}`);
      return { status: response.status, json };
    };
  };
  const call = await listen();
  const register = (email: string) => ({ name: "New synthetic student", email, password, ...academic, termsAccepted: true, noticeVersion: config.registrationConsent!.version });
  const proof = { confirmation: "DELETE", currentPassword: password };
  const partner = await create("Partner");
  const admin = await create("Admin", "ADMIN");
  await t.test("deletion is reauthenticated and atomic with historical outcomes preserved and pending interactions closed", async () => {
    const student = await create("Deleter");
    const secondSession = await db.$transaction(tx => issueSession(tx, config, student, "Second tab"));
    const active = await swap(student, partner);
    const done = await swap(student, partner, "COMPLETED");
    await db.review.createMany({ data: [
      { swapId: done.id, reviewerId: student.id, revieweeId: partner.id, rating: 4, isValidated: true },
      { swapId: done.id, reviewerId: partner.id, revieweeId: student.id, rating: 5, isValidated: true },
    ] });
    const pending = await db.swapRequest.create({ data: { requesterId: student.id, receiverId: partner.id, offeredSkillId: learn.id, wantedSkillId: teach.id, message: "Synthetic pending request", meetingLink: "https://fixture.invalid/obsolete" } });
    const session = await db.swapSession.create({ data: { swapId: active.id, sessionNumber: 1, scheduledAt: new Date(), meetingLink: "https://fixture.invalid/session" } });
    await call("/account/deletion", "POST", undefined, proof, 401);
    await call("/account/deletion", "POST", admin.token, proof, 403);
    await call("/account/deletion", "POST", student.token, { ...proof, currentPassword: "wrong" }, 403);
    await call("/account/deletion", "POST", student.token, { ...proof, userId: partner.id }, 422);
    await call("/account/deletion", "POST", student.token, { ...proof, confirmation: "delete" }, 422);

    const rollbackStudent = await create("Rollback");
    const rollbackSwap = await swap(rollbackStudent, partner);
    await db.accountDeletion.create({ data: { userId: rollbackStudent.id, policyReference: "Injected unique constraint failure" } });
    await call("/account/deletion", "POST", rollbackStudent.token, proof, 409);
    assert.equal((await db.user.findUniqueOrThrow({ where: { id: rollbackStudent.id } })).email, rollbackStudent.email);
    assert.equal((await db.swap.findUniqueOrThrow({ where: { id: rollbackSwap.id } })).status, "CONFIRMED");
    assert.equal(await db.authSession.count({ where: { userId: rollbackStudent.id } }), 1);

    const attempts = await Promise.all([student.token, secondSession.token].map(token => call("/account/deletion", "POST", token, proof)));
    assert.equal(attempts.filter(attempt => attempt.status === 204).length, 1);
    assert.ok(attempts.every(attempt => [204, 401, 403, 409].includes(attempt.status)), JSON.stringify(attempts));
    await call("/profile", "GET", secondSession.token, undefined, 401);
    await call("/auth/login", "POST", undefined, { email: student.email, password }, 401);
    await call(`/users/${student.id}/profile`, "GET", partner.token, undefined, 404);
    await call("/chat/send", "POST", partner.token, { swapId: active.id, receiverId: student.id, content: "Blocked message" }, 409);
    assert.equal(await db.authSession.count({ where: { userId: student.id } }), 0);
    const saved = await db.swap.findUniqueOrThrow({ where: { id: active.id }, include: { cancellation: true } });
    assert.equal(saved.cancellation?.classification, "ACCOUNT_DELETION");
    const closedRequest = await db.swapRequest.findUniqueOrThrow({ where: { id: pending.id } });
    assert.equal(closedRequest.meetingLink, null);
    assert.equal(closedRequest.message, null);
    assert.equal((await db.swapSession.findUniqueOrThrow({ where: { id: session.id } })).meetingLink, null);
    await call("/reports", "POST", partner.token, { targetId: student.id, reason: "OTHER", description: "Unavailable target" }, 404);
    assert.equal(await db.review.count({ where: { swapId: done.id } }), 2);
    const metrics = (await loadUserMetrics(db, [partner.id])).get(partner.id)!;
    assert.equal(metrics.completionRate, 1);
    assert.equal(metrics.uniqueConcludedPartners, 1);
    const notifications = (await call("/notifications", "GET", partner.token, undefined, 200)).json;
    assert.ok(notifications.events.some((event: { id: string }) => event.id === "cancelled:" + active.id));
    await call("/auth/register", "POST", undefined, register(student.email), 201);
  });

  await t.test("unresolved reports create keyed holds that remain effective with deletion disabled", async () => {
    const student = await create("Restricted");
    const report = await db.userReport.create({ data: { reporterId: partner.id, targetId: student.id, reason: "HARASSMENT", description: "Synthetic private report" } });
    const [deletion, racingRegistration] = await Promise.all([
      call("/account/deletion", "POST", student.token, proof),
      call("/auth/register", "POST", undefined, register(student.email)),
    ]);
    assert.equal(deletion.status, 204);
    assert.ok([403, 409].includes(racingRegistration.status), JSON.stringify(racingRegistration));
    assert.equal(await db.user.count({ where: { email: student.email } }), 0);
    const disabled = loadConfig({ ...env, ACCOUNT_DELETION_FINGERPRINT_KEY: key });
    const disabledApp = await listen(disabled);
    await assertRuntimeSchema(db, disabled);
    await assert.rejects(() => assertRuntimeSchema(db, loadConfig(env)), /existing fingerprint key/);
    assert.equal((await disabledApp("/account/deletion", "GET", partner.token, undefined, 200)).json.enabled, false);
    await disabledApp("/account/deletion", "POST", partner.token, proof, 503);
    await disabledApp("/auth/register", "POST", undefined, register(student.email), 403);
    const hold = await db.identityRestriction.findFirstOrThrow({ where: { userId: student.id } });
    assert.match(hold.fingerprint, /^[a-f0-9]{64}$/);
    assert.ok(!JSON.stringify(hold).includes(student.email));
    await call(`/admin/reports/${report.id}`, "PATCH", admin.token, { status: "DISMISSED", resolution: "Synthetic review closed." }, 200);
    assert.equal(await db.identityRestriction.count({ where: { userId: student.id } }), 0);
    await disabledApp("/auth/register", "POST", undefined, register(student.email), 201);

    const retainedStudent = await create("Retained");
    const retainedReport = await db.userReport.create({ data: {
      reporterId: partner.id, targetId: retainedStudent.id, reason: "HARASSMENT", description: "Separate synthetic finding",
    } });
    await call("/account/deletion", "POST", retainedStudent.token, proof, 204);
    await call(`/admin/reports/${retainedReport.id}`, "PATCH", admin.token, {
      status: "RESOLVED", resolution: "Synthetic approved finding", retainIdentityRestriction: true,
    }, 200);
    await disabledApp("/auth/register", "POST", undefined, register(retainedStudent.email), 403);
    await db.identityRestriction.updateMany({ where: { userId: retainedStudent.id }, data: { expiresAt: new Date(0) } });
    await disabledApp("/auth/register", "POST", undefined, register(retainedStudent.email), 201);
    await call("/admin/identity-restrictions/cleanup", "POST", admin.token, { confirm: true }, 200);
    assert.equal(await db.identityRestriction.count({ where: { userId: retainedStudent.id } }), 0);
  });

  await t.test("restriction cleanup is authorized, dry-run by default, bounded and audited atomically", async () => {
    const endpoint = "/admin/identity-restrictions/cleanup";
    const identities = Array.from({ length: 103 }, () => randomUUID());
    await db.user.createMany({ data: identities.map(id => ({ id, name: "Synthetic cleanup fixture", email: `${id}@fixture.example` })) });
    await db.identityRestriction.createMany({ data: identities.map((userId, index) => ({
      userId, kind: "EMAIL", fingerprint: createHash("sha256").update(userId).digest("hex"), keyId: restrictionKeyId(key),
      expiresAt: index === 102 ? new Date(Date.now() + 86_400_000) : new Date(0),
    })) });
    const audits = () => db.adminAudit.findMany({ where: { action: "CLEANUP_IDENTITY_RESTRICTIONS" }, orderBy: { createdAt: "asc" } });
    const initialAudits = (await audits()).length;
    await call(endpoint, "POST", undefined, { confirm: true }, 401);
    await call(endpoint, "POST", partner.token, { confirm: true }, 403);
    await call(endpoint, "POST", admin.token, { confirm: "true" }, 422);
    await call(endpoint, "POST", admin.token, { confirm: true, userId: identities[0] }, 422);
    for (const body of [undefined, {}, { confirm: false }]) {
      assert.deepEqual((await call(endpoint, "POST", admin.token, body, 200)).json, { eligible: 102, removed: 0, limit: 100 });
    }
    assert.equal(await db.identityRestriction.count(), 103);
    assert.equal((await audits()).length, initialAudits);

    const infrastructure = require("../../../development/fourBlockersEnvironment.cjs");
    const owned = infrastructure.open(process.env.KNOXITE_CI_FIXTURE_MANIFEST);
    const owner = new PrismaClient({ datasources: { db: { url: owned.url } } });
    try {
      // This disposable-only constraint forces the audit write to fail after DELETE.
      await owner.$executeRaw`ALTER TABLE AdminAudit ADD CONSTRAINT SyntheticRestrictionAudit CHECK (action <> 'CLEANUP_IDENTITY_RESTRICTIONS' OR explanation <> 'Removed 100 expired registration restrictions.')`;
      try {
        await call(endpoint, "POST", admin.token, { confirm: true }, 500);
        assert.equal(await db.identityRestriction.count(), 103);
        assert.equal((await audits()).length, initialAudits);
      } finally { await owner.$executeRaw`ALTER TABLE AdminAudit DROP CHECK SyntheticRestrictionAudit`; }
    } finally { await owner.$disconnect(); }

    for (const [eligible, removed] of [[102, 100], [2, 2], [0, 0]]) {
      assert.deepEqual((await call(endpoint, "POST", admin.token, { confirm: true }, 200)).json, { eligible, removed, limit: 100 });
    }
    const remaining = await db.identityRestriction.findMany({ select: { userId: true } });
    assert.deepEqual(remaining, [{ userId: identities.at(-1) }]);
    const recorded = (await audits()).slice(initialAudits);
    assert.deepEqual(recorded.map(row => row.explanation), [100, 2].map(count => `Removed ${count} expired registration restrictions.`));
    for (const row of recorded) {
      assert.equal(row.administratorId, admin.id);
      assert.equal(row.subjectUserId, null);
      assert.equal(row.reportId, null);
    }
  });

  await t.test("Google deletion uses fresh, same-session, expiring, nonce-bound proof", async () => {
    const student = await create("Googleonly", "USER", true);
    const subject = "case-sensitive-synthetic-subject";
    await db.externalIdentity.create({ data: { userId: student.id, provider: "GOOGLE", subject, verifiedEmail: student.email,
      hostedDomain: config.google.hostedDomains[0], policyVersion: config.google.policyVersion } });
    const browserProof = randomBytes(32).toString("base64url");
    const challenge = () => call("/account/deletion/google/challenge", "POST", student.token, {
      browserProofHash: createHash("sha256").update(browserProof).digest("hex"),
    }, 200);
    const issue = (nonce: string, sub = subject) => {
      credentials.set(nonce, { iss: "accounts.google.com", aud: config.google.clientId, sub,
        email: student.email, email_verified: true, hd: config.google.hostedDomains[0],
        iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 60, nonce } as TokenPayload);
      return nonce;
    };
    const expired = (await challenge()).json;
    await db.googleAuthChallenge.update({ where: { id: expired.challengeId }, data: { expiresAt: new Date(0) } });
    await call("/account/deletion/google", "POST", student.token, { confirmation: "DELETE", browserProof, challengeId: expired.challengeId, credential: issue(expired.nonce) }, 422);
    const fresh = (await challenge()).json;
    const request = { confirmation: "DELETE", browserProof, challengeId: fresh.challengeId, credential: issue(fresh.nonce, subject.toUpperCase()) };
    await call("/account/deletion/google", "POST", student.token, request, 403);
    const anotherSession = await db.$transaction(tx => issueSession(tx, config, student, "Other tab"));
    await call("/account/deletion/google", "POST", anotherSession.token, request, 422);
    await call("/account/deletion/google", "POST", student.token, { ...request, credential: issue(fresh.nonce) }, 204);
    assert.equal(await db.externalIdentity.count({ where: { userId: student.id } }), 0);
    assert.equal(await db.googleAuthChallenge.count({ where: { userId: student.id } }), 0);
  });

  await t.test("safety cancellation is confidential, immediate and resolved once with participant-specific eligibility", async () => {
    const affected = await create("Affected"), other = await create("Reported");
    for (const outcome of ["MISCONDUCT_CONFIRMED", "INSUFFICIENT_EVIDENCE", "MALICIOUS_REPORT"] as const) {
      const exchange = await swap(affected, other);
      const request = await db.swapRequest.create({ data: {
        requesterId: affected.id, receiverId: other.id, offeredSkillId: learn.id, wantedSkillId: teach.id,
        status: "ACCEPTED", message: "Preserved original request evidence",
      } });
      await db.swap.update({ where: { id: exchange.id }, data: { requestId: request.id } });
      await db.message.create({ data: { swapId: exchange.id, senderId: other.id, receiverId: affected.id, content: "Synthetic preserved evidence" } });
      const path = `/swaps/${exchange.id}/safety-cancellation`;
      await call(path, "POST", partner.token, { description: "Unauthorized" }, 404);
      const cancel = await call(path, "POST", affected.token, { description: "Confidential fixture statement" }, 200);
      const retry = await call(path, "POST", affected.token, { description: "Retry" }, 200);
      assert.equal(cancel.json.reportId, retry.json.reportId);
      const casePath = `/admin/reports/${cancel.json.reportId}`;
      const details = await call(`/swaps/${exchange.id}`, "GET", other.token, undefined, 200);
      assert.equal(details.json.status, "CANCELLED");
      assert.ok(!JSON.stringify(details.json).includes(cancel.json.reportId));
      assert.ok(!JSON.stringify((await call("/reports", "GET", other.token, undefined, 200)).json).includes("Confidential"));
      assert.equal((await db.swapCancellation.findUniqueOrThrow({ where: { swapId: exchange.id } })).classification, "PENDING_SAFETY_REVIEW");
      await call(casePath + "/safety-evidence", "GET", other.token, undefined, 403);
      const evidence = (await call(casePath + "/safety-evidence", "GET", admin.token, undefined, 200)).json;
      assert.equal(evidence.messages.length, 1);
      assert.equal(evidence.requestMessage, "Preserved original request evidence");
      await call(casePath, "PATCH", admin.token, { status: "DISMISSED", resolution: "Wrong route" }, 409);
      const decisions = await Promise.all([1, 2].map(() => call(casePath + "/safety-decision", "PATCH", admin.token, { outcome, reason: "Reviewed synthetic evidence." })));
      assert.deepEqual(decisions.map(result => result.status).sort(), [200, 409]);
      assert.equal(await db.adminAudit.count({ where: { reportId: cancel.json.reportId, action: "SAFETY_CANCELLATION_REVIEW" } }), 1);
      const record = await db.swapCancellation.findUniqueOrThrow({ where: { swapId: exchange.id } });
      assert.equal(record.requesterEligible, outcome === "MALICIOUS_REPORT");
      assert.equal(record.receiverEligible, outcome === "MISCONDUCT_CONFIRMED");
    }
    const metrics = await loadUserMetrics(db, [affected.id, other.id]);
    assert.equal(metrics.get(affected.id)!.eligibleConcludedSwaps, 1);
    assert.equal(metrics.get(other.id)!.eligibleConcludedSwaps, 1);
    assert.equal(metrics.get(affected.id)!.uniqueCompletedPartners, 0);
    await call("/analytics", "GET", admin.token, undefined, 200);
    const ordinary = await swap(affected, other);
    await call(`/swaps/cancel/swap/${ordinary.id}`, "DELETE", affected.token, undefined, 200);
    assert.equal((await loadUserMetrics(db, [affected.id])).get(affected.id)!.eligibleConcludedSwaps, 2);
    await call("/account/deletion", "POST", affected.token, proof, 204);
    const requests = (await call("/swap-requests", "GET", other.token, undefined, 200)).json;
    assert.ok(requests.length > 0);
    assert.ok(requests.every((entry: { message: unknown }) => entry.message === null));
    assert.equal(await db.swapRequest.count({ where: { requesterId: affected.id, message: "Preserved original request evidence" } }), 3);
  });
});
