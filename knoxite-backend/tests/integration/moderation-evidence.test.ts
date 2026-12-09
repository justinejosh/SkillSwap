import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import sharp from "sharp";
import { createApp } from "../../app";
import { loadConfig } from "../../lib/config";
import { issueSession } from "../../services/authSessions";
import { deletedAccountEmail, lockLiveStudent } from "../../services/deletedAccounts";
import { assertRuntimeSchema } from "../../services/schemaReadiness";
import { requireOwnedFixtureDatabase } from "./fixtureDatabase";
import { presetSkills } from "../../services/skillCatalog";

test("moderation and private evidence on independently owned disposable MySQL", async t => {
  const db = new PrismaClient({ datasources: { db: { url: requireOwnedFixtureDatabase() } } });
  const config = loadConfig({ JWT_SECRET: "synthetic-evidence-jwt-key-".repeat(3), EMAIL_VERIFICATION_REQUIRED: "false", INSTITUTION_EMAIL_DOMAINS: "fixture.example", SESSION_TIMEOUTS_ENABLED: "true", REPORT_EVIDENCE_ENABLED: "true", REPORT_EVIDENCE_S3_ENDPOINT: "https://synthetic-storage.example.invalid", REPORT_EVIDENCE_S3_BUCKET: "synthetic-evidence", REPORT_EVIDENCE_S3_REGION: "auto", REPORT_EVIDENCE_S3_ACCESS_KEY_ID: "synthetic", REPORT_EVIDENCE_S3_SECRET_ACCESS_KEY: "synthetic", REPORT_EVIDENCE_PRIVACY_REVIEW_REFERENCE: "TEST-ONLY-NOT-HUMAN-APPROVAL", REPORT_EVIDENCE_RETENTION_DAYS: "7" });
  const objects = new Map<string, Buffer>(); let failPut = false, failRemove = false, changePending = false;
  let loseRemovalResponse = false;
  let verifyRemovalLock: ((key: string) => Promise<void>) | undefined;
  const storage = {
    async put(key: string, bytes: Buffer) { objects.set(key, bytes); if (failPut) throw new Error("Synthetic ambiguous upload failure"); if (changePending) await db.reportEvidence.updateMany({ where: { objectKey: key }, data: { state: "CLEANUP_PENDING" } }); },
    async get(key: string) { const bytes = objects.get(key); if (!bytes) throw new Error("Synthetic missing object"); return bytes; },
    async remove(key: string) {
      if (failRemove) throw new Error("Synthetic removal failure");
      if (verifyRemovalLock) await verifyRemovalLock(key);
      objects.delete(key);
      if (loseRemovalResponse) throw new Error("Synthetic storage acknowledgement failure");
    },
  };
  await assertRuntimeSchema(db, config);
  const users = await Promise.all(["owner", "peer", "admin"].map((name, i) => db.user.create({ data: { name: `SYNTHETIC ${name}`, email: `synthetic${randomUUID().replaceAll("-", "")}lag@fixture.example`, role: i === 2 ? "ADMIN" : "USER", emailVerifiedAt: new Date() } })));
  const tokens = await Promise.all(users.map(user => db.$transaction(tx => issueSession(tx, config, user, "Synthetic regression session"))));
  const server = createApp(db, config, async () => {}, undefined, undefined, storage).listen(0, "127.0.0.1"); await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as any).port}/api`;
  async function call(method: string, path: string, expected: number, as?: number, body?: any) {
    const multipart = body instanceof FormData;
    const response = await fetch(base + path, { method, headers: { ...(as === undefined ? {} : { Authorization: `Bearer ${tokens[as].token}` }), ...(!multipart && body !== undefined ? { "Content-Type": "application/json" } : {}) }, body: body === undefined ? undefined : multipart ? body : JSON.stringify(body) });
    assert.equal(response.status, expected, `${method} ${path}: ${await response.clone().text()}`); return response;
  }
  const png = await sharp({ create: { width: 12, height: 8, channels: 3, background: "blue" } }).withMetadata({ exif: { IFD0: { Artist: "SYNTHETIC SECRET METADATA" } } }).png().toBuffer();
  function form(bytes = png, type = "image/png") { const body = new FormData(); body.set("targetId", users[1].id); body.set("reason", "OTHER"); body.set("description", "Synthetic private concern"); body.set("evidence", new Blob([new Uint8Array(bytes)], { type }), "synthetic.png"); return body; }
  try {
    await t.test("approved Basic publication plan reuses its version and refuses conflicting content", async () => {
      const tool = require("../../../development/reviewedBasicPublication.cjs");
      const skills = presetSkills.filter(skill => skill.priority || skill.category === "technology");
      assert.equal(skills.length, 15);
      const saved = await Promise.all(skills.map(skill => db.skill.create({ data: { name: skill.name, category: skill.category } })));
      const plans = skills.map(skill => ({ skill, notes: "SYNTHETIC API FIXTURE ONLY", body: {
        skillId: skill.key, level: "BASIC", title: "Synthetic publication contract",
        questionCount: 10, passingPercent: 80, durationMinutes: 20, learningOutcomes: "Synthetic fixture outcome",
        items: Array.from({ length: 10 }, (_, i) => ({
          kind: "MULTIPLE_CHOICE", prompt: "Fixture prompt " + i, competency: "Synthetic skill", rubric: "Synthetic grading",
          points: 1, options: [{ text: "Fixture option A", isCorrect: true }, { text: "Fixture option B", isCorrect: false }],
        })),
      } }));
      const [plan] = plans;
      const api = async (method: string, path: string, body?: unknown) => {
        const response = await fetch(base + path, { method, headers: {
          Authorization: "Bearer " + tokens[2].token, "Content-Type": "application/json",
        }, body: body === undefined ? undefined : JSON.stringify(body) });
        assert.ok(response.ok, `Failed ${method} ${path} (${response.status})`);
        return response.json();
      };
      const versions = () => db.assessmentVersion.findMany({
        where: { bank: { skillId: { in: saved.map(skill => skill.id) } } }, orderBy: { id: "asc" },
      });
      assert.ok((await tool.checkRemote(api, plans)).every((entry: { current?: unknown }) => !entry.current));
      assert.deepEqual(await versions(), []);
      const draft = await api("POST", "/admin/assessments/versions", { ...plan.body, skillId: saved[0].id, requireEmptyBank: true });
      const versionPath = "/admin/assessments/versions/" + draft.id;
      await api("POST", versionPath + "/validate", { validationNotes: plan.notes, onlyIfUnvalidated: true });
      await call("POST", versionPath + "/publish", 409, 2, { requiredValidationNotes: "Different reviewed notes" });
      await tool.publish(api, plans);
      const original = await versions();
      assert.equal(original.length, 15);
      assert.ok(original.every(version => version.status === "PUBLISHED"));
      await tool.publish(api, plans);
      assert.deepEqual(await versions(), original);
      await assert.rejects(() => tool.publish(api, [{ ...plan, body: { ...plan.body, durationMinutes: 25 } }]), /differs/);
      await call("POST", "/admin/assessments/versions", 409, 2, { ...plan.body, skillId: saved[0].id, requireEmptyBank: true });
      await call("POST", "/admin/assessments/versions", 422, 2, { ...plan.body, skillId: saved[0].id, level: "ADVANCED", requireEmptyBank: true });
      assert.deepEqual(await versions(), original);
    });
    await t.test("admin avatar moderation is reviewed, atomic and visible only to its student", async () => {
      const avatarUrl = "data:image/png;base64," + png.toString("base64");
      const id = users[1].id;
      const path = "/admin/users/" + id + "/avatar";
      await db.user.update({ where: { id }, data: { avatarUrl } });
      await call("GET", path, 403, 0);
      const preview = await (await call("GET", path, 200, 2)).json() as any;
      assert.equal(preview.url, avatarUrl);
      const body = { fingerprint: preview.fingerprint, reason: "INAPPROPRIATE" };
      await call("DELETE", path, 403, 1, body);
      await call("DELETE", path, 422, 2, { ...body, reason: "" });
      await call("DELETE", path, 409, 2, { ...body, fingerprint: "a".repeat(64) });
      await call("DELETE", path, 204, 2, body);
      await call("DELETE", path, 409, 2, body);
      const student = await db.user.findUniqueOrThrow({ where: { id } });
      assert.equal(student.avatarUrl, null);
      assert.equal(student.isSuspended, false);
      const audit = await db.adminAudit.findMany({ where: { subjectUserId: id, action: "REMOVE_PROFILE_PICTURE" } });
      assert.equal(audit.length, 1);
      assert.equal(audit[0].administratorId, users[2].id);
      assert.equal(audit[0].reason, "INAPPROPRIATE");
      for (const role of [0, 1]) {
        const feed = await (await call("GET", "/notifications", 200, role)).json() as any;
        assert.equal(feed.events.some((event: any) => event.id === "moderation:" + audit[0].id), role === 1);
      }
      const replacement = await (await call("PUT", "/profile/update", 200, 1, { avatarUrl })).json() as { avatarUrl: string };
      assert.match(replacement.avatarUrl, /^data:image\/webp;/);
      assert.equal((await db.user.findUniqueOrThrow({ where: { id } })).avatarUrl, replacement.avatarUrl);
    });
    await t.test("admin reason, actor and audit write are atomic; student removal remains reason-free", async () => {
      const post = await db.post.create({ data: { authorId: users[0].id, title: "SYNTHETIC THREAD", content: "Synthetic thread" } });
      const reply = await db.comment.create({ data: { postId: post.id, authorId: users[0].id, content: "MUST NOT BE RETAINED IN AUDIT" } });
      const path = `/forum/posts/${post.id}/comments/${reply.id}`;
      await call("DELETE", path, 401); await call("DELETE", path, 403, 1);
      for (const body of [{}, { reason: "OTHER" }, { reason: "SPAM", administratorId: users[1].id }, { reason: "OTHER", explanation: "x".repeat(251) }]) await call("DELETE", path, 422, 2, body);
      await call("DELETE", `/forum/posts/missing/comments/${reply.id}`, 404, 2, { reason: "SPAM" });
      const remove = () => fetch(base + path, { method: "DELETE", headers: { Authorization: `Bearer ${tokens[2].token}`, "Content-Type": "application/json" }, body: JSON.stringify({ reason: "SPAM" }) });
      const responses = await Promise.all([remove(), remove()]); assert.deepEqual(responses.map(r=>r.status).sort(),[200,404]);
      const audit = await db.adminAudit.findUniqueOrThrow({ where: { commentId: reply.id } });
      assert.equal(audit.administratorId, users[2].id); assert.equal(audit.commentAuthorId, users[0].id); assert.equal(audit.threadId, post.id); assert.equal(audit.reason, "SPAM"); assert.equal(JSON.stringify(audit).includes("MUST NOT BE RETAINED"), false);
      assert.ok(await db.post.findUnique({ where: { id: post.id } }));
      const own = await db.comment.create({ data: { postId: post.id, authorId: users[0].id, content: "Student removal" } }); await call("DELETE", `/forum/posts/${post.id}/comments/${own.id}`, 200, 0); assert.equal(await db.adminAudit.count({ where: { commentId: own.id } }), 0);
      const held = await db.comment.create({ data: { postId: post.id, authorId: users[0].id, content: "Synthetic blocked audit" } });
      await db.adminAudit.create({ data: { administratorId: users[2].id, threadId: post.id, commentId: held.id, commentAuthorId: users[0].id, action: "DELETE_REPLY", reason: "OTHER", explanation: "Synthetic duplicate to force audit-write rejection" } });
      await call("DELETE", `/forum/posts/${post.id}/comments/${held.id}`, 409, 2, { reason: "PRIVACY" }); assert.ok(await db.comment.findUnique({ where: { id: held.id } }));
      await call("GET", "/admin/moderation-audit", 401); await call("GET", "/admin/moderation-audit", 403, 0); const records = await (await call("GET", `/admin/moderation-audit?threadId=${post.id}`, 200, 2)).json() as any; assert.equal(records.total, 2);
      await db.post.delete({ where: { id: post.id } }); assert.equal(await db.adminAudit.count({ where: { threadId: post.id } }), 2);
    });
    await t.test("forum account lock rejects missing and deleted users and holds the live row until commit", async () => {
      const deletedId = randomUUID();
      await db.user.create({ data: { id: deletedId, name: "SYNTHETIC deleted", email: deletedAccountEmail(deletedId) } });
      for (const id of [randomUUID(), deletedId]) {
        await assert.rejects(db.$transaction(tx => lockLiveStudent(tx, id)), { status: 409 });
      }
      await db.$transaction(async tx => {
        await lockLiveStudent(tx, users[0].id);
        await assert.rejects(db.$transaction(contender => contender.$queryRaw
          `SELECT id FROM User WHERE id = ${users[0].id} FOR UPDATE NOWAIT`),
          (error: any) => error.meta?.code === "3572");
      });
      await db.$transaction(tx => lockLiveStudent(tx, users[0].id));
    });
    await t.test("a deletion failure rolls back its successful audit insert in real MySQL", async () => {
      const infrastructure=require("../../../development/fourBlockersEnvironment.cjs");const owned=infrastructure.open(process.env.KNOXITE_CI_FIXTURE_MANIFEST);infrastructure.verify(owned);
      const owner=new PrismaClient({datasources:{db:{url:owned.url}}});
      const post=await db.post.create({data:{authorId:users[0].id,title:"SYNTHETIC HELD THREAD",content:"Synthetic preservation fixture"}});
      const reply=await db.comment.create({data:{postId:post.id,authorId:users[0].id,content:"Synthetic held reply"}});
      try {
        await owner.$executeRawUnsafe("CREATE TABLE SyntheticReplyHold (id VARCHAR(191) PRIMARY KEY, commentId VARCHAR(191) NOT NULL, CONSTRAINT SyntheticReplyHold_fk FOREIGN KEY (commentId) REFERENCES Comment(id) ON DELETE RESTRICT) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
        await owner.$executeRaw`INSERT INTO SyntheticReplyHold(id,commentId) VALUES('hold',${reply.id})`;
        await call("DELETE", `/forum/posts/${post.id}/comments/${reply.id}`, 500, 2, {reason:"SPAM"});
        assert.ok(await db.comment.findUnique({where:{id:reply.id}}));assert.equal(await db.adminAudit.count({where:{commentId:reply.id}}),0);assert.ok(await db.post.findUnique({where:{id:post.id}}));
      } finally {await owner.$executeRawUnsafe("DROP TABLE SyntheticReplyHold");await owner.$disconnect();}
    });
    let reportId = "";
    await t.test("one optional sanitized image commits with its report; only audited admins can retrieve it", async () => {
      await call("GET", "/reports/capabilities", 401); await call("POST", "/reports", 401, undefined, form()); await call("POST", "/reports", 403, 2, form());
      assert.equal((await (await call("GET", "/reports/capabilities", 200, 0)).json() as any).imageEvidenceEnabled, true);
      const result = await (await call("POST", "/reports", 201, 0, form())).json() as any; reportId = result.id;
      const metadata = await db.reportEvidence.findUniqueOrThrow({ where: { reportId } }); assert.equal(metadata.state, "ATTACHED"); assert.match(metadata.objectKey, /^report-evidence\/[a-f0-9-]{36}\.webp$/);
      const rows = await (await call("GET", "/admin/reports", 200, 2)).json() as any[]; assert.equal(rows.find(r => r.id === reportId).hasEvidence, true); assert.equal(JSON.stringify(rows).includes(metadata.objectKey), false);
      const mine = await (await call("GET", "/reports", 200, 0)).json(); assert.equal(JSON.stringify(mine).includes(metadata.objectKey), false); assert.equal(JSON.stringify(mine).includes("sha256"), false);
      await call("GET", `/admin/reports/${reportId}/evidence`, 401); await call("GET", `/admin/reports/${reportId}/evidence`, 403, 0); await call("GET", `/admin/reports/${reportId}/evidence`, 403, 1);
      const response = await call("GET", `/admin/reports/${reportId}/evidence`, 200, 2); const bytes = Buffer.from(await response.arrayBuffer());
      assert.equal(response.headers.get("content-type"), "image/webp"); assert.equal(response.headers.get("cache-control"), "private, no-store"); assert.equal(response.headers.get("x-content-type-options"), "nosniff");
      const image = await sharp(bytes).metadata(); assert.equal(image.exif, undefined); assert.equal(image.format, "webp"); assert.equal(image.width, 12); assert.equal(image.height, 8);
      assert.equal(await db.adminAudit.count({ where: { action: "VIEW_REPORT_EVIDENCE", reportId, administratorId: users[2].id } }), 1);
      await call("GET", `/admin/reports/${randomUUID()}/evidence`, 404, 2);
      const original = objects.get(metadata.objectKey)!; objects.set(metadata.objectKey, Buffer.from("corrupt")); await call("GET", `/admin/reports/${reportId}/evidence`, 503, 2); objects.set(metadata.objectKey, original);
      assert.equal(await db.adminAudit.count({ where: { action: "VIEW_REPORT_EVIDENCE", reportId } }), 1);
      await call("POST", "/reports", 201, 0, { targetId: users[1].id, reason: "OTHER", description: "Text only stays supported" });
    });
    await t.test("invalid and forged uploads cannot create reports, objects or evidence references", async () => {
      const before = [await db.userReport.count(), await db.reportEvidence.count(), objects.size];
      for (const [bytes, type] of [[Buffer.from("<svg>unsafe</svg>"), "image/png"], [png.subarray(0, 25), "image/png"], [png, "image/jpeg"]] as const) await call("POST", "/reports", 422, 0, form(bytes, type));
      await call("POST", "/reports", 413, 0, form(Buffer.alloc(5*1024*1024+1)));
      const multiple = form(); multiple.append("evidence", new Blob([new Uint8Array(png)], { type: "image/png" }), "second.png"); await call("POST", "/reports", 422, 0, multiple);
      const forged = form(); forged.set("objectKey", "another-report.webp"); await call("POST", "/reports", 422, 0, forged);
      const self = form(); self.set("targetId", users[0].id); await call("POST", "/reports", 422, 0, self);
      assert.deepEqual([await db.userReport.count(), await db.reportEvidence.count(), objects.size], before);
    });
    await t.test("ambiguous storage failure, failed cleanup and attachment failure never silently create text-only reports", async () => {
      const reports = await db.userReport.count(); failPut = failRemove = true;
      await call("POST", "/reports", 503, 0, form()); assert.equal(await db.userReport.count(), reports); assert.ok(await db.reportEvidence.count({ where: { reportId: null } }));
      failPut = failRemove = false; changePending = true; await call("POST", "/reports", 503, 0, form()); changePending = false; assert.equal(await db.userReport.count(), reports);
      await db.reportEvidence.updateMany({ where: { reportId: null }, data: { createdAt: new Date(Date.now()-7200_000) } });
      await call("POST", "/admin/report-evidence/cleanup", 403, 0, {}); const cleanup = await (await call("POST", "/admin/report-evidence/cleanup", 200, 2, {})).json() as any;
      assert.equal(cleanup.failed, 0); assert.equal(cleanup.removed, 2); assert.equal(await db.reportEvidence.count({ where: { reportId: null } }), 0); assert.ok(await db.reportEvidence.findUnique({ where: { reportId } }));
      assert.equal(objects.size, 1);
    });
    await t.test("preview, report list and dry run agree on the resolution-based retention window", async () => {
      const anchor = Date.now();
      const daysAgo = (days: number) => new Date(anchor - days * 86_400_000);
      const cases = [
        { label: "new unresolved", status: "PENDING", reportAge: 0, uploadAge: 0, resolvedAge: null, retained: true },
        { label: "old unresolved", status: "PENDING", reportAge: 60, uploadAge: 60, resolvedAge: null, retained: true },
        { label: "recently resolved", status: "RESOLVED", reportAge: 60, uploadAge: 60, resolvedAge: 1, retained: true, window: true },
        { label: "almost expired", status: "RESOLVED", reportAge: 60, uploadAge: 60, resolvedAge: 6.99, retained: true, window: true },
        { label: "expired", status: "RESOLVED", reportAge: 60, uploadAge: 60, resolvedAge: 8, retained: false, window: true },
        { label: "expired dismissal", status: "DISMISSED", reportAge: 60, uploadAge: 60, resolvedAge: 8, retained: false, window: true },
        { label: "missing resolution time", status: "RESOLVED", reportAge: 60, uploadAge: 60, resolvedAge: null, retained: true },
        { label: "resolution predates report", status: "RESOLVED", reportAge: 10, uploadAge: 12, resolvedAge: 11, retained: true },
        { label: "resolution predates attachment", status: "RESOLVED", reportAge: 60, uploadAge: 10, resolvedAge: 11, retained: true },
        { label: "future resolution", status: "RESOLVED", reportAge: 60, uploadAge: 60, resolvedAge: -1, retained: true },
        { label: "open despite stale resolution", status: "PENDING", reportAge: 60, uploadAge: 60, resolvedAge: 12, retained: true },
      ];
      const entries: { scenario: typeof cases[number]; id: string; attachment: { id: string; objectKey: string }; resolvedAt: Date | null }[] = [];
      for (const [index, scenario] of cases.entries()) {
        const id = index === 0 ? reportId : (await (await call("POST", "/reports", 201, 0, form())).json() as { id: string }).id;
        const resolvedAt = scenario.resolvedAge === null ? null : daysAgo(scenario.resolvedAge);
        await db.userReport.update({ where: { id }, data: { status: scenario.status, createdAt: daysAgo(scenario.reportAge), resolvedAt } });
        const attachment = await db.reportEvidence.update({ where: { reportId: id }, data: { createdAt: daysAgo(scenario.uploadAge) } });
        entries.push({ scenario, id, attachment, resolvedAt });
      }
      const reports = await db.userReport.count();
      const rows = await (await call("GET", "/admin/reports", 200, 2)).json() as any[];
      for (const { scenario, id, attachment, resolvedAt } of entries) {
        const row = rows.find(r => r.id === id);
        assert.equal(row.hasEvidence, true, scenario.label);
        assert.equal(row.evidenceAvailability, scenario.retained ? "available" : "expired", scenario.label);
        assert.equal(row.evidenceExpiresAt, scenario.window ? new Date(resolvedAt!.getTime() + 7 * 86_400_000).toISOString() : null, scenario.label);
        assert.equal(objects.has(attachment.objectKey), true, scenario.label);
        const audits = await db.adminAudit.count({ where: { reportId: id, action: "VIEW_REPORT_EVIDENCE" } });
        await call("GET", `/admin/reports/${id}/evidence`, scenario.retained ? 200 : 410, 2);
        assert.equal(await db.adminAudit.count({ where: { reportId: id, action: "VIEW_REPORT_EVIDENCE" } }), audits + Number(scenario.retained), scenario.label);
      }
      await call("POST", "/admin/report-evidence/retention", 403, 0, {confirm:true});
      const dry = await (await call("POST", "/admin/report-evidence/retention", 200, 2, {})).json();
      assert.deepEqual(dry, { eligible: 2, heldExpired: 0, pastUploadWindowRetained: 8, removed: 0, failed: 0, retentionDays: 7 });
      assert.equal(objects.size, entries.length);
      await call("POST", "/admin/report-evidence/retention", 422, 2, {confirm:"true"});

      failRemove = true;
      try {
        const failed = await (await call("POST", "/admin/report-evidence/retention", 200, 2, { confirm: true })).json();
        assert.deepEqual(failed, { eligible: 2, removed: 0, failed: 2, retentionDays: 7 });
        assert.equal(objects.size, entries.length);
        assert.equal(await db.reportEvidence.count(), entries.length);
        assert.equal(await db.adminAudit.count({ where: { action: "DELETE_EXPIRED_REPORT_EVIDENCE" } }), 0);
      } finally { failRemove = false; }

      loseRemovalResponse = true;
      try {
        const uncertain = await (await call("POST", "/admin/report-evidence/retention", 200, 2, { confirm: true })).json();
        assert.deepEqual(uncertain, { eligible: 2, removed: 0, failed: 2, retentionDays: 7 });
        assert.equal(objects.size, entries.length - 2);
        assert.equal(await db.reportEvidence.count(), entries.length);
        assert.equal(await db.adminAudit.count({ where: { action: "DELETE_EXPIRED_REPORT_EVIDENCE" } }), 0);
      } finally { loseRemovalResponse = false; }

      const locked = new Set<string>();
      verifyRemovalLock = async key => {
        const entry = entries.find(({ attachment }) => attachment.objectKey === key)!;
        // A second transaction must be unable to lock the report while bytes are being removed.
        await assert.rejects(db.$transaction(tx => tx.$queryRaw`SELECT id FROM UserReport WHERE id = ${entry.id} FOR UPDATE NOWAIT`),
          (error: any) => error.meta?.code === "3572");
        locked.add(entry.id);
      };
      let result;
      try { result = await (await call("POST", "/admin/report-evidence/retention", 200, 2, { confirm: true })).json(); }
      finally { verifyRemovalLock = undefined; }
      assert.deepEqual(result, { eligible: 2, removed: 2, failed: 0, retentionDays: 7 });
      assert.equal(locked.size, 2);
      assert.equal(await db.userReport.count(), reports);
      for (const { scenario, id, attachment } of entries) {
        assert.equal(objects.has(attachment.objectKey), scenario.retained, scenario.label);
        const kept = await db.reportEvidence.findUnique({ where: { reportId: id } });
        assert.equal(!!kept, scenario.retained, scenario.label);
        assert.equal(await db.adminAudit.count({ where: { action: "DELETE_EXPIRED_REPORT_EVIDENCE", reportId: id, evidenceId: attachment.id } }), Number(!scenario.retained), scenario.label);
        await call("GET", `/admin/reports/${id}/evidence`, scenario.retained ? 200 : 404, 2);
      }
      const repeated = await (await call("POST", "/admin/report-evidence/retention", 200, 2, { confirm: true })).json();
      assert.deepEqual(repeated, { eligible: 0, removed: 0, failed: 0, retentionDays: 7 });

      await call("PATCH", `/admin/reports/${reportId}`, 200, 2, { status: "RESOLVED", resolution: "Reviewed the synthetic report." });
      const disposition = await db.userReport.findUniqueOrThrow({ where: { id: reportId } });
      const resolvedRows = await (await call("GET", "/admin/reports", 200, 2)).json() as any[];
      assert.equal(resolvedRows.find(row => row.id === reportId).evidenceExpiresAt,
        new Date(disposition.resolvedAt!.getTime() + 7 * 86_400_000).toISOString());
    });
    async function expireEvidence(id: string, resolutionAgeDays: number) {
      const now = Date.now(), day = 86_400_000;
      await db.userReport.update({ where: { id }, data: {
        status: "RESOLVED", createdAt: new Date(now - 30 * day), resolvedAt: new Date(now - resolutionAgeDays * day),
      } });
      return db.reportEvidence.update({ where: { reportId: id }, data: { createdAt: new Date(now - 30 * day) } });
    }
    const reviewDate = () => new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
    const apply = () => ({ action: "apply", reason: "Synthetic investigation exception", reviewDate: reviewDate() });
    await t.test("holds keep expired photos private and reviewable until an authorized, audited release", async () => {
      const row = await expireEvidence(reportId, 8);
      const endpoint = `/admin/reports/${reportId}/evidence-hold`;
      const preview = `/admin/reports/${reportId}/evidence`;
      await call("GET", preview, 410, 2);
      await call("PATCH", endpoint, 401, undefined, apply());
      await call("PATCH", endpoint, 403, 0, apply());
      for (const change of [{ ...apply(), reason: " " }, { ...apply(), reviewDate: "2027-02-30" }, { ...apply(), reviewDate: "2000-01-01" }])
        await call("PATCH", endpoint, 422, 2, change);
      const applied = await (await call("PATCH", endpoint, 200, 2, apply())).json() as any;
      assert.equal(applied.evidenceAvailability, "available");
      assert.equal(applied.evidenceHold.appliedById, users[2].id);
      assert.equal(applied.evidenceHold.reviewOverdue, false);
      await call("PATCH", endpoint, 409, 2, apply());
      await db.reportEvidenceHold.update({ where: { evidenceId: row.id }, data: { reviewAt: new Date("2000-01-01T00:00:00Z") } });
      const listing = await (await call("GET", "/admin/reports", 200, 2)).json() as any[];
      assert.equal(listing.find(report => report.id === reportId)?.evidenceHold.reviewOverdue, true);
      const student = await (await call("GET", "/reports", 200, 0)).json();
      assert.doesNotMatch(JSON.stringify(student), /evidenceHold|Synthetic investigation exception/);
      await call("GET", preview, 403, 1);
      await call("GET", preview, 200, 2);
      const dry = await (await call("POST", "/admin/report-evidence/retention", 200, 2, {})).json() as any;
      assert.equal(dry.eligible, 0);
      assert.equal(dry.heldExpired, 1);
      const cleanup = await (await call("POST", "/admin/report-evidence/retention", 200, 2, { confirm: true })).json() as any;
      assert.equal(cleanup.removed, 0);
      assert.ok(objects.has(row.objectKey));
      const revision = applied.evidenceHold.revision;
      const review = await (await call("PATCH", endpoint, 200, 2, { action: "review", revision, reason: "Reviewed supporting circumstances", reviewDate: reviewDate() })).json() as any;
      assert.equal(review.evidenceHold.reviewOverdue, false);
      assert.equal(review.evidenceHold.reason, apply().reason);
      assert.notEqual(review.evidenceHold.revision, revision);
      await call("PATCH", endpoint, 409, 2, { action: "release", revision, reason: "Stale operator view" });
      const modified = await (await call("PATCH", endpoint, 200, 2, {
        action: "modify", revision: review.evidenceHold.revision, reason: "Updated authorized purpose", reviewDate: reviewDate(),
      })).json() as any;
      assert.equal(modified.evidenceHold.reason, "Updated authorized purpose");
      const release = { action: "release", revision: modified.evidenceHold.revision, reason: "Investigation exception ended" };
      await call("PATCH", endpoint, 401, undefined, release);
      await call("PATCH", endpoint, 403, 1, release);
      const released = await (await call("PATCH", endpoint, 200, 2, release)).json() as any;
      assert.equal(released.evidenceHold, null);
      assert.equal(released.evidenceAvailability, "expired");
      assert.equal(released.evidenceExpiresAt, applied.evidenceExpiresAt);
      await call("GET", preview, 410, 2);
      const audits = await db.adminAudit.findMany({ where: { reportId, evidenceId: row.id, action: { endsWith: "EVIDENCE_RETENTION_HOLD" } }, orderBy: { createdAt: "asc" } });
      assert.deepEqual(audits.map(entry => entry.action), ["APPLY", "REVIEW", "MODIFY", "RELEASE"].map(action => `${action}_EVIDENCE_RETENTION_HOLD`));
      assert.ok(audits.every(entry => entry.administratorId === users[2].id && entry.explanation));
      await call("POST", "/admin/report-evidence/retention", 200, 2, { confirm: true });
      assert.equal(objects.has(row.objectKey), false);
      await call("PATCH", endpoint, 404, 2, apply());
    });
    await t.test("purge and hold serialize, and a hold applied after selection still prevents removal", async () => {
      const submit = async () => (await (await call("POST", "/reports", 201, 0, form())).json() as { id: string }).id;
      const first = await submit(), second = await submit();
      const older = await expireEvidence(first, 10), next = await expireEvidence(second, 9);
      let allowRemoval!: () => void, enteredRemoval!: () => void;
      const atRemoval = new Promise<void>(resolve => { enteredRemoval = resolve; });
      const removalAllowed = new Promise<void>(resolve => { allowRemoval = resolve; });
      verifyRemovalLock = async key => {
        if (key !== older.objectKey) return;
        enteredRemoval();
        await removalAllowed;
      };
      const purging = call("POST", "/admin/report-evidence/retention", 200, 2, { confirm: true });
      let tooLate: Promise<Response> | undefined;
      try {
        await Promise.race([atRemoval, purging.then(() => { throw new Error("Purge skipped the oldest attachment."); })]);
        await call("PATCH", `/admin/reports/${second}/evidence-hold`, 200, 2, apply());
        tooLate = call("PATCH", `/admin/reports/${first}/evidence-hold`, 404, 2, apply());
      } finally { allowRemoval(); verifyRemovalLock = undefined; }
      const result = await (await purging).json();
      await tooLate;
      assert.deepEqual(result, { eligible: 2, removed: 1, failed: 0, retentionDays: 7 });
      assert.equal(objects.has(older.objectKey), false);
      assert.equal(objects.has(next.objectKey), true);
      assert.ok(await db.reportEvidenceHold.findUnique({ where: { evidenceId: next.id } }));
    });
    await t.test("safety cancellation commits before optional evidence and remains intact after failed uploads", async () => {
      const skills = await db.skill.findMany({ take: 2 });
      const swap = await db.swap.create({ data: {
        requesterId: users[0].id, receiverId: users[1].id, offeredSkillId: skills[0].id,
        wantedSkillId: skills[1].id, status: "CONFIRMED", integrityVerified: true,
        requesterApprovedAt: new Date(), receiverApprovedAt: new Date(),
      } });
      const report = await (await call("POST", `/swaps/${swap.id}/safety-cancellation`, 200, 0, { description: "Private safety concern" })).json() as { reportId: string };
      const target = `/reports/${report.reportId}/evidence`;
      const image = () => {
        const body = form();
        for (const key of ["targetId", "reason", "description"]) body.delete(key);
        return body;
      };
      assert.equal((await db.swap.findUniqueOrThrow({ where: { id: swap.id } })).status, "CANCELLED");
      await call("POST", target, 401, undefined, image());
      await call("POST", target, 403, 2, image());
      await call("POST", target, 404, 1, image());
      await call("POST", `/reports/${reportId}/evidence`, 404, 0, image());
      failPut = true;
      await call("POST", target, 503, 0, image());
      failPut = false;
      changePending = true;
      await call("POST", target, 503, 0, image());
      changePending = false;
      assert.equal(await db.reportEvidence.count({ where: { reportId: report.reportId } }), 0);
      assert.equal((await db.userReport.findUniqueOrThrow({ where: { id: report.reportId } })).status, "PENDING");
      const pending = await db.swapCancellation.findUniqueOrThrow({ where: { swapId: swap.id } });
      assert.equal(pending.requesterEligible, false);
      assert.equal(pending.receiverEligible, false);
      await call("POST", target, 201, 0, image());
      await call("POST", target, 409, 0, image());
      const rows = await (await call("GET", "/admin/reports", 200, 2)).json() as { id: string; hasEvidence: boolean }[];
      assert.equal(rows.find(row => row.id === report.reportId)?.hasEvidence, true);
      await call("GET", `/admin/reports/${report.reportId}/evidence`, 403, 1);
      await call("GET", `/admin/reports/${report.reportId}/evidence`, 200, 2);
      assert.equal(await db.adminAudit.count({ where: { reportId: report.reportId, action: "VIEW_REPORT_EVIDENCE" } }), 1);
      await call("PATCH", `/admin/reports/${report.reportId}/safety-decision`, 200, 2, { outcome: "MISCONDUCT_CONFIRMED", reason: "Reviewed context in fixture" });
      const disposition = await db.userReport.findUniqueOrThrow({ where: { id: report.reportId } });
      assert.equal(disposition.status, "RESOLVED");
      const reviewedRows = await (await call("GET", "/admin/reports", 200, 2)).json() as any[];
      assert.equal(reviewedRows.find(row => row.id === report.reportId).evidenceExpiresAt,
        new Date(disposition.resolvedAt!.getTime() + 7 * 86_400_000).toISOString());
      await call("POST", target, 409, 0, image());
      const reviewed = await db.swapCancellation.findUniqueOrThrow({ where: { swapId: swap.id } });
      assert.equal(reviewed.requesterEligible, false);
      assert.equal(reviewed.receiverEligible, true);
    });
    await t.test("default-off server rejects attachments and preserves ordinary JSON reporting", async () => {
      const disabledConfig = { ...config, reportEvidence: undefined };
      const disabled = createApp(db, disabledConfig, async () => {}, undefined, undefined, storage).listen(0, "127.0.0.1"); await once(disabled, "listening");
      const url = `http://127.0.0.1:${(disabled.address() as any).port}/api/reports`;
      try { const response = await fetch(url, { method: "POST", headers: { Authorization: `Bearer ${tokens[0].token}` }, body: form() }); assert.equal(response.status, 503); const caps = await fetch(url + "/capabilities", { headers: { Authorization: `Bearer ${tokens[0].token}` } }); assert.equal((await caps.json() as any).imageEvidenceEnabled, false); }
      finally { disabled.close(); await once(disabled, "close"); }
    });
  } finally { server.close(); await once(server, "close"); await db.$disconnect(); }
});
