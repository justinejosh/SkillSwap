import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { once } from "node:events";
import { assessmentAvailability } from "../services/assessmentService";
import { profileRouter } from "../routes/profile";
import { assessmentsRouter } from "../routes/assessments";
import { errorHandler } from "../lib/http";

function fixture(active = true, banks: any[] = []) {
  const offering = { id: "offering", userId: "owner", skillId: "skill", isActive: active, tier: "NOT_ASSESSED", skill: { id: "skill", name: "Synthetic skill", category: "technology" }, _count: { attempts: 0 } };
  const db: any = {
    userOfferedSkill: { findFirst: async ({ where }: any) => where.userId === "owner" && (where.isActive === undefined || where.isActive === active) ? offering : null },
    assessmentAttempt: { findMany: async () => [] }, assessmentVersion: { findMany: async () => banks },
  };
  return { db, offering };
}
test("unpublished/missing Advanced content is unavailable, not merely locked behind Amateur", async () => {
  const { db } = fixture(); const result = await assessmentAvailability(db, "offering", "owner");
  const advanced = result.levels.find((l) => l.level === "ADVANCED")!;
  assert.equal(advanced.supported, false); assert.equal(advanced.eligible, false);
  assert.match(advanced.reason, /unavailable/i);
});
test("assessment availability shows the published duration or the active attempt's pinned duration", async () => {
  const bank = { bank: { level: "BASIC" }, questionCount: 10, durationMinutes: 20, passingPercent: 80, maxStarts: 3, windowHours: 168, cooldownHours: 24 };
  const { db } = fixture(true, [bank]);
  const durations = async () => (await assessmentAvailability(db, "offering", "owner")).levels.map(level => level.durationMinutes);
  assert.deepEqual(await durations(), [20, null]);
  db.assessmentAttempt.findMany = async () => [{ id: "active", level: "BASIC", status: "IN_PROGRESS", startedAt: new Date(), expiresAt: new Date(Date.now() + 60_000), version: { durationMinutes: 25, questionCount: 10 } }];
  assert.deepEqual(await durations(), [25, null]);
});
test("removed owned skills retain readable eligibility/history without permitting an assessment", async () => {
  const { db } = fixture(false);
  db.assessmentAttempt.findMany = async () => [{ id: "past", level: "BASIC", status: "PASSED", startedAt: new Date(), expiresAt: new Date(), gradedAt: new Date(), earnedPoints: 10, possiblePoints: 10, attemptNumber: 1 }];
  const result = await assessmentAvailability(db, "offering", "owner") as any;
  assert.equal(result.isActive, false); assert.equal(result.attempts[0].id, "past");
  assert.ok(result.levels.every((l: any) => !l.eligible && /restore/i.test(l.reason)));
  await assert.rejects(() => assessmentAvailability(db, "offering", "other"), /not found/i);
});
test("profile exposes a resumable attempt even when its bank is retired for new starts", async () => {
  const { offering } = fixture();
  const db: any = {
    user: { findUnique: async ({ select }: any) => {
      const filter = select.offeringLinks.include._count.select.attempts.where;
      assert.equal(filter.OR[0].status.not, "IN_PROGRESS");
      assert.ok(filter.OR[1].expiresAt.lte instanceof Date);
      return { id: "owner", name: "Synthetic", email: "ownerlag@fixture.test", role: "USER", bio: "",
        program: null, yearLevel: null, yearLevelId: null, offeringLinks: [offering], wantedSkills: [] };
    } },
    assessmentBank: { findMany: async () => [] },
    assessmentAttempt: { findMany: async () => [{ id: "active", offeringId: offering.id, level: "BASIC", status: "IN_PROGRESS", expiresAt: new Date(Date.now() + 60_000) }] },
    swap: { findMany: async () => [] },
  };
  const app = express(); app.use((req, _res, next) => { req.userId = "owner"; req.userRole = "USER"; next(); });
  app.use("/profile", profileRouter(db)); app.use(errorHandler);
  const server = app.listen(0, "127.0.0.1"); await once(server, "listening");
  try {
    const response = await fetch(`http://127.0.0.1:${(server.address() as any).port}/profile`);
    assert.equal(response.status, 200); const body: any = await response.json();
    assert.equal(body.offeredSkills[0].basicAvailable, false);
    assert.equal(body.offeredSkills[0].activeBasicAttemptId, "active");
    assert.equal(body.offeredSkills[0].hasAssessmentHistory, false);
    assert.equal(body.offeredSkills[0].basicStartEligible, false);
  } finally { server.close(); await once(server, "close"); }
});

