import { normalizePersonalName, personalNameError } from "../lib/personalName";
import { validateAcademicSelection } from "../services/academics";
import express from "express";
import { AssessmentAccess, publishedReviewedVersion } from "../services/assessmentService";
import { allowance, RETAKE_POLICY } from "../services/assessmentRules";
import { Prisma, PrismaClient } from "@prisma/client";
import { actor } from "../middleware/authMiddleware";
import { HttpError, onlyKeys, text } from "../lib/http";
import { portfolioSelect, publicPortfolio } from "../services/portfolios";
import { loadUserMetrics } from "../services/userMetrics";
import { lockLiveStudent } from "../services/deletedAccounts";
import { transaction } from "../lib/transaction";
import { authAttemptLimit, minute } from "../lib/authLimits";
import { PROFILE_PHOTO_MAX_BYTES, sanitizeProfilePhoto } from "../services/profilePhoto";
import { listSkillCatalog, presetSkills, resolveSkill, resolveStudentPreset } from "../services/skillCatalog";

async function connectSkill(tx: Prisma.TransactionClient, userId: string, skillId: string, type: "offer" | "want") {
  await tx.user.update({
    where: { id: userId },
    data: { [type === "offer" ? "offeredSkills" : "wantedSkills"]: { connect: { id: skillId } } },
  });
}

function saveOffering(tx: Prisma.TransactionClient, userId: string, skillId: string) {
  return tx.userOfferedSkill.upsert({
    where: { userId_skillId: { userId, skillId } },
    create: { userId, skillId },
    update: { isActive: true },
  });
}

