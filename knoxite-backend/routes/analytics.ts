import { isDeletedAccountEmail } from "../services/deletedAccounts";
import { overviewReviewWhere } from "../services/reviewReporting";
import express from "express";
import { PrismaClient } from "@prisma/client";
import { actor, requireAdmin } from "../middleware/authMiddleware";
import { aggregateMetrics, loadUserMetrics } from "../services/userMetrics";
import { existingPresetSkill, presetSkills } from "../services/skillCatalog";
import { HttpError } from "../lib/http";
import { ONGOING_EXCHANGE_STATUS } from "../services/ongoingExchanges";
export function analyticsRouter(db: PrismaClient) {
  const router = express.Router();
  router.get("/me", async (req, res) => {
    const id = actor(req);
    const metrics = (await loadUserMetrics(db, [id])).get(id)!;
    const [skills, exchanges] = await Promise.all([
      db.userOfferedSkill.findMany({
        where: { userId: id, isActive: true },
        select: {
          tier: true,
          tierAwardedAt: true,
          skill: { select: { id: true, name: true } },
        },
      }),
      db.swap.findMany({
        where: { OR: [{ requesterId: id }, { receiverId: id }] },
        select: {
          id: true,
          status: true,
          sessions: true,
          requesterSessions: true,
          receiverSessions: true,
          requesterId: true,
          createdAt: true,
          completedAt: true,
          integrityVerified: true,
        },
      }),
    ]);
    res.json({ metrics, skills, exchanges });
  });
  router.get("/", requireAdmin, async (_req, res) => {
    const [users, swaps, skills, totalReviews] = await Promise.all([
      db.user.findMany({
        where: { role: "USER" },
        select: { id: true, createdAt: true, email: true },
      }),
      db.swap.findMany({
        select: {
          status: true,
          requesterId: true,
          receiverId: true,
          sessions: true,
          requesterSessions: true,
          receiverSessions: true,
          reviews: { select: { reviewerId: true, revieweeId: true, rating: true, isValidated: true } },
          integrityVerified: true,
          completedAt: true,
          cancelledAt: true,
          cancellation: { select: { requesterEligible: true, receiverEligible: true } },
          requesterApprovedAt: true,
          receiverApprovedAt: true,
        },
      }),
      db.skill.findMany({
        select: {
          id: true,
          name: true,
          category: true,
          _count: {
            select: {
              wantedBy: true,
              offeringLinks: { where: { isActive: true } },
            },
          },
        },
      }),
      db.review.count({
        where: overviewReviewWhere,
      }),
    ]);
    const metrics = [
      ...(
        await loadUserMetrics(
          db,
          users.map((u) => u.id),
        )
      ).values(),
    ];
    const completedSwaps =
      metrics.reduce((n, m) => n + m.validatedCompletedSwaps, 0) / 2;
    const eligibleConcludedSwaps =
      metrics.reduce((n, m) => n + m.eligibleConcludedSwaps, 0) / 2;
    const legacyConcludedSwaps =
      metrics.reduce((n, m) => n + m.legacyConcludedSwaps, 0) / 2;
    const completionRate =
      legacyConcludedSwaps || !eligibleConcludedSwaps
        ? null
        : (completedSwaps / eligibleConcludedSwaps) * 100;
    const now = new Date();
    const reportingMonths = Array.from({ length: 6 }, (_, i) => {
      const start = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + i, 1),
      );
      const end = new Date(
        Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1),
      );
      let concluded = 0, completed = 0, excluded = 0, recordedCompleted = 0, recordedCancelled = 0;
      for (const s of swaps) {
        const date =
          s.status === "COMPLETED"
            ? s.completedAt
            : s.status === "CANCELLED"
              ? s.cancelledAt
              : null;
        if (!date || date < start || date >= end) continue;
        if (s.status === "COMPLETED") recordedCompleted++;
        if (s.status === "CANCELLED") recordedCancelled++;
        const participants = [...aggregateMetrics([s.requesterId, s.receiverId], [s]).values()];
        const units = participants.reduce((sum, m) => sum + m.eligibleConcludedSwaps, 0) / 2;
        concluded += units;
        completed += s.status === "COMPLETED" ? units : 0;
        excluded += 1 - units;
      }
      const period = start.toISOString().slice(0, 7);
      return {
        period,
        rate: concluded ? (completed / concluded) * 100 : null,
        completed,
        eligibleConcluded: concluded,
        eligibleCancelled: concluded - completed,
        excludedConcluded: excluded,
        recordedCompleted,
        recordedCancelled,
        registeredStudents: users.filter(user => !isDeletedAccountEmail(user.email) && user.createdAt >= start && user.createdAt < end).length,
      };
    });
    res.json({
      systemHealth: {
        totalUsers: users.filter(user => !isDeletedAccountEmail(user.email)).length,
        totalSwaps: swaps.length,
        totalReviews,
      },
      swapMetrics: {
        completedSwaps,
        activeSwaps: swaps.filter((s) => s.status === ONGOING_EXCHANGE_STATUS).length,
        pendingSwaps: swaps.filter((s) => s.status === "PENDING_AGREEMENT")
          .length,
        completionRate,
        eligibleConcludedSwaps,
        legacyConcludedSwaps,
      },
      skillTrends: {
        catalog: presetSkills.map(p => {
          try {
            const canonical = existingPresetSkill(skills, p);
            const skill = canonical ? skills.find(s => s.id === canonical.id) : undefined;
            return { key: p.key, name: p.name, category: p.category, skillId: skill?.id ?? null,
              supply: skill ? skill._count.offeringLinks : null, demand: skill ? skill._count.wantedBy : null,
              availability: skill ? "AVAILABLE" : "NOT_INITIALIZED" };
          } catch (error) {
            if (!(error instanceof HttpError)) throw error;
            return { key: p.key, name: p.name, category: p.category, skillId: null, supply: null, demand: null, availability: "IDENTITY_REVIEW_REQUIRED" };
          }
        }),
        topWanted: [...skills]
          .sort((a, b) => b._count.wantedBy - a._count.wantedBy)
          .slice(0, 5)
          .map((s) => ({ name: s.name, count: s._count.wantedBy })),
        topOffered: [...skills]
          .sort((a, b) => b._count.offeringLinks - a._count.offeringLinks)
          .slice(0, 5)
          .map((s) => ({ name: s.name, count: s._count.offeringLinks })),
      },
      monthlyCompletion: reportingMonths.map(({ recordedCompleted, recordedCancelled, registeredStudents, ...completion }) => completion),
      trends: {
        months: reportingMonths.map(({ period, recordedCompleted, recordedCancelled, registeredStudents }) =>
          ({ period, completed: recordedCompleted, cancelled: recordedCancelled, registeredStudents })),
        outcomes: [
          { outcome: "Completed", count: swaps.filter(s => s.status === "COMPLETED").length },
          { outcome: "Cancelled", count: swaps.filter(s => s.status === "CANCELLED").length },
        ],
      },
      reporting: {
        timezone: "UTC", months: 6,
        supplyDemandUnit: "Account-skill associations: active teaching links and wanted links; each account can have one link per skill in each direction. Includes all account roles, matching the existing aggregation.",
        undatedConcluded: swaps.filter(s => (s.status === "COMPLETED" && !s.completedAt) || (s.status === "CANCELLED" && !s.cancelledAt)).length,
      },
    });
  });
  return router;
}
