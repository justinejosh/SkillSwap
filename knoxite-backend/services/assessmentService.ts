import { AssessmentLevel, Prisma, PrismaClient } from "@prisma/client";
import { HttpError } from "../lib/http";
import { lockLiveStudent } from "./deletedAccounts";
import { lockOffering, transaction } from "../lib/transaction";
import {
  allowance,
  grade,
  promotedTier,
  RETAKE_POLICY,
  shuffled,
} from "./assessmentRules";
export interface AssessmentAccess { advancedAssessmentsEnabled?: boolean }
export const publishedReviewedVersion = {
  status: "PUBLISHED",
  validatedAt: { not: null },
  validatedById: { not: null },
} satisfies Prisma.AssessmentVersionWhereInput;
export const ADVANCED_RESTRICTION = "Advanced assessments are temporarily unavailable pending academic content review and authorization. Existing attempts and earned tiers are retained; original deadlines continue.";
const advancedAllowed = (access: AssessmentAccess) => access.advancedAssessmentsEnabled === true;
const attemptInclude = {
  offering: { include: { skill: true } },
  version: { include: { bank: true } },
  items: {
    orderBy: { position: "asc" },
    include: { item: { include: { options: true } } },
  },
} satisfies Prisma.AssessmentAttemptInclude;
type Attempt = Prisma.AssessmentAttemptGetPayload<{
  include: typeof attemptInclude;
}>;
function privateAttempt(a: Attempt, access: AssessmentAccess) {
  const assessmentRestricted = a.level === "ADVANCED" && !advancedAllowed(access) && a.status === "IN_PROGRESS";
  const expired = a.status === "IN_PROGRESS" && a.expiresAt <= new Date();
  const status = expired ? "EXPIRED" : a.status;
  return {
    assessmentRestricted,
    restrictionReason: assessmentRestricted ? ADVANCED_RESTRICTION : null,
    id: a.id,
    offeringId: a.offeringId,
    offeringActive: a.offering.isActive,
    skillName: a.offering.skill.name,
    level: a.level,
    attemptNumber: a.attemptNumber,
    assessmentVersion: a.version.version,
    learningOutcomes: assessmentRestricted ? "" : a.version.learningOutcomes,
    status,
    passingPercent: a.passingPercent,
    startedAt: a.startedAt,
    expiresAt: a.expiresAt,
    submittedAt: a.submittedAt,
    gradedAt: a.gradedAt,
    earnedPoints: a.earnedPoints,
    possiblePoints: a.possiblePoints,
    advancedPromptDismissed: !!a.offering.advancedPromptDismissedAt,
    score: a.possiblePoints ? (a.earnedPoints! / a.possiblePoints) * 100 : null,
    tier: a.offering.tier,
    questions:
      status === "IN_PROGRESS" && !assessmentRestricted
        ? a.items.map((q) => {
            const order = q.optionOrder as string[];
            return {
              id: q.id,
              kind: q.item.kind,
              prompt: q.item.prompt,
              points: q.item.points,
              options: order.map((id) => {
                const option = q.item.options.find((o) => o.id === id)!;
                return { id: option.id, text: option.text };
              }),
            };
          })
        : [],
  };
}
export async function assessmentAvailability(
  db: PrismaClient,
  offeringId: string,
  userId: string,
  access: AssessmentAccess = {},
) {
  const offering = await db.userOfferedSkill.findFirst({
    where: { id: offeringId, userId },
    include: { skill: true },
  });
  if (!offering) throw new HttpError(404, "Offering not found.");
  const history = await db.assessmentAttempt.findMany({
    where: { offeringId },
    orderBy: { startedAt: "desc" },
    include: {
      version: { select: { questionCount: true, durationMinutes: true, learningOutcomes: true } },
    },
  });
  const versions = await db.assessmentVersion.findMany({
    where: {
      bank: { skillId: offering.skillId },
      ...publishedReviewedVersion,
    },
    include: { bank: true },
  });
  const levels = (["BASIC", "ADVANCED"] as const).map((level) => {
    const attempts = history.filter((a) => a.level === level);
    const active = attempts.find(
      (a) => a.status === "IN_PROGRESS" && a.expiresAt > new Date(),
    );
    const version = versions.find((v) => v.bank.level === level);
    const earned =
      level === "BASIC"
        ? offering.tier !== "NOT_ASSESSED"
        : offering.tier === "VERIFIED";
    const prerequisite =
      level === "BASIC" ||
      history.some((a) => a.level === "BASIC" && a.status === "PASSED");
    const rule = allowance(attempts);
    const restricted = level === "ADVANCED" && !advancedAllowed(access);
    return {
      level,
      supported: !restricted && (!!version || !!active),
      eligible:
        !restricted && offering.isActive && !earned && prerequisite && (!!version || !!active) && rule.allowed,
      reason: earned
        ? "This tier has already been earned."
        : !offering.isActive
          ? "Restore this teaching skill before starting or resuming assessments."
          : restricted
            ? ADVANCED_RESTRICTION
          : !version && !active
            ? "Assessment is unavailable for this skill and level."
            : !prerequisite
              ? "Earn Amateur for this skill first."
            : rule.reason,
      restricted,
      activeAttemptId: active?.id ?? null,
      nextEligibleAt: rule.nextEligibleAt,
      attemptCount: attempts.length,
      passingPercent: active?.passingPercent ?? version?.passingPercent ?? null,
      durationMinutes: active?.version.durationMinutes ?? version?.durationMinutes ?? null,
      questionCount:
        active?.version.questionCount ?? version?.questionCount ?? null,
      learningOutcomes:
        restricted ? null : active?.version.learningOutcomes ?? version?.learningOutcomes ?? null,
    };
  });
  return {
    advancedAssessmentsEnabled: advancedAllowed(access),
    offeringId,
    isActive: offering.isActive,
    skillName: offering.skill.name,
    tier: offering.tier,
    levels,
    policy: RETAKE_POLICY,
    attempts: history.map((a) => ({
      id: a.id,
      level: a.level,
      attemptNumber: a.attemptNumber,
      status:
        a.status === "IN_PROGRESS" && a.expiresAt <= new Date()
          ? "EXPIRED"
          : a.status,
      earnedPoints: a.earnedPoints,
      possiblePoints: a.possiblePoints,
      startedAt: a.startedAt,
      gradedAt: a.gradedAt,
    })),
  };
}
export async function startAssessment(
  db: PrismaClient,
  offeringId: string,
  userId: string,
  level: AssessmentLevel,
  access: AssessmentAccess = {},
) {
  const id = await transaction(db, async (tx) => {
    await lockLiveStudent(tx, userId);
    await lockOffering(tx, offeringId);
    const offering = await tx.userOfferedSkill.findFirst({
      where: { id: offeringId, userId, isActive: true },
    });
    if (!offering) throw new HttpError(404, "Offering not found.");
    if (level === "ADVANCED" && !advancedAllowed(access)) throw new HttpError(409, ADVANCED_RESTRICTION);
    const history = await tx.assessmentAttempt.findMany({
      where: { offeringId, level },
      orderBy: { attemptNumber: "desc" },
    });
    const now = new Date();
    const active = history.find(
      (a) => a.status === "IN_PROGRESS" && a.expiresAt > now,
    );
    if (active) return active.id;
    if (
      (level === "BASIC" && offering.tier !== "NOT_ASSESSED") ||
      (level === "ADVANCED" && offering.tier === "VERIFIED")
    )
      throw new HttpError(409, "This assessment tier has already been earned.");
    if (
      level === "ADVANCED" &&
      (offering.tier === "NOT_ASSESSED" ||
        !(await tx.assessmentAttempt.count({
          where: { offeringId, level: "BASIC", status: "PASSED" },
        })))
    )
      throw new HttpError(
        403,
        "Earn Amateur for this skill before attempting Verified.",
      );
    const permitted = allowance(history, now);
    if (!permitted.allowed)
      throw new HttpError(429, permitted.reason, {
        nextEligibleAt: permitted.nextEligibleAt,
      });
    const version = await tx.assessmentVersion.findFirst({
      where: {
        bank: { skillId: offering.skillId, level },
        ...publishedReviewedVersion,
      },
      include: { items: { include: { options: true } } },
      orderBy: { version: "desc" },
    });
    if (!version)
      throw new HttpError(
        404,
        "Assessment is unavailable for this skill and level.",
      );
    if (version.items.length < version.questionCount)
      throw new HttpError(
        409,
        "Published question bank is incomplete. Contact an administrator.",
      );
    await tx.assessmentAttempt.updateMany({
      where: {
        offeringId,
        level,
        status: "IN_PROGRESS",
        expiresAt: { lte: now },
      },
      data: { status: "EXPIRED" },
    });
    const items = shuffled(version.items).slice(0, version.questionCount);
    const attempt = await tx.assessmentAttempt.create({
      data: {
        offeringId,
        level,
        versionId: version.id,
        attemptNumber: (history[0]?.attemptNumber ?? 0) + 1,
        passingPercent: version.passingPercent,
        policy: { ...RETAKE_POLICY },
        startedAt: now,
        expiresAt: new Date(now.getTime() + version.durationMinutes * 60000),
        items: {
          create: items.map((item, position) => ({
            itemId: item.id,
            position,
            optionOrder: shuffled(item.options.map((o) => o.id)),
          })),
        },
      },
    });
    return attempt.id;
  });
  return viewAssessment(db, id, userId, access);
}
export async function viewAssessment(
  db: PrismaClient,
  id: string,
  userId: string,
  access: AssessmentAccess = {},
) {
  const attempt = await db.assessmentAttempt.findFirst({
    where: { id, offering: { userId } },
    include: attemptInclude,
  });
  if (!attempt) throw new HttpError(404, "Attempt not found.");
  if (!(attempt.level === "ADVANCED" && !advancedAllowed(access)) && attempt.status === "IN_PROGRESS" && attempt.expiresAt <= new Date()) {
    await db.assessmentAttempt.updateMany({
      where: { id, status: "IN_PROGRESS", expiresAt: { lte: new Date() } },
      data: { status: "EXPIRED" },
    });
  }
  return privateAttempt(attempt, access);
}
export async function submitAssessment(
  db: PrismaClient,
  id: string,
  userId: string,
  answers: unknown,
  access: AssessmentAccess = {},
) {
  await transaction(db, async (tx) => {
    const owned = await tx.assessmentAttempt.findFirst({
      where: { id, offering: { userId } },
      select: { offeringId: true },
    });
    if (!owned) throw new HttpError(404, "Attempt not found.");
    await lockLiveStudent(tx, userId);
    await lockOffering(tx, owned.offeringId);
    const a = await tx.assessmentAttempt.findUniqueOrThrow({
      where: { id },
      include: attemptInclude,
    });
    if (a.status !== "IN_PROGRESS") return;
    if (a.level === "ADVANCED" && !advancedAllowed(access)) throw new HttpError(409, ADVANCED_RESTRICTION);
    if (a.expiresAt <= new Date()) {
      await tx.assessmentAttempt.update({
        where: { id },
        data: { status: "EXPIRED" },
      });
      return;
    }
    if (!a.offering.isActive)
      throw new HttpError(
        409,
        "Restore the offered skill before continuing this attempt.",
      );
    if (a.level === "ADVANCED" && a.offering.tier === "NOT_ASSESSED")
      throw new HttpError(403, "Amateur prerequisite is missing.");
    const result = grade(
      a.items.map((q) => ({
        id: q.id,
        points: q.item.points,
        options: q.item.options,
      })),
      answers,
      a.passingPercent,
    );
    for (const item of result.scored)
      await tx.assessmentAttemptItem.update({
        where: { id: item.id },
        data: {
          answerOptionId: item.answerOptionId,
          awardedPoints: item.awardedPoints,
        },
      });
    const now = new Date();
    await tx.assessmentAttempt.update({
      where: { id },
      data: {
        status: result.passed ? "PASSED" : "FAILED",
        submittedAt: now,
        gradedAt: now,
        earnedPoints: result.earnedPoints,
        possiblePoints: result.possiblePoints,
      },
    });
    const tier = promotedTier(a.offering.tier, a.level, result.passed);
    if (tier !== a.offering.tier)
      await tx.userOfferedSkill.update({
        where: { id: a.offeringId },
        data: { tier, tierAwardedAt: now, awardAttemptId: id },
      });
  });
  return viewAssessment(db, id, userId, access);
}