export function profileRouter(db: PrismaClient, access: AssessmentAccess = {}) {
  const router = express.Router();
  const limitPhoto = authAttemptLimit({
    window: 10 * minute,
    network: 120,
    aggregate: 120,
    identity: { limit: 5, window: 10 * minute, key: actor },
  });

  router.post("/photo", limitPhoto,
    express.raw({ type: "application/octet-stream", limit: PROFILE_PHOTO_MAX_BYTES, inflate: false }),
    async (req, res) => {
      if (!Buffer.isBuffer(req.body)) throw new HttpError(422, "Choose a JPG, PNG or WebP image to upload.");
      const avatarUrl = await sanitizeProfilePhoto(req.body);
      const userId = actor(req);
      await transaction(db, async tx => {
        await lockLiveStudent(tx, userId);
        // Photos are inline values. Updating the row drops the previous reference atomically.
        await tx.user.update({ where: { id: userId }, data: { avatarUrl } });
      });
      res.json({ avatarUrl });
    },
  );
  router.get("/skill-catalog", async (_req, res) => { res.json(await listSkillCatalog(db)); });
  router.get("/", async (req, res) => {
    const now = new Date();
    const user = await db.user.findUnique({
      where: { id: actor(req) },
      select: {
        ...portfolioSelect,
        email: true,
        gender: true,
        role: true,
        emailVerifiedAt: true,
        offeringLinks: {
          where: { isActive: true },
          orderBy: { createdAt: "asc" },
          include: { skill: true, _count: { select: { attempts: { where: {
            OR: [{ status: { not: "IN_PROGRESS" } }, { expiresAt: { lte: now } }],
          } } } } },
        },
      },
    });
    if (!user) throw new HttpError(404, "User not found.");
    const banks = await db.assessmentBank.findMany({
      where: {
        skillId: { in: user.offeringLinks.map((o) => o.skillId) },
        versions: { some: publishedReviewedVersion },
      },
      select: { skillId: true, level: true },
    });
    const cooldownStart = new Date(+now - RETAKE_POLICY.cooldownHours * 3600000);
    const retakeWindowStart = new Date(+now - RETAKE_POLICY.windowHours * 3600000);
    // Only rows that can affect a start or resume decision are needed here.
    const attempts = await db.assessmentAttempt.findMany({
      where: {
        offeringId: { in: user.offeringLinks.map(o => o.id) },
        OR: [
          { level: "BASIC", OR: [
            { startedAt: { gt: retakeWindowStart } },
            { status: "FAILED", gradedAt: { gt: cooldownStart } },
            { status: { in: ["IN_PROGRESS", "EXPIRED"] }, expiresAt: { gt: cooldownStart } },
          ] },
          ...(access.advancedAssessmentsEnabled === true ? [
            { level: "ADVANCED" as const, status: "IN_PROGRESS" as const, expiresAt: { gt: now } },
          ] : []),
        ],
      },
      orderBy: { startedAt: "desc" },
      select: { id: true, offeringId: true, level: true, status: true, startedAt: true, expiresAt: true, gradedAt: true },
    });
    const offeredSkills = user.offeringLinks.map(o => {
      const ownAttempts = attempts.filter(a => a.offeringId === o.id);
      const basicAttempts = ownAttempts.filter(a => a.level === "BASIC");
      const resumable = (attempt: (typeof attempts)[number]) =>
        attempt.status === "IN_PROGRESS" && attempt.expiresAt > now;
      const basicAvailable = banks.some(b => b.skillId === o.skillId && b.level === "BASIC");
      // Retirement closes new starts. A valid attempt keeps its pinned version.
      const activeBasicAttemptId = basicAttempts.find(resumable)?.id ?? null;
      const retake = allowance(basicAttempts, now);
      return {
        id: o.skill.id,
        name: o.skill.name,
        category: o.skill.category,
        offeringId: o.id,
        tier: o.tier,
        hasAssessmentHistory: (o._count?.attempts ?? 0) > 0,
        activeBasicAttemptId,
        basicAvailable,
        basicStartEligible: basicAvailable && o.tier === "NOT_ASSESSED" && !activeBasicAttemptId && retake.allowed,
        basicNextEligibleAt: basicAvailable && o.tier === "NOT_ASSESSED" ? retake.nextEligibleAt : null,
        activeAdvancedAttemptId: access.advancedAssessmentsEnabled === true
          ? ownAttempts.find(a => a.level === "ADVANCED" && resumable(a))?.id ?? null : null,
        advancedAvailable: access.advancedAssessmentsEnabled === true &&
          banks.some(b => b.skillId === o.skillId && b.level === "ADVANCED"),
        basicPromptDismissed: !!o.basicPromptDismissedAt,
        advancedPromptDismissed: !!o.advancedPromptDismissedAt,
      };
    });
    const metrics = (await loadUserMetrics(db, [user.id])).get(user.id)!;
    res.json({
      ...publicPortfolio(user),
      offeredSkills,
      email: user.email,
      gender: user.gender,
      role: user.role,
      emailVerifiedAt: user.emailVerifiedAt,
      programId: user.program?.id ?? null,
      yearLevelId: user.yearLevelId,
      metrics,
      rating: metrics.averageRating,
      swapsCount: metrics.completedSwaps,
    });
  });
  router.put("/update", (req, res, next) => {
    if (typeof req.body?.avatarUrl === "string" && req.body.avatarUrl.trim()) return limitPhoto(req, res, next);
    next();
  }, async (req, res) => {
    onlyKeys(req.body, [
      "name",
      "bio",
      "gender",
      "avatarUrl",
      "programId",
      "yearLevelId",
    ]);
    const data: Record<string, string | null> = {};
    if (req.body.bio !== undefined)
      data.bio = text(req.body.bio, "Biography", 2000, true);
    if (req.body.gender !== undefined) {
      if (!["Male", "Female", "Prefer not to say"].includes(req.body.gender))
        throw new HttpError(422, "Unsupported gender value.");
      data.gender = req.body.gender;
    }
    if (req.body.avatarUrl !== undefined) {
      const avatar = text(req.body.avatarUrl, "Avatar", 500000, true);
      // Empty is an explicit initials choice. Linked Google photos use the verified Google flow.
      const encoded = /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(avatar)?.[1];
      if (avatar && !encoded) throw new HttpError(422, "Choose a valid JPG, PNG or WebP image.");
      data.avatarUrl = encoded ? await sanitizeProfilePhoto(Buffer.from(encoded, "base64")) : "";
    }
    if (
      req.body.programId !== undefined ||
      req.body.yearLevelId !== undefined
    ) {
      const programId = text(req.body.programId, "College program");
      const yearLevelId = text(req.body.yearLevelId, "Year level");
      await validateAcademicSelection(db, programId, yearLevelId);
      data.programId = programId;
      data.yearLevelId = yearLevelId;
    }
    await transaction(db, async tx => {
      const userId = actor(req);
      await lockLiveStudent(tx, userId);
      if (req.body.name !== undefined) {
        const current = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true } });
        if (current.name !== req.body.name) {
          const normalized = normalizePersonalName(req.body.name);
          if (!normalized) throw new HttpError(422, personalNameError);
          data.name = normalized;
        }
      }
      await tx.user.update({ where: { id: userId }, data });
    });
    res.json({ message: "Profile updated.", avatarUrl: data.avatarUrl });
  });
  router.post("/skills/onboarding", async (req, res) => {
    if (req.userRole !== "USER") throw new HttpError(403, "Skill setup is available to students.");
    onlyKeys(req.body, ["teach", "learn"]);
    const { teach, learn } = req.body;
    if (!Array.isArray(teach) || !Array.isArray(learn) || !teach.length || !learn.length ||
        teach.length + learn.length > presetSkills.length)
      throw new HttpError(422, "Choose at least one teaching skill and one learning skill.");
    const keys = [...teach, ...learn];
    if (new Set(keys).size !== keys.length || keys.some(key => !presetSkills.some(preset => preset.key === key)))
      throw new HttpError(422, "Choose different skills from the predefined catalog.");
    const userId = actor(req);
    await transaction(db, async tx => {
      await lockLiveStudent(tx, userId);
      for (const presetKey of [...keys].sort()) {
        const skill = await resolveStudentPreset(tx, { presetKey });
        const type = teach.includes(presetKey) ? "offer" : "want";
        await connectSkill(tx, userId, skill.id, type);
        if (type === "offer") await saveOffering(tx, userId, skill.id);
      }
    });
    res.status(201).json({ message: "Skills saved." });
  });
  for (const type of ["offer", "want"] as const) {
    router.post(`/skills/${type}`, async (req, res) => {
      const student = req.userRole !== "ADMIN";
      if (student && (req.body?.name !== undefined || req.body?.category !== undefined))
        throw new HttpError(422, "Choose a predefined skill using its preset key or canonical Skill ID. Free-text skill submission is disabled.");
      onlyKeys(req.body, student ? ["presetKey", "skillId"] : ["name", "category", "presetKey", "skillId"]);
      const result = await transaction(db, async (tx) => {
        await lockLiveStudent(tx, actor(req));
        const skill = student || req.body.skillId !== undefined
          ? await resolveStudentPreset(tx, req.body)
          : await resolveSkill(tx, req.body);
        await connectSkill(tx, actor(req), skill.id, type);
        if (type === "want") return { skill };
        const old = await tx.userOfferedSkill.findUnique({
          where: { userId_skillId: { userId: actor(req), skillId: skill.id } },
        });
        const offering = await saveOffering(tx, actor(req), skill.id);
        const basicAvailable = !!(await tx.assessmentBank.findFirst({
          where: {
            skillId: skill.id,
            level: "BASIC",
            versions: {
              some: {
                status: "PUBLISHED",
                validatedAt: { not: null },
                validatedById: { not: null },
              },
            },
          },
        }));
        return {
          skill,
          offering: {
            id: offering.id,
            tier: offering.tier,
            basicAvailable,
            basicPromptDismissed: !!offering.basicPromptDismissedAt,
          },
          created: !old,
        };
      });
      res.status(201).json({ message: "Skill saved.", ...result });
    });
  }
  router.patch("/skills/offer/:offeringId/prompts", async (req, res) => {
    onlyKeys(req.body, ["level"]);
    const level = req.body.level;
    if (level !== "BASIC" && level !== "ADVANCED")
      throw new HttpError(422, "Invalid assessment level.");
    const result = await db.userOfferedSkill.updateMany({
      where: {
        id: String(req.params.offeringId),
        userId: actor(req),
        isActive: true,
      },
      data:
        level === "BASIC"
          ? { basicPromptDismissedAt: new Date() }
          : { advancedPromptDismissedAt: new Date() },
    });
    if (result.count !== 1) throw new HttpError(404, "Offering not found.");
    res.json({ message: "Assessment reminder dismissed." });
  });
  router.delete("/skills/:type/:skillId", async (req, res) => {
    const type = String(req.params.type);
    const skillId = String(req.params.skillId);
    if (type !== "offer" && type !== "want")
      throw new HttpError(422, "Invalid skill relationship.");
    await transaction(db, async (tx) => {
      await lockLiveStudent(tx, actor(req));
      if (type === "offer")
        await tx.userOfferedSkill.updateMany({
          where: { userId: actor(req), skillId },
          data: { isActive: false },
        });
      await tx.user.update({
        where: { id: actor(req) },
        data: {
          [type === "offer" ? "offeredSkills" : "wantedSkills"]: {
            disconnect: { id: skillId },
          },
        },
      });
    });
    res.json({
      message: "Skill removed. Earned tiers and attempt history are retained.",
    });
  });
  return router;
}