test("profile separates a published bank from Basic start eligibility and past attempts", async () => {
  const seeds = [
    { id: "new", tier: "NOT_ASSESSED", past: 0 },
    { id: "failed", tier: "NOT_ASSESSED", past: 1 },
    { id: "passed", tier: "AMATEUR", past: 1 },
    { id: "retired", tier: "VERIFIED", past: 2 },
    { id: "unsupported", tier: "NOT_ASSESSED", past: 0 },
    { id: "expired", tier: "NOT_ASSESSED", past: 1 },
  ];
  const offerings = seeds.map(({ id, tier, past }) => ({
    id, tier, skillId: id, skill: { id, name: id, category: "technology" }, _count: { attempts: past },
  }));
  const now = Date.now();
  const db: any = {
    user: { findUnique: async () => ({ id: "owner", name: "Synthetic", role: "USER",
      offeringLinks: offerings, wantedSkills: [] }) },
    swap: { findMany: async () => [] },
    assessmentBank: { findMany: async () => ["new", "failed", "passed", "expired"].map(skillId => ({ skillId, level: "BASIC" })) },
    assessmentAttempt: { findMany: async () => [
      { id: "failed", offeringId: "failed", level: "BASIC", status: "FAILED",
        startedAt: new Date(now - 120000), expiresAt: new Date(now - 30000), gradedAt: new Date(now - 60000) },
      { id: "expired", offeringId: "expired", level: "BASIC", status: "IN_PROGRESS",
        startedAt: new Date(now - 120000), expiresAt: new Date(now - 60000), gradedAt: null },
    ] },
  };
  const app = express();
  app.use((req, _res, next) => { req.userId = "owner"; req.userRole = "USER"; next(); });
  app.use("/profile", profileRouter(db)); app.use(errorHandler);
  const server = app.listen(0, "127.0.0.1"); await once(server, "listening");
  try {
    const response = await fetch(`http://127.0.0.1:${(server.address() as { port: number }).port}/profile`);
    assert.equal(response.status, 200);
    const { offeredSkills } = await response.json() as any;
    assert.deepEqual(offeredSkills.map((skill: any) => [skill.id, skill.basicAvailable, skill.basicStartEligible, skill.hasAssessmentHistory]),
      [["new", true, true, false], ["failed", true, false, true], ["passed", true, false, true],
        ["retired", false, false, true], ["unsupported", false, false, false], ["expired", true, false, true]]);
    assert.ok(offeredSkills.find((skill: any) => skill.id === "failed").basicNextEligibleAt);
    assert.equal(offeredSkills.find((skill: any) => skill.id === "expired").activeBasicAttemptId, null);
  } finally { server.close(); await once(server, "close"); }
});

test("the student inventory requests only published reviewed Basic skill metadata", async () => {
  const available = [{ id: "unoffered", name: "Synthetic skill outside the student profile", category: "technology" }];
  const queries: unknown[] = [];
  const db = { skill: { findMany: async (query: unknown) => { queries.push(query); return available; } } };
  const app = express();
  app.use((req, _res, next) => {
    if (req.header("x-fixture-role")) { req.userId = "owner"; req.userRole = req.header("x-fixture-role") as "ADMIN" | "USER"; }
    next();
  });
  app.use("/assessments", assessmentsRouter(db as any));
  app.use(errorHandler);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/assessments/availability`;
    assert.equal((await fetch(url)).status, 401);
    assert.equal((await fetch(url, { headers: { "x-fixture-role": "ADMIN" } })).status, 403);
    const response = await fetch(url, { headers: { "x-fixture-role": "USER" } });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { skills: available });
    assert.deepEqual(queries, [{
      where: { assessmentBanks: { some: { level: "BASIC", versions: { some: {
        status: "PUBLISHED", validatedAt: { not: null }, validatedById: { not: null },
      } } } } },
      select: { id: true, name: true, category: true },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    }]);
  } finally { server.close(); await once(server, "close"); }
});
