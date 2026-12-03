import {
  academicInfo,
  academicSelect,
  eligibleStudentWhere,
} from "../services/academics";
import express from "express";
import { PrismaClient } from "@prisma/client";
import { actor, requireStudent } from "../middleware/authMiddleware";
import { HttpError } from "../lib/http";
import { portfolioSelect, publicPortfolio } from "../services/portfolios";
import { loadUserMetrics } from "../services/userMetrics";
import { academicProximity } from "../services/academicProximity";
import { compareMatches, wrmr } from "../services/wrmr";
import { AppConfig, studentEmailAllowed } from "../lib/config";

export function matchesRouter(db: PrismaClient, config: AppConfig) {
  const router = express.Router();
  router.use(requireStudent);

  router.get("/", async (req, res) => {
    const userId = actor(req);
    const me = await db.user.findUnique({
      where: { id: userId },
      select: {
        ...academicSelect,
        offeringLinks: { where: { isActive: true }, select: { skillId: true } },
        wantedSkills: { select: { id: true } },
      },
    });
    if (!me) throw new HttpError(404, "User not found.");

    const offered = me.offeringLinks.map((o) => o.skillId);
    const wanted = me.wantedSkills.map((s) => s.id);
    if (!offered.length || !wanted.length) {
      res.json([]);
      return;
    }

    const [swaps, requests] = await Promise.all([
      db.swap.findMany({
        where: {
          OR: [{ requesterId: userId }, { receiverId: userId }],
          status: { in: ["PENDING_AGREEMENT", "CONFIRMED"] },
        },
        select: { requesterId: true, receiverId: true },
      }),
      db.swapRequest.findMany({
        where: {
          OR: [{ requesterId: userId }, { receiverId: userId }],
          status: "PENDING",
        },
        select: { requesterId: true, receiverId: true },
      }),
    ]);

    const excluded = [
      userId,
      ...[...swaps, ...requests].map((s) =>
        s.requesterId === userId ? s.receiverId : s.requesterId,
      ),
    ];


    const candidates = await db.user.findMany({
      where: {
        id: { notIn: excluded },
        isSuspended: false,
        role: "USER",
        offeringLinks: { some: { isActive: true, skillId: { in: wanted } } },
        wantedSkills: { some: { id: { in: offered } } },
      },
      select: { ...portfolioSelect, email: true, emailVerifiedAt: true },
    });

    const eligible = candidates.filter(
      (c) =>
        studentEmailAllowed(c.email, config) &&
        (!config.verificationRequired || c.emailVerifiedAt),
    );

    const metrics = await loadUserMetrics(
      db,
      eligible.map((c) => c.id),
    );

    const matches = eligible
      .map((c) => {
        const publicUser = publicPortfolio(c);

        const matchingOfferedSkills = publicUser.offeredSkills.filter(
          (s) => wanted.includes(s.id),
        );
        const matchingWantedSkills = publicUser.wantedSkills.filter(
          (s) => offered.includes(s.id),
        );

        const m = metrics.get(c.id)!;
        const proximity = academicProximity(academicInfo(me), academicInfo(c));
        const calculated = wrmr(
          m.averageRating,
          m.completionRate,
          proximity.value,
        );

        return {
          ...publicUser,
          metrics: m,
          rating: m.averageRating,
          matchScore: calculated.score,
          matchDetails: {
            ...calculated,
            metricPolicy: m.metricPolicy,
            uniqueRatingPartners: m.uniqueRatingPartners,
            uniqueCompletedPartners: m.uniqueCompletedPartners,
            proximity,
            averageRating: m.averageRating,
            ratingCount: m.ratingCount,
            completionRate: m.completionRate,
            eligibleConcludedSwaps: m.eligibleConcludedSwaps,
          },
          matchingOfferedSkills,
          matchingWantedSkills,
        };
      })
      .filter(
        (m) =>
          m.matchingOfferedSkills.length > 0 &&
          m.matchingWantedSkills.length > 0,
      )
      .sort(compareMatches);

    // Keep unranked reciprocal candidates visible; never truncate the pool before scoring.
    res.json(matches);
  });

  // Marketplace endpoint: returns all active eligible students with skills on their profile
  router.get("/hub", async (req, res) => {
    const userId = actor(req);
    const me = await db.user.findUnique({
      where: { id: userId },
      select: {
        ...academicSelect,
        isSuspended: true,
        role: true,
        email: true,
        emailVerifiedAt: true,
        offeringLinks: {
          where: { isActive: true },
          select: {
            skillId: true,
            skill: { select: { id: true, name: true, category: true } },
          },
        },
        wantedSkills: {
          select: { id: true, name: true, category: true },
        },
      },
    });
    if (!me) throw new HttpError(404, "User not found.");

    const offered = me.offeringLinks.map((o) => o.skillId);
    const wanted = me.wantedSkills.map((s) => s.id);

    const [swaps, requests, candidates] = await Promise.all([
      db.swap.findMany({
        where: {
          OR: [{ requesterId: userId }, { receiverId: userId }],
          status: { in: ["PENDING_AGREEMENT", "CONFIRMED"] },
        },
        select: { requesterId: true, receiverId: true },
      }),
      db.swapRequest.findMany({
        where: {
          OR: [{ requesterId: userId }, { receiverId: userId }],
          status: "PENDING",
        },
        select: { requesterId: true, receiverId: true },
      }),
      db.user.findMany({
        where: {
          id: { not: userId },
          ...eligibleStudentWhere(config),
          OR: [
            { offeringLinks: { some: { isActive: true } } },
            { wantedSkills: { some: {} } },
          ],
        },
        select: { ...portfolioSelect, email: true, emailVerifiedAt: true },
      }),
    ]);

    const busyPeerIds = new Set(
      [...swaps, ...requests].map((s) =>
        s.requesterId === userId ? s.receiverId : s.requesterId,
      ),
    );


    const eligible = candidates.filter(
      (c) =>
        studentEmailAllowed(c.email, config) &&
        (!config.verificationRequired || c.emailVerifiedAt),
    );

    // Aggregate campus-wide supply & demand across ALL eligible active students (including current user)
    const trendMap = new Map<
      string,
      {
        key: string;
        name: string;
        category: string;
        offered: number;
        wanted: number;
        total: number;
      }
    >();

    const recordSkill = (
      skill: { id?: string; name: string; category?: string | null },
      direction: "offered" | "wanted",
    ) => {
      const name = skill.name.trim();
      const key = skill.id || name.toLowerCase();
      const category = (skill.category || "other").toLowerCase();
      const existing = trendMap.get(key) ?? {
        key,
        name,
        category,
        offered: 0,
        wanted: 0,
        total: 0,
      };
      existing[direction] += 1;
      existing.total += 1;
      trendMap.set(key, existing);
    };

    const meEligible =
      !me.isSuspended &&
      me.role === "USER" &&
      studentEmailAllowed(me.email, config) &&
      (!config.verificationRequired || Boolean(me.emailVerifiedAt));

    if (meEligible) {
      me.offeringLinks.forEach((link) => recordSkill(link.skill, "offered"));
      me.wantedSkills.forEach((skill) => recordSkill(skill, "wanted"));
    }

    const metrics = await loadUserMetrics(
      db,
      eligible.map((c) => c.id),
    );

    const hubListings = eligible
      .map((c) => {
        const publicUser = publicPortfolio(c);
        publicUser.offeredSkills.forEach((s) => recordSkill(s, "offered"));
        publicUser.wantedSkills.forEach((s) => recordSkill(s, "wanted"));


        const m = metrics.get(c.id)!;
        const proximity = academicProximity(academicInfo(me), academicInfo(c));
        const matchingOfferedSkills = publicUser.offeredSkills.filter(
          (s) => wanted.includes(s.id),
        );
        const matchingWantedSkills = publicUser.wantedSkills.filter(
          (s) => offered.includes(s.id),
        );
        const isReciprocal =
          matchingOfferedSkills.length > 0 && matchingWantedSkills.length > 0;
        const calculated = isReciprocal
          ? wrmr(m.averageRating, m.completionRate, proximity.value)
          : null;

        return {
          ...publicUser,
          metrics: m,
          rating: m.averageRating,
          isReciprocal,
          hasActiveSwap: busyPeerIds.has(c.id),
          matchScore: calculated?.score ?? null,
          matchDetails: calculated ? {
            ...calculated,
            metricPolicy: m.metricPolicy,
            uniqueRatingPartners: m.uniqueRatingPartners,
            uniqueCompletedPartners: m.uniqueCompletedPartners,
            proximity,
            averageRating: m.averageRating,
            ratingCount: m.ratingCount,
            completionRate: m.completionRate,
            eligibleConcludedSwaps: m.eligibleConcludedSwaps,
          } : null,
          matchingOfferedSkills,
          matchingWantedSkills,
        };
      })
      .sort((a, b) => {
        if (a.isReciprocal !== b.isReciprocal) return a.isReciprocal ? -1 : 1;
        return compareMatches(a, b);
      });

    // Legacy consumers retain an array. New discovery clients explicitly opt in.
    if (req.query.format === undefined) {
      res.json(hubListings.map(listing => listing.isReciprocal ? listing : {
        ...listing,
        // The deployed array client dereferences this descriptive DTO even
        // for marketplace profiles. Preserve its shape without a WRMR score.
        matchDetails: {
          averageRating: listing.metrics.averageRating,
          ratingCount: listing.metrics.ratingCount,
          uniqueRatingPartners: listing.metrics.uniqueRatingPartners,
          completionRate: listing.metrics.completionRate,
          proximity: { value: null, reason: "Not a reciprocal skill match." },
          missing: ["Not a reciprocal skill match."],
        },
      }));
    } else if (req.query.format === "discovery-v1") {
      res.json({ listings: hubListings, skillTrends: Array.from(trendMap.values()) });
    } else {
      throw new HttpError(422, "Unsupported hub response format.");
    }
  });

  return router;
}