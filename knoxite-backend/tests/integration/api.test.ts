import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { PrismaClient } from "@prisma/client";
import { createApp } from "../../app";
import { loadConfig } from "../../lib/config";
import { requireOwnedFixtureDatabase } from "./fixtureDatabase";
import { seedAcademicCatalog } from "../../services/academics";
import { deletedAccountEmail } from "../../services/deletedAccounts";

test("isolated MySQL API, assessment and exchange regression suite", async (t) => {
  const databaseUrl = requireOwnedFixtureDatabase();
  assert.match(new URL(databaseUrl).pathname, /_test$/);
  const db = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
  const config = loadConfig({
    ADVANCED_ASSESSMENTS_ENABLED: "true", // Authorized synthetic fixture only.
    SUSPENSION_CREATION_ENABLED: "true",
    JWT_SECRET: "synthetic-test-secret-".repeat(3),
    INSTITUTION_EMAIL_DOMAINS: "fixture.example",
    CAMPUS_EMAIL_SUFFIX: "lag",
    EMAIL_VERIFICATION_REQUIRED: "true",
    REGISTRATION_CONSENT_ENABLED: "true",
    REGISTRATION_NOTICE_VERSION: "DRAFT_CI_NOTICE_v1",
  });
  const deliveries: { email: string; link: string }[] = [];
  const server = createApp(db, config, async (email, link) => {
    deliveries.push({ email, link });
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  const port = (server.address() as { port: number }).port;
  const prefix = `fixture-${randomUUID().slice(0, 8)}`;
  async function call(
    method: string,
    path: string,
    token?: string,
    body?: unknown,
  ) {
    if (path.endsWith("/log-session") && body && typeof body === "object" && !Object.hasOwn(body,"completedAt") && !Object.hasOwn(body,"completedNow")) body = {...body,completedAt:new Date().toISOString()};
    const res = await fetch(`http://127.0.0.1:${port}/api${path}`, {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, data: (await res.json()) as any };
  }
  async function tokenFor(userId: string) {
    const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
    const session = await db.authSession.create({
      data: {
        userId,
        userAgent: "Synthetic integration test",
        expiresAt: new Date(Date.now() + 2*3600_000),
      },
    });
    return jwt.sign({ tokenVersion: user.tokenVersion }, config.jwtSecret, {
      subject: userId,
      jwtid: session.id,
      issuer: "knoxite-api",
      audience: "knoxite",
      expiresIn: "2h",
      algorithm: "HS256",
    });
  }
  function assertPublic(value: unknown) {
    if (!value || typeof value !== "object") return;
    for (const [key, entry] of Object.entries(value)) {
      assert.ok(
        ![
          "email",
          "password",
          "passwordHash",
          "token",
          "isCorrect",
          "rubric",
          "tokenVersion",
          "validationNotes",
          "attempts",
          "sessions",
          "emailVerifiedAt",
          "externalIdentities",
          "reports",
          "moderationNotes",
          "accountDeletion",
        ].includes(key),
        `Private field exposed: ${key}`,
      );
      assertPublic(entry);
    }
  }
  try {
    await seedAcademicCatalog(db);
    await db.program.updateMany({
      where: { mappingNotes: { startsWith: "Synthetic integration fixture;" } },
      data: {
        departmentId: null,
        mappingValidatedAt: null,
        mappingValidatedById: null,
        mappingNotes: null,
      },
    });
    const program = await db.program.findUniqueOrThrow({
      where: { code: "BSCS" },
      include: { yearLevels: { orderBy: { order: "asc" } } },
    });
    const otherProgram = await db.program.findUniqueOrThrow({
      where: { code: "BSIT" },
    });
    const year = program.yearLevels[0];
    const hash = await bcrypt.hash("Fixture-password-123!", 4);
    const makeUser = (name: string, role: "USER" | "ADMIN" = "USER") =>
      db.user.create({
        data: {
          name: `${prefix}-${name}`,
          email: `${prefix}-${name}lag@fixture.example`,
          passwordHash: hash,
          role,
          emailVerifiedAt: new Date(),
          programId: program.id,
          yearLevelId: year.id,
        },
      });
    const [a, b, c, admin] = await Promise.all([
      makeUser("a"),
      makeUser("b"),
      makeUser("c"),
      makeUser("admin", "ADMIN"),
    ]);
    const [ta, tb, tc, tad] = await Promise.all([
      tokenFor(a.id),
      tokenFor(b.id),
      tokenFor(c.id),
      tokenFor(admin.id),
    ]);
    const [skillA, skillB, extra] = await Promise.all(
      ["Python Programming Fundamentals", "JavaScript Fundamentals", "SQL Fundamentals"].map((name) =>
        db.skill.upsert({ where: { name }, create: { name, category: "technology" }, update: {} }),
      ),
    );
    await call("POST", "/profile/skills/offer", ta, {
      skillId: skillA.id,
    });
    await call("POST", "/profile/skills/want", ta, {
      skillId: skillB.id,
    });
    await call("POST", "/profile/skills/offer", tb, {
      skillId: extra.id,
    });
    await call("POST", "/profile/skills/offer", tb, {
      skillId: skillB.id,
    });
    await call("POST", "/profile/skills/want", tb, {
      skillId: extra.id,
    });
    await call("POST", "/profile/skills/want", tb, {
      skillId: skillA.id,
    });
    const offering = await db.userOfferedSkill.findUniqueOrThrow({
      where: { userId_skillId: { userId: a.id, skillId: skillA.id } },
    });
    await t.test(
      "institutional academic catalogue and unconfirmed mappings",
      async () => {
        const options = await call("GET", "/auth/academic-options");
        assert.equal(options.status, 200);
        assert.deepEqual(
          options.data.programs.map((p: any) => p.label).sort(),
          [
            "BSACC",
            "BSAIS",
            "BSCRIM",
            "BSCS",
            "BSIHM-CA",
            "BSIHM-HACLO",
            "BSIT",
            "BSMLS",
            "BSN",
            "BSPT",
            "BSTom",
            "BS PHARM",
            "BS PSYCH",
          ].sort(),
        );
        assert.deepEqual(
          options.data.yearLevels.map((y: any) => y.name),
          ["1st Year", "2nd Year", "3rd Year", "4th Year"],
        );
        const matches = await call("GET", "/matches", ta);
        const peer = matches.data.find((p: any) => p.id === b.id);
        assert.equal(peer.matchScore, null);
        assert.equal(peer.matchDetails.proximity.value, null);
        assert.deepEqual(
          peer.matchingOfferedSkills.map((s: any) => s.id),
          [skillB.id],
        );
        assert.deepEqual(
          peer.matchingWantedSkills.map((s: any) => s.id),
          [skillA.id],
        );
        assertPublic(peer);
      },
    );
    await t.test(
      "new unassessed students can request and accept a swap without a WRMR score",
      async () => {
        const before = await call("GET", "/matches", ta);
        const peer = before.data.find((p: any) => p.id === b.id);
        assert.ok(peer, "A cold-start reciprocal match must remain visible");
        assert.equal(peer.matchScore, null);
        assert.equal(peer.metrics.ratingCount, 0);
        assert.equal(peer.metrics.averageRating, null);
        assert.equal(peer.metrics.completedSwaps, 0);
        assert.equal(peer.metrics.eligibleConcludedSwaps, 0);
        assert.equal(peer.metrics.completionRate, null);
        assert.ok(
          peer.offeredSkills.every((s: any) => s.tier === "NOT_ASSESSED"),
        );
        const request = await call("POST", "/swaps/request", ta, {
          receiverId: b.id,
          offeredSkillId: skillA.id,
          wantedSkillId: skillB.id,
        });
        assert.equal(request.status, 201);
        const accepted = await call(
          "PATCH",
          `/swap-requests/${request.data.id}/status`,
          tb,
          { newStatus: "ACCEPTED" },
        );
        assert.equal(accepted.status, 200);
        assert.ok(accepted.data.redirectId);
        assert.equal(
          (
            await db.swap.findUniqueOrThrow({
              where: { id: accepted.data.redirectId },
            })
          ).status,
          "PENDING_AGREEMENT",
        );
        // End this pre-confirmation fixture without creating a concluded teaching outcome.
        assert.equal(
          (
            await call(
              "DELETE",
              `/swaps/cancel/swap/${accepted.data.redirectId}`,
              ta,
            )
          ).status,
          200,
        );
        const after = (await call("GET", "/matches", ta)).data.find(
          (p: any) => p.id === b.id,
        );
        assert.ok(after);
        assert.equal(after.matchScore, null);
        assert.equal(after.metrics.eligibleConcludedSwaps, 0);
      },
    );
    await t.test(
      "authentication, administrator and profile privacy boundaries",
      async () => {
        assert.equal((await call("GET", "/admin/dashboard-data")).status, 401);
        assert.equal(
          (await call("GET", "/admin/dashboard-data", ta)).status,
          403,
        );
        assert.equal(
          (await call("DELETE", `/admin/users/${c.id}`, ta)).status,
          403,
        );
        assert.equal((await call("GET", "/analytics", ta)).status, 403);
        assert.equal((await call("GET", "/forum/posts")).status, 401);
        const portfolio = await call("GET", `/users/${a.id}/profile`, tb);
        assert.equal(portfolio.status, 200);
        assertPublic(portfolio.data);
        assert.equal(portfolio.data.program.label, "BSCS");
        assert.equal(portfolio.data.yearLevel.name, "1st Year");
        assert.equal(portfolio.data.department, null);
        assert.equal(
          (await call("PUT", "/profile/update", ta, { departmentId: "forged" }))
            .status,
          422,
        );
        assert.equal(
          (
            await call("POST", "/profile/skills/offer", ta, {
              name: extra.name,
              tier: "VERIFIED",
            })
          ).status,
          422,
        );
      },
    );
    await t.test(
      "different programs can share one officially confirmed department",
      async () => {
        const department = await db.department.create({
          data: {
            code: prefix.toUpperCase(),
            name: "Synthetic fixture department",
          },
        });
        assert.equal(
          (
            await call(
              "POST",
              `/admin/academic-programs/${program.id}/department`,
              ta,
              {
                departmentId: department.id,
                officiallyConfirmed: true,
                validationNotes: "Synthetic test evidence",
              },
            )
          ).status,
          403,
        );
        assert.equal(
          (
            await call(
              "POST",
              `/admin/academic-programs/${program.id}/department`,
              tad,
              {
                departmentId: department.id,
                officiallyConfirmed: false,
                validationNotes: "Synthetic test evidence",
              },
            )
          ).status,
          422,
        );
        for (const id of [program.id, otherProgram.id])
          assert.equal(
            (
              await call(
                "POST",
                `/admin/academic-programs/${id}/department`,
                tad,
                {
                  departmentId: department.id,
                  officiallyConfirmed: true,
                  validationNotes:
                    "Synthetic integration fixture; not an actual institutional mapping",
                },
              )
            ).status,
            200,
          );
        assert.equal(
          (
            await call("PUT", "/profile/update", tb, {
              programId: otherProgram.id,
              yearLevelId: year.id,
            })
          ).status,
          200,
        );
        const peer = (await call("GET", "/matches", ta)).data.find(
          (p: any) => p.id === b.id,
        );
        assert.equal(peer.program.label, "BSIT");
        assert.equal(peer.matchDetails.proximity.value, 1);
      },
    );
    let swapId = "";
    await t.test(
      "reciprocal requests, bilateral versioned consent, sessions and reviews",
      async (step) => {
        assert.equal(
          (
            await call("POST", "/swaps/request", ta, {
              receiverId: a.id,
              offeredSkillId: skillA.id,
              wantedSkillId: skillB.id,
            })
          ).status,
          422,
        );
        assert.equal(
          (
            await call("POST", "/swaps/request", ta, {
              receiverId: b.id,
              offeredSkillId: extra.id,
              wantedSkillId: skillB.id,
            })
          ).status,
          422,
        );
        const request = await call("POST", "/swaps/request", ta, {
          receiverId: b.id,
          offeredSkillId: skillA.id,
          wantedSkillId: skillB.id,
        });
        assert.equal(request.status, 201);
        assert.equal(
          await db.swap.count({ where: { requestId: request.data.id } }),
          0,
        );
        assert.equal(
          (
            await call(
              "PATCH",
              `/swap-requests/${request.data.id}/status`,
              tc,
              { newStatus: "ACCEPTED" },
            )
          ).status,
          403,
        );
        assert.equal(
          (
            await call(
              "PATCH",
              `/swap-requests/${request.data.id}/status`,
              tb,
              { newStatus: "COMPLETED" },
            )
          ).status,
          422,
        );
        const accepted = await call(
          "PATCH",
          `/swap-requests/${request.data.id}/status`,
          tb,
          { newStatus: "ACCEPTED" },
        );
        assert.equal(accepted.status, 200);
        swapId = accepted.data.redirectId;
        assert.ok(swapId);
        assert.equal(
          (
            await call(
              "PATCH",
              `/swap-requests/${request.data.id}/status`,
              tb,
              { newStatus: "ACCEPTED" },
            )
          ).data.redirectId,
          swapId,
        );
        assert.equal(
          await db.swap.count({ where: { requestId: request.data.id } }),
          1,
        );
        for (const method of ["GET", "POST"] as const)
          assert.equal(
            (
              await call(
                method,
                method === "GET"
                  ? `/swaps/${swapId}`
                  : `/swaps/${swapId}/log-session`,
                tc,
                method === "POST" ? { sessionNumber: 1 } : undefined,
              )
            ).status,
            403,
          );
        const approved = await call("POST", `/swaps/${swapId}/agreement`, ta, {
          sessions: 1,
          duration: 1,
          agreementVersion: 1,
          agreedToTerms: true,
        });
        assert.equal(approved.status, 200);
        assert.equal(approved.data.swap.status, "PENDING_AGREEMENT");
        const version = approved.data.swap.agreementVersion;
        assert.equal(
          (
            await call("POST", `/swaps/${swapId}/agreement`, tb, {
              sessions: 1,
              duration: 1,
              agreementVersion: version - 1,
              agreedToTerms: true,
            })
          ).status,
          409,
        );
        assert.equal(
          (
            await call("POST", `/swaps/${swapId}/agreement`, tb, {
              sessions: 1,
              duration: 1,
              agreementVersion: version,
              agreedToTerms: true,
            })
          ).data.swap.status,
          "CONFIRMED",
        );
        assert.equal(
          (await call("POST", "/reputation/submit", ta, { swapId, rating: 5 }))
            .status,
          409,
        );
        assert.equal(
          (
            await call("POST", "/chat/send", tc, {
              swapId,
              receiverId: b.id,
              content: "Not a participant",
            })
          ).status,
          403,
        );
        assert.equal(
          (
            await call("POST", "/chat/send", ta, {
              swapId,
              receiverId: c.id,
              content: "Wrong recipient",
            })
          ).status,
          422,
        );
        assert.equal(
          (
            await call("POST", "/chat/send", ta, {
              swapId,
              receiverId: b.id,
              content: "Synthetic message",
            })
          ).status,
          201,
        );
        assert.equal((await call("POST",`/swaps/${swapId}/log-session`,ta,{sessionNumber:1,completedAt:new Date(Date.now()+60000).toISOString()})).status,422);
        const scheduledStart=Date.now()+60000;
        assert.equal(
          (
            await call("POST", "/sessions", ta, {
              swapId,
              sessionNumber: 1,
              scheduledAt: new Date(scheduledStart).toISOString(),
              meetingLink: "https://example.invalid/fixture",
            })
          ).status,
          201,
        );
        assert.equal((await call("POST",`/swaps/${swapId}/log-session`,ta,{sessionNumber:1,completedAt:new Date(Date.now()+60000).toISOString()})).status,422);
        step.mock.timers.enable({apis:["Date"],now:scheduledStart+3600_000-1});
        step.after(()=>step.mock.timers.reset());
        assert.equal((await call("POST",`/swaps/${swapId}/log-session`,ta,{sessionNumber:1,completedAt:new Date(Date.now()+60000).toISOString()})).status,422);
        step.mock.timers.setTime(scheduledStart+3600_000);
        for (const token of [ta, tb]) {
          const results = await Promise.all([
            call("POST", `/swaps/${swapId}/log-session`, token, {
              sessionNumber: 1,
            }),
            call("POST", `/swaps/${swapId}/log-session`, token, {
              sessionNumber: 1,
            }),
          ]);
          assert.ok(results.every((r) => [200, 409].includes(r.status)));
        }
        assert.equal(
          await db.sessionConfirmation.count({ where: { swapId } }),
          2,
        );
        assert.equal(
          (
            await call("POST", "/sessions", ta, {
              swapId,
              sessionNumber: 1,
              scheduledAt: new Date(Date.now() + 86400_000).toISOString(),
            })
          ).status,
          409,
        );
        assert.equal(
          (await call("POST", "/reputation/submit", ta, { swapId, rating: 6 }))
            .status,
          422,
        );
        assert.equal(
          (await call("POST", "/reputation/submit", tc, { swapId, rating: 5 }))
            .status,
          403,
        );
        assert.equal(
          (
            await call("POST", "/reputation/submit", ta, {
              swapId,
              partnerId: c.id,
              rating: 5,
            })
          ).status,
          422,
        );
        const first = await call("POST", "/reputation/submit", ta, {
          swapId,
          rating: 5,
        });
        assert.equal(first.status, 200);
        assert.equal(
          (await call("POST", "/reputation/submit", ta, { swapId, rating: 5 }))
            .data.id,
          first.data.id,
        );
        assert.equal(
          (await db.swap.findUniqueOrThrow({ where: { id: swapId } })).status,
          "CONFIRMED",
        );
        assert.equal(
          (await call("POST", "/reputation/submit", tb, { swapId, rating: 5 }))
            .status,
          200,
        );
        const finished = await db.swap.findUniqueOrThrow({
          where: { id: swapId },
        });
        assert.equal(finished.status, "COMPLETED");
        assert.ok(finished.completedAt);
        const peer = (await call("GET", "/matches", ta)).data.find(
          (p: any) => p.id === b.id,
        );
        assert.equal(peer.matchScore, 100);
        assert.equal(
          (await call("DELETE", `/swaps/cancel/swap/${swapId}`, tc)).status,
          403,
        );
      },
    );
    async function importBank(level: "BASIC" | "ADVANCED", threshold = 80) {
      const input = {
        skillId: skillA.id,
        level,
        title: "Synthetic fixture bank",
        learningOutcomes: `Synthetic test-only ${level} learning outcomes for threshold ${threshold}.`,
        questionCount: level === "BASIC" ? 10 : 5,
        passingPercent: threshold,
        items: Array.from({ length: level === "BASIC" ? 12 : 7 }, (_, i) => ({
          kind: level === "BASIC" ? "MULTIPLE_CHOICE" : "APPLIED_CHOICE",
          prompt: `Synthetic ${level} fixture item ${i}`,
          competency: "Fixture only",
          rubric: "One point for the configured synthetic choice",
          points: 1,
          options: [
            { text: "Synthetic correct choice", isCorrect: true },
            { text: "Synthetic incorrect choice", isCorrect: false },
          ],
        })),
      };
      const imported = await call(
        "POST",
        "/admin/assessments/versions",
        tad,
        input,
      );
      assert.equal(imported.status, 201);
      assert.equal(
        (
          await call(
            "POST",
            `/admin/assessments/versions/${imported.data.id}/publish`,
            tad,
            {},
          )
        ).status,
        409,
      );
      assert.equal(
        (
          await call(
            "POST",
            `/admin/assessments/versions/${imported.data.id}/validate`,
            tad,
            { validationNotes: "Synthetic test-only validation fixture" },
          )
        ).status,
        200,
      );
      assert.equal(
        (
          await call(
            "POST",
            `/admin/assessments/versions/${imported.data.id}/publish`,
            tad,
            {},
          )
        ).status,
        200,
      );
      return imported.data.id;
    }
    async function responseFor(id: string, correct: number) {
      const attempt = await db.assessmentAttempt.findUniqueOrThrow({
        where: { id },
        include: {
          items: {
            orderBy: { position: "asc" },
            include: { item: { include: { options: true } } },
          },
        },
      });
      return attempt.items.map((q, i) => ({
        questionId: q.id,
        optionId: q.item.options.find((o) => o.isCorrect === i < correct)!.id,
      }));
    }
    await t.test(
      "assessment ownership, version snapshots, secure grading and monotonic tiers",
      async () => {
        assert.equal((await call("GET", "/admin/assessments", ta)).status, 403);
        assert.equal(
          (
            await call(
              "POST",
              `/assessments/offerings/${offering.id}/attempts`,
              ta,
              { level: "ADVANCED" },
            )
          ).status,
          403,
        );
        assert.equal(
          (await call("GET", `/assessments/offerings/${offering.id}`, tb))
            .status,
          404,
        );
        await importBank("BASIC");
        await importBank("ADVANCED");
        const starts = await Promise.all([
          call("POST", `/assessments/offerings/${offering.id}/attempts`, ta, {
            level: "BASIC",
          }),
          call("POST", `/assessments/offerings/${offering.id}/attempts`, ta, {
            level: "BASIC",
          }),
        ]);
        assert.ok(starts.every((r) => [201, 409].includes(r.status)));
        const started = await call(
          "POST",
          `/assessments/offerings/${offering.id}/attempts`,
          ta,
          { level: "BASIC" },
        );
        assert.equal(started.status, 201);
        const id = started.data.id;
        assert.equal(started.data.questions.length, 10);
        assert.equal(
          await db.assessmentAttempt.count({
            where: { offeringId: offering.id, level: "BASIC" },
          }),
          1,
        );
        const repeated = await call("GET", `/assessments/attempts/${id}`, ta);
        assert.deepEqual(repeated.data.questions, started.data.questions);
        assertPublic({ questions: repeated.data.questions });
        assert.equal(
          (await call("GET", `/assessments/attempts/${id}`, tb)).status,
          404,
        );
        assert.equal(
          (
            await call("POST", `/assessments/attempts/${id}/submit`, ta, {
              answers: [],
              score: 100,
              tier: "VERIFIED",
            })
          ).status,
          422,
        );
        await importBank("BASIC", 100);
        const passed = await call(
          "POST",
          `/assessments/attempts/${id}/submit`,
          ta,
          { answers: await responseFor(id, 8) },
        );
        assert.equal(passed.status, 200);
        assert.equal(passed.data.passingPercent, 80);
        assert.equal(
          passed.data.learningOutcomes,
          "Synthetic test-only BASIC learning outcomes for threshold 80.",
        );
        assert.equal(passed.data.score, 80);
        assert.equal(passed.data.tier, "AMATEUR");
        assert.equal(
          (
            await call("POST", `/assessments/attempts/${id}/submit`, ta, {
              answers: [],
            })
          ).data.score,
          80,
        );
        const advanced = await call(
          "POST",
          `/assessments/offerings/${offering.id}/attempts`,
          ta,
          { level: "ADVANCED" },
        );
        assert.equal(advanced.status, 201);
        const failed = await call(
          "POST",
          `/assessments/attempts/${advanced.data.id}/submit`,
          ta,
          { answers: await responseFor(advanced.data.id, 3) },
        );
        assert.equal(failed.data.status, "FAILED");
        assert.equal(failed.data.tier, "AMATEUR");
        assert.equal(
          (
            await call(
              "POST",
              `/assessments/offerings/${offering.id}/attempts`,
              ta,
              { level: "ADVANCED" },
            )
          ).status,
          429,
        );
        await importBank("ADVANCED");
        await call(
          "PATCH",
          `/profile/skills/offer/${offering.id}/prompts`,
          ta,
          { level: "ADVANCED" },
        );
        await call("DELETE", `/profile/skills/offer/${skillA.id}`, ta);
        const restored = await call("POST", "/profile/skills/offer", ta, {
          skillId: skillA.id,
        });
        assert.equal(restored.data.offering.id, offering.id);
        assert.equal(restored.data.offering.tier, "AMATEUR");
        assert.equal(
          (
            await call(
              "POST",
              `/assessments/offerings/${offering.id}/attempts`,
              ta,
              { level: "ADVANCED" },
            )
          ).status,
          429,
        );
        await db.assessmentAttempt.update({
          where: { id: advanced.data.id },
          data: { gradedAt: new Date(Date.now() - 25 * 3600_000) },
        });
        const next = await call(
          "POST",
          `/assessments/offerings/${offering.id}/attempts`,
          ta,
          { level: "ADVANCED" },
        );
        assert.equal(next.status, 201);
        assert.equal(
          (
            await call(
              "POST",
              `/assessments/attempts/${next.data.id}/submit`,
              ta,
              { answers: await responseFor(next.data.id, 4) },
            )
          ).data.tier,
          "VERIFIED",
        );
        const sameSkill = await call("POST", "/profile/skills/offer", tb, {
          skillId: skillA.id,
        });
        assert.equal(sameSkill.data.offering.tier, "NOT_ASSESSED");
        const publicProfile = await call("GET", `/users/${a.id}/profile`, tb);
        assertPublic(publicProfile.data);
        assert.equal(
          publicProfile.data.offeredSkills.find((s: any) => s.id === skillA.id)
            .tier,
          "VERIFIED",
        );
        assert.equal(
          (await call("GET", "/matches", ta)).data.find(
            (p: any) => p.id === b.id,
          ).matchScore,
          100,
        );
      },
    );
    await t.test(
      "expiry and retake limits cannot be bypassed by new bank versions",
      async () => {
        const saved = await call("POST", "/profile/skills/offer", tc, {
          skillId: skillA.id,
        });
        const id = saved.data.offering.id;
        for (let i = 0; i < 3; i++) {
          const started = await call(
            "POST",
            `/assessments/offerings/${id}/attempts`,
            tc,
            { level: "BASIC" },
          );
          assert.equal(started.status, 201);
          if (i === 0) {
            await db.assessmentAttempt.update({
              where: { id: started.data.id },
              data: { expiresAt: new Date(Date.now() - 1000) },
            });
            assert.equal(
              (
                await call(
                  "POST",
                  `/assessments/attempts/${started.data.id}/submit`,
                  tc,
                  { answers: [] },
                )
              ).data.status,
              "EXPIRED",
            );
          } else
            assert.equal(
              (
                await call(
                  "POST",
                  `/assessments/attempts/${started.data.id}/submit`,
                  tc,
                  { answers: [] },
                )
              ).data.status,
              "FAILED",
            );
          await db.assessmentAttempt.update({
            where: { id: started.data.id },
            data: {
              gradedAt: new Date(Date.now() - 25 * 3600_000),
              expiresAt: new Date(Date.now() - 25 * 3600_000),
            },
          });
        }
        await importBank("BASIC");
        assert.equal(
          (
            await call("POST", `/assessments/offerings/${id}/attempts`, tc, {
              level: "BASIC",
            })
          ).status,
          429,
        );
        assert.equal(
          await db.assessmentAttempt.count({ where: { offeringId: id } }),
          3,
        );
      },
    );
    await t.test(
      "stale requests, withdrawal, and confirmed cancellations preserve eligibility and outcomes",
      async () => {
        const request = await call("POST", "/swaps/request", ta, {
          receiverId: b.id,
          offeredSkillId: skillA.id,
          wantedSkillId: skillB.id,
        });
        assert.equal(request.status, 201);
        await call("DELETE", `/profile/skills/offer/${skillA.id}`, ta);
        assert.equal(
          (
            await call(
              "PATCH",
              `/swap-requests/${request.data.id}/status`,
              tb,
              { newStatus: "ACCEPTED" },
            )
          ).status,
          409,
        );
        assert.equal(
          (await call("DELETE", `/swaps/cancel/request/${request.data.id}`, ta))
            .status,
          200,
        );
        assert.equal(
          await db.swap.count({ where: { requestId: request.data.id } }),
          0,
        );
        const restored = await call("POST", "/profile/skills/offer", ta, {
          skillId: skillA.id,
        });
        assert.equal(restored.data.offering.tier, "VERIFIED");
        const next = await call("POST", "/swaps/request", ta, {
          receiverId: b.id,
          offeredSkillId: skillA.id,
          wantedSkillId: skillB.id,
        });
        assert.equal(next.status, 201);
        const accepted = await call(
          "PATCH",
          `/swap-requests/${next.data.id}/status`,
          tb,
          { newStatus: "ACCEPTED" },
        );
        assert.equal(accepted.status, 200);
        const id = accepted.data.redirectId;
        const initial = (await call("GET", `/swaps/${id}`, ta)).data;
        assert.equal(initial.duration, null);
        const first = await call("POST", `/swaps/${id}/agreement`, ta, {
          sessions: 4, duration: 1, agreedToTerms: true,
          agreementVersion: initial.agreementVersion,
        });
        assert.equal(first.status, 200, JSON.stringify(first.data));
        const current = first.data.swap;
        assert.equal(current.agreementVersion, initial.agreementVersion + 1);
        assert.equal(current.status, "PENDING_AGREEMENT");
        assert.ok(current.requesterApprovedAt);
        assert.equal(current.receiverApprovedAt, null);
        const stale = await call("POST", `/swaps/${id}/agreement`, tb, {
          sessions: 4, duration: 1, agreedToTerms: true,
          agreementVersion: initial.agreementVersion,
        });
        assert.equal(stale.status, 409);
        assert.equal(stale.data.error, "Agreement terms changed. Reload and review before signing.");
        const afterStale = (await call("GET", `/swaps/${id}`, ta)).data;
        assert.equal(afterStale.agreementVersion, current.agreementVersion);
        assert.equal(afterStale.requesterApprovedAt, current.requesterApprovedAt);
        assert.equal(afterStale.receiverApprovedAt, null);
        const second = await call("POST", `/swaps/${id}/agreement`, tb, {
          sessions: 4, duration: 1, agreedToTerms: true,
          agreementVersion: current.agreementVersion,
        });
        assert.equal(second.status, 200, JSON.stringify(second.data));
        assert.equal(second.data.swap.agreementVersion, current.agreementVersion);
        assert.equal(second.data.swap.status, "CONFIRMED");
        assert.equal(second.data.swap.requesterApprovedAt, current.requesterApprovedAt);
        assert.ok(second.data.swap.receiverApprovedAt);
        assert.equal(
          (await call("DELETE", `/swaps/cancel/swap/${id}`, ta)).status,
          200,
        );
        assert.equal(
          (await call("DELETE", `/swaps/cancel/swap/${id}`, ta)).status,
          200,
        );
        assert.equal(
          (await db.swap.findUniqueOrThrow({ where: { id } })).status,
          "CANCELLED",
        );
        const peer = (await call("GET", "/matches", ta)).data.find(
          (p: any) => p.id === b.id,
        );
        assert.equal(peer.metrics.completionRate, 0.5);
        assert.equal(peer.matchScore, 85);
      },
    );
    await t.test("KnoxHub and direct profiles enforce campus and account eligibility without returning private fields", async () => {
      const endpoint = "/matches/hub?format=discovery-v1";
      const deletedId = randomUUID();
      const createIneligible = (label: string, flags: { id?: string; email?: string; isSuspended?: boolean; emailVerifiedAt?: Date | null }) =>
        db.user.create({ data: {
          name: `Synthetic ${label}`, email: `${prefix}-${label}lag@fixture.example`, emailVerifiedAt: new Date(),
          passwordHash: hash, offeringLinks: { create: { skillId: skillA.id } }, ...flags,
        } });
      const [suspended, unverified, outsideCampus, deleted] = await Promise.all([
        createIneligible("suspended", { isSuspended: true }),
        createIneligible("unverified", { emailVerifiedAt: null }),
        createIneligible("outside", { email: `${prefix}@outside.example` }),
        createIneligible("deleted", { id: deletedId, email: deletedAccountEmail(deletedId) }),
      ]);
      assert.equal((await call("GET", endpoint)).status, 401);
      assert.equal((await call("GET", `/users/${b.id}/profile`)).status, 401);
      assert.equal((await call("GET", endpoint, tad)).status, 403);
      const directory = await call("GET", endpoint, ta);
      assert.equal(directory.status, 200);
      assertPublic(directory.data);
      const ids = directory.data.listings.map((listing: { id: string }) => listing.id);
      assert.ok(ids.includes(b.id));
      assert.ok(!ids.includes(a.id));
      for (const user of [suspended, unverified, outsideCampus, deleted]) {
        assert.ok(!ids.includes(user.id));
        assert.equal((await call("GET", `/users/${user.id}/profile`, ta)).status, 404);
        const token = await tokenFor(user.id);
        assert.equal((await call("GET", endpoint, token)).status, 403);
        assert.equal((await call("GET", `/users/${b.id}/profile`, token)).status, 403);
      }
      const profile = await call("GET", `/users/${b.id}/profile`, ta);
      assert.equal(profile.status, 200);
      assertPublic(profile.data);
    });

    await t.test("repeat exchanges, versioned discovery and authoritative session declarations preserve integrity", async () => {
      await call("POST", "/profile/skills/want", ta, { skillId: extra.id });
      const historyIds: string[] = [];
      for (const [requester, receiver, receiverId, offered, wanted] of [
        [ta, tb, b.id, skillA.id, skillB.id],
        [tb, ta, a.id, skillB.id, skillA.id],
        [ta, tb, b.id, skillA.id, extra.id],
      ] as const) {
        const request = await call("POST", "/swaps/request", requester, { receiverId, offeredSkillId: offered, wantedSkillId: wanted });
        assert.equal(request.status, 201);
        assert.equal((await call("POST", "/swaps/request", requester, { receiverId, offeredSkillId: offered, wantedSkillId: wanted })).status, 409);
        const accepted = await call("PATCH", `/swap-requests/${request.data.id}/status`, receiver, { newStatus: "ACCEPTED" });
        assert.equal(accepted.status, 200); const id = accepted.data.redirectId; historyIds.push(id);
        const first = await call("POST", `/swaps/${id}/agreement`, requester, { sessions: 2, agreementVersion: 1, agreedToTerms: true });
        const second = await call("POST", `/swaps/${id}/agreement`, receiver, { sessions: 2, agreementVersion: first.data.swap.agreementVersion, agreedToTerms: true });
        assert.equal(second.data.swap.status, "CONFIRMED");
        assert.equal((await call("POST", "/swaps/request", requester, { receiverId, offeredSkillId: offered, wantedSkillId: wanted })).status, 409);
        for (const body of [{ sessionNumber: 1, completedNow: false }, { sessionNumber: 1, completedNow: true, completedAt: new Date().toISOString() }, { sessionNumber: 2, completedNow: true }, { sessionNumber: 1, completedAt: "invalid" }, { sessionNumber: 1, completedAt: new Date(Date.now()+60000).toISOString() }, { sessionNumber: 1, completedAt: "2000-01-01T00:00:00Z" }]) {
          assert.ok([422,409].includes((await call("POST", `/swaps/${id}/log-session`, requester, body)).status));
        }
        assert.equal((await call("POST", `/swaps/${id}/log-session`, tc, { sessionNumber: 1, completedNow: true })).status, 403);
        const before = Date.now();
        const concurrent = await Promise.all([1,2].map(() => call("POST", `/swaps/${id}/log-session`, requester, { sessionNumber: 1, completedNow: true })));
        assert.deepEqual(concurrent.map(r=>r.status), [200,200]);
        const row = await db.sessionConfirmation.findFirstOrThrow({ where: { swapId:id, participantId: requester===ta?a.id:b.id, sessionNumber:1 } });
        assert.ok(row.actualCompletedAt!.getTime() >= before && row.actualCompletedAt!.getTime() <= Date.now());
        assert.equal(await db.sessionConfirmation.count({ where: {swapId:id} }), 1);
        assert.equal((await call("GET", `/swaps/${id}`, requester)).data.receiverSessions + (await call("GET", `/swaps/${id}`, requester)).data.requesterSessions, 1);
        assert.equal((await call("POST", "/reputation/submit", requester, { swapId:id, rating:5 })).status,409);
        // The second participant and subsequent session must be independent.
        for (const token of [receiver, requester, receiver]) {
          const sessionNumber = token===receiver && (await db.sessionConfirmation.count({where:{swapId:id,participantId:receiver===ta?a.id:b.id}}))===0 ? 1 : 2;
          const body = sessionNumber===2 ? {sessionNumber, completedAt:new Date().toISOString()} : {sessionNumber, completedNow:true};
          assert.equal((await call("POST", `/swaps/${id}/log-session`, token, body)).status,200);
        }
        for (const token of [requester,receiver]) assert.equal((await call("POST", "/reputation/submit", token, {swapId:id,rating:5})).status,200);
        assert.equal((await call("GET", `/swaps/${id}`, requester)).data.status,"COMPLETED");
        assert.equal((await call("POST", `/swaps/${id}/log-session`, requester, {sessionNumber:1,completedNow:true})).status,200);
        assert.ok((await call("GET","/matches",ta)).data.some((peer:any)=>peer.id===b.id));
      }
      // Invalid legacy evidence may not suppress otherwise reciprocal discovery or requests.
      await db.swap.update({where:{id:historyIds[0]},data:{integrityVerified:false}});
      const general=await db.user.create({data:{name:"SYNTHETIC NONRECIPROCAL MARKETPLACE",email:`${prefix}-marketlag@fixture.example`,emailVerifiedAt:new Date(),offeringLinks:{create:{skillId:skillA.id}}}});
      const legacy = await call("GET", "/matches/hub",ta);
      const versioned = await call("GET", "/matches/hub?format=discovery-v1",ta);
      assert.ok(Array.isArray(legacy.data));assert.deepEqual(versioned.data.listings.map((p:any)=>p.id),legacy.data.map((p:any)=>p.id));assert.ok(Array.isArray(versioned.data.skillTrends));
      assert.equal((await call("GET","/matches/hub?format=unknown",ta)).status,422);
      const peer=legacy.data.find((p:any)=>p.id===b.id);assert.ok(peer.isReciprocal);assert.equal(peer.matchScore,null);
      const nonreciprocal=versioned.data.listings.find((p:any)=>p.id===general.id);assert.equal(nonreciprocal.isReciprocal,false);assert.equal(nonreciprocal.matchScore,null);assert.equal(nonreciprocal.matchDetails,null);
      const oldListing=legacy.data.find((p:any)=>p.id===general.id);assert.equal(oldListing.matchScore,null);assert.equal(oldListing.matchDetails.uniqueRatingPartners,0);assert.ok(Array.isArray(oldListing.matchDetails.missing));assert.equal(oldListing.matchDetails.proximity.value,null);assert.equal(oldListing.matchDetails.contributions,undefined);
      // Entirely different reciprocal skills with the same partner remain valid too.
      const java=await call("POST","/profile/skills/offer",ta,{presetKey:"java-programming-fundamentals"});
      const excel=await call("POST","/profile/skills/offer",tb,{presetKey:"microsoft-excel-fundamentals"});
      await call("POST","/profile/skills/want",ta,{skillId:excel.data.skill.id});await call("POST","/profile/skills/want",tb,{skillId:java.data.skill.id});
      const different=await call("POST","/swaps/request",ta,{receiverId:b.id,offeredSkillId:java.data.skill.id,wantedSkillId:excel.data.skill.id});assert.equal(different.status,201);assert.equal((await call("DELETE",`/swaps/cancel/request/${different.data.id}`,ta)).status,200);
      const repeat=await call("POST","/swaps/request",ta,{receiverId:b.id,offeredSkillId:skillA.id,wantedSkillId:skillB.id});assert.equal(repeat.status,201);
      assert.equal((await call("DELETE",`/swaps/cancel/request/${repeat.data.id}`,ta)).status,200);
      await db.swap.update({where:{id:historyIds[0]},data:{integrityVerified:true}});
    });
    await t.test("default-closed Advanced access withholds pinned questions without altering attempts or earned tiers", async () => {
      const version=await db.assessmentVersion.findFirstOrThrow({where:{bank:{skillId:skillA.id,level:"ADVANCED"}},include:{bank:true,items:{include:{options:true}}}});
      const item=version.items[0];const deadline=new Date(Date.now()+60000);
      const attempt=await db.assessmentAttempt.create({data:{offeringId:offering.id,level:"ADVANCED",versionId:version.id,attemptNumber:99,passingPercent:80,policy:{},expiresAt:deadline,items:{create:{itemId:item.id,position:0,optionOrder:item.options.map(o=>o.id)}}}});
      const tier=(await db.userOfferedSkill.findUniqueOrThrow({where:{id:offering.id}})).tier;
      const draft = await call("POST", "/admin/assessments/versions", tad, {skillId:skillA.id,level:"ADVANCED",title:version.bank?.title || "Synthetic retained Advanced bank",learningOutcomes:version.learningOutcomes,questionCount:version.questionCount,passingPercent:version.passingPercent,durationMinutes:version.durationMinutes,items:version.items.map(i=>({kind:i.kind,prompt:i.prompt,competency:i.competency,rubric:i.rubric,points:i.points,options:i.options.map(o=>({text:o.text,isCorrect:o.isCorrect}))}))});
      assert.equal(draft.status,201);
      assert.equal((await call("POST",`/admin/assessments/versions/${draft.data.id}/validate`,tad,{validationNotes:"Synthetic software-fixture review, not academic approval"})).status,200);
      config.advancedAssessmentsEnabled=false;
      try {
        const publication=await call("POST",`/admin/assessments/versions/${draft.data.id}/publish`,tad,{});
        assert.equal(publication.status,409);assert.match(publication.data.error,/Advanced publication is disabled/);
        assert.equal((await call("POST",`/admin/assessments/versions/${draft.data.id}/publish`,tc,{})).status,403);
        assert.equal((await db.assessmentVersion.findUniqueOrThrow({where:{id:draft.data.id}})).status,"DRAFT");
        const availability=(await call("GET",`/assessments/offerings/${offering.id}`,ta)).data;
        assert.equal(availability.levels.find((l:any)=>l.level==="ADVANCED").eligible,false);
        assert.equal((await call("POST",`/assessments/offerings/${offering.id}/attempts`,ta,{level:"ADVANCED"})).status,409);
        const view=(await call("GET",`/assessments/attempts/${attempt.id}`,ta)).data;assert.equal(view.assessmentRestricted,true);assert.deepEqual(view.questions,[]);
        assert.equal((await call("POST",`/assessments/attempts/${attempt.id}/submit`,ta,{answers:[]})).status,409);
        assert.equal((await call("GET",`/assessments/attempts/${attempt.id}`,tb)).status,404);
        const retained=await db.assessmentAttempt.findUniqueOrThrow({where:{id:attempt.id}});assert.equal(retained.status,"IN_PROGRESS");assert.equal(retained.expiresAt.getTime(),deadline.getTime());assert.equal(retained.submittedAt,null);
        assert.equal((await db.userOfferedSkill.findUniqueOrThrow({where:{id:offering.id}})).tier,tier);
        const completed=await db.assessmentAttempt.findFirstOrThrow({where:{offeringId:offering.id,level:"ADVANCED",status:"PASSED"}});
        const history=(await call("GET",`/assessments/attempts/${completed.id}`,ta)).data;assert.equal(history.status,"PASSED");assert.equal(history.tier,"VERIFIED");
      } finally { config.advancedAssessmentsEnabled=true; }
      assert.equal((await call("GET",`/assessments/attempts/${attempt.id}`,ta)).data.questions.length,1);
    });
    await t.test(
      "institutional verification fallback, reporting and suspension retain records",
      async () => {
        const email = `${prefix}-newlag@fixture.example`;
        const input={
          name: "Synthetic registered student",
          email,
          password: "Fixture-password-123!",
          programId: program.id,
          yearLevelId: year.id,
          termsAccepted: true,
          noticeVersion: config.registrationConsent!.version,
        };
        for(const accepted of [undefined,false])assert.equal((await call("POST","/auth/register",undefined,{...input,email:randomUUID()+"lag@fixture.example",termsAccepted:accepted})).status,422);
        assert.equal((await call("POST","/auth/register",undefined,{...input,email:randomUUID()+"lag@fixture.example",noticeVersion:"stale-notice"})).status,409);
        assert.equal(await db.user.count({where:{email}}),0);
        const registration = await call("POST", "/auth/register", undefined, input);
        assert.equal(registration.status, 201);
        const consent=await db.$queryRaw<Array<{noticeVersion:string;acceptedAt:Date}>>`SELECT noticeVersion,acceptedAt FROM RegistrationConsent WHERE userId=(SELECT id FROM User WHERE email=${email})`;
        assert.equal(consent.length,1);assert.equal(consent[0].noticeVersion,config.registrationConsent!.version);assert.ok(Math.abs(Date.now()-consent[0].acceptedAt.getTime())<10000);
        assert.equal(
          (
            await call("POST", "/auth/login", undefined, {
              email,
              password: "Fixture-password-123!",
            })
          ).status,
          403,
        );
        const delivery = deliveries.find((d) => d.email === email)!;
        assert.ok(delivery);
        const token = new URLSearchParams(
          new URL(delivery.link).hash.slice(1),
        ).get("token");
        assert.equal(
          (await call("POST", "/auth/verify-email", undefined, { token }))
            .status,
          200,
        );
        assert.equal(
          (await call("POST", "/auth/verify-email", undefined, { token }))
            .status,
          422,
        );
        const login = await call("POST", "/auth/login", undefined, {
          email,
          password: "Fixture-password-123!",
        });
        assert.equal(login.status, 200);
        assert.ok(login.data.token);
        assert.equal(
          (
            await call("POST", "/auth/register", undefined, {
              name: "Wrong campus",
              email: `${prefix}@fixture.example`,
              password: "Fixture-password-123!",
              programId: program.id,
              yearLevelId: year.id,
              termsAccepted: true,
              noticeVersion: config.registrationConsent!.version,
            })
          ).status,
          422,
        );
        const report = await call("POST", "/reports", tc, {
          targetId: b.id,
          reason: "NO_SHOW",
          description: "Synthetic test report",
        });
        assert.equal(report.status, 201);
        assert.equal(
          (
            await call("PATCH", `/admin/reports/${report.data.id}`, tad, {
              status: "DISMISSED",
              resolution: "Synthetic test resolution",
            })
          ).status,
          200,
        );
        assert.equal((await call("DELETE", `/admin/users/${c.id}`, tad)).status, 422);
        const suspensionInput = { reason: "SPAM_MISUSE", durationDays: 1, studentExplanation: "Synthetic administrator-reviewed restriction." };
        const preview = await call("POST", `/admin/users/${c.id}/suspensions/preview`, tad, suspensionInput);
        assert.equal(preview.status, 200);
        assert.equal((await call("POST", `/admin/users/${c.id}/suspensions`, tad, { ...suspensionInput, confirmationToken: preview.data.confirmationToken })).status, 201);
        assert.ok(await db.user.findUnique({ where: { id: c.id } }));
        assert.equal((await call("GET", "/profile", tc)).status, 401);
        assert.equal(
          (
            await call("POST", "/auth/password", login.data.token, {
              currentPassword: "Fixture-password-123!",
              newPassword: "Fixture-new-password-123!",
            })
          ).status,
          200,
        );
        assert.equal(
          (await call("GET", "/profile", login.data.token)).status,
          401,
        );
        assert.equal(
          (await call("GET", "/admin/dashboard-data", tad)).status,
          200,
        );
      },
    );
    await t.test("final confirmation serializes with ordinary cancellation and preserves confidential safety reports", async () => {
      const createExchange = async () => {
        const approvedAt = new Date(Date.now() - 60_000);
        return db.swap.create({ data: {
          status: "CONFIRMED", integrityVerified: true, sessions: 1,
          requesterId: a.id, receiverId: b.id, offeredSkillId: skillA.id, wantedSkillId: skillB.id,
          requesterApprovedAt: approvedAt, receiverApprovedAt: approvedAt,
        } });
      };
      const confirm = (id: string, token: string) =>
        call("POST", "/swaps/" + id + "/log-session", token, { sessionNumber: 1, completedNow: true });
      const cancel = (id: string, token = ta) => call("DELETE", "/swaps/cancel/swap/" + id, token);

      const race = await createExchange();
      assert.equal((await confirm(race.id, ta)).status, 200);
      const [confirmation, cancellation] = await Promise.all([confirm(race.id, tb), cancel(race.id)]);
      const persisted = await db.swap.findUniqueOrThrow({ where: { id: race.id } });
      assert.deepEqual(
        [confirmation.status, cancellation.status, persisted.receiverSessions, persisted.status],
        confirmation.status === 200 ? [200, 409, 1, "CONFIRMED"] : [409, 200, 0, "CANCELLED"],
      );
      assert.equal(await db.sessionConfirmation.count({ where: { swapId: race.id } }), confirmation.status === 200 ? 2 : 1);

      const ready = await createExchange();
      assert.equal((await confirm(ready.id, ta)).status, 200);
      assert.equal((await confirm(ready.id, tb)).status, 200);
      assert.equal((await cancel(ready.id, tad)).status, 403);
      assert.equal((await cancel(ready.id)).status, 409);
      assert.equal((await cancel(ready.id, tb)).status, 409);
      assert.equal((await call("GET", "/swaps/" + ready.id, tb)).data.canReview, true);
      assert.equal(await db.review.count({ where: { swapId: ready.id } }), 0);
      const safety = await call("POST", "/swaps/" + ready.id + "/safety-cancellation", tb, { description: "Synthetic safety concern" });
      assert.equal(safety.status, 200);
      const report = await db.userReport.findUniqueOrThrow({ where: { id: safety.data.reportId } });
      assert.equal(report.reporterId, b.id);
      assert.equal(report.targetId, a.id);
      assert.equal((await db.swap.findUniqueOrThrow({ where: { id: ready.id } })).status, "CANCELLED");
    });
    await t.test("student skill setup persists and retries both sides with preset authorization", async () => {
      const student = await db.user.create({ data: { name: "Synthetic new student", email: prefix + "-setup-lag@fixture.example", emailVerifiedAt: new Date() } });
      const studentToken = await tokenFor(student.id);
      const body = { teach: ["java-programming-fundamentals"], learn: ["microsoft-excel-fundamentals"] };
      const path = "/profile/skills/onboarding";
      assert.equal((await call("POST", path, tad, body)).status, 403);
      assert.equal((await call("POST", path, studentToken, { ...body, learn: ["missing-preset"] })).status, 422);
      assert.equal(await db.userOfferedSkill.count({ where: { userId: student.id } }), 0);
      assert.equal((await call("POST", path, studentToken, body)).status, 201);
      assert.equal((await call("POST", path, studentToken, body)).status, 201);
      const saved = (await call("GET", "/profile", studentToken)).data;
      assert.deepEqual(saved.offeredSkills.map((skill: { name: string }) => skill.name), ["Java Programming Fundamentals"]);
      assert.deepEqual(saved.wantedSkills.map((skill: { name: string }) => skill.name), ["Microsoft Excel Fundamentals"]);
      assert.equal(await db.userOfferedSkill.count({ where: { userId: student.id } }), 1);
    });
    await t.test("name validation is authoritative and the administrator audit keeps legacy records readable", async () => {
      const legacy = "Synthetic Legacy 2026 BSCS";
      const email = prefix + "-legacy-namelag@fixture.example";
      const legacyUser = await db.user.create({ data: { name: legacy, email, emailVerifiedAt: new Date(), passwordHash: hash } });
      const logged = await call("POST", "/auth/login", undefined, { email, password: "Fixture-password-123!" });
      assert.equal(logged.status, 200);
      const token = logged.data.token;
      for (const name of ["", "  ", "Synthetic 😀", "Synthetic 2", "Synthetic BSCS", "x".repeat(101)]) {
        const update = await call("PUT", "/profile/update", token, { name, bio: "Must not be written" });
        assert.equal(update.status, 422);
        assert.equal(update.data.error, "Please enter a valid name without numbers, emojis, or unrelated information.");
      }
      assert.equal((await call("PUT", "/profile/update", token, { name: legacy, bio: "Updated safely" })).status, 200);
      assert.equal((await db.user.findUniqueOrThrow({ where: { id: legacyUser.id } })).name, legacy);
      const query = "/admin/users?includePresence=false&nameReview=true&search=" + encodeURIComponent(email);
      assert.equal((await call("GET", query, token)).status, 403);
      const flagged = await call("GET", query, tad);
      assert.equal(flagged.status, 200);
      assert.equal(flagged.data.total, 1);
      assert.deepEqual(flagged.data.users.map((row: { name: string }) => row.name), [legacy]);
      assert.equal((await call("PUT", "/profile/update", token, { name: "  Niño   O’Connor-Dela Peña Jr. " })).status, 200);
      assert.equal((await db.user.findUniqueOrThrow({ where: { id: legacyUser.id } })).name, "Niño O’Connor-Dela Peña Jr.");
      assert.equal((await call("GET", query, tad)).data.total, 0);

      const registration = { name: "Student123", email: prefix + "-new-namelag@fixture.example",
        password: "Fixture-password-123!", programId: program.id, yearLevelId: year.id,
        noticeVersion: config.registrationConsent!.version, termsAccepted: true };
      assert.equal((await call("POST", "/auth/register", undefined, registration)).status, 422);
      assert.equal((await call("POST", "/auth/register", undefined, { ...registration, name: "Ma. Élena Dela Peña III" })).status, 201);
    });
  } finally {
    server.close();
    await once(server, "close");
    await db.$disconnect();
  }
});
