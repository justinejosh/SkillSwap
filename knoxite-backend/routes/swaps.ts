import { lockLiveStudent } from "../services/deletedAccounts";
import { cancelExchangeForSafety } from "../services/safetyCancellation";
import express from "express";
import {
  actualCompletionTime,
  confirmationEligibility,
} from "../services/sessionConfirmationEligibility";
import { Prisma, PrismaClient } from "@prisma/client";
import { actor, requireStudent } from "../middleware/authMiddleware";
import { HttpError, integer, onlyKeys, text } from "../lib/http";
import { lockSwap, transaction } from "../lib/transaction";
import { AppConfig, studentEmailAllowed } from "../lib/config";

const peerSelect = {
  id: true,
  name: true,
  avatarUrl: true,
  bio: true,
} as const;

const swapInclude = {
  requester: { select: peerSelect },
  receiver: { select: peerSelect },
  offeredSkill: true,
  wantedSkill: true,
} as const;

export function assertParticipant(
  swap: { requesterId: string; receiverId: string },
  id: string,
) {
  if (swap.requesterId !== id && swap.receiverId !== id)
    throw new HttpError(403, "You are not a participant in this exchange.");
}

export function swapRouters(db: PrismaClient, config: AppConfig) {
  const swaps = express.Router();
  const requests = express.Router();
  const reputation = express.Router();

  for (const router of [swaps, requests, reputation])
    router.use(requireStudent);

  swaps.post("/request", async (req, res) => {
    onlyKeys(req.body, [
      "receiverId",
      "offeredSkillId",
      "wantedSkillId",
      "message",
    ]);
    const requesterId = actor(req);
    const receiverId = text(req.body.receiverId, "Receiver");
    const offeredSkillId = text(req.body.offeredSkillId, "Offered skill");
    const wantedSkillId = text(req.body.wantedSkillId, "Wanted skill");
    const message = text(req.body.message ?? "", "Message", 1000, true);

    if (requesterId === receiverId)
      throw new HttpError(422, "You cannot swap with yourself.");

    const result = await transaction(db, async (tx) => {
      for (const id of [requesterId, receiverId].sort()) await lockLiveStudent(tx, id);

      const receiver = await tx.user.findFirst({
        where: { id: receiverId, role: "USER", isSuspended: false },
        select: { id: true, email: true, emailVerifiedAt: true },
      });
      if (
        !receiver ||
        !studentEmailAllowed(receiver.email, config) ||
        (config.verificationRequired && !receiver.emailVerifiedAt)
      )
        throw new HttpError(404, "Eligible student not found.");

      const offerings = await tx.userOfferedSkill.count({
        where: {
          isActive: true,
          OR: [
            { userId: requesterId, skillId: offeredSkillId },
            { userId: receiverId, skillId: wantedSkillId },
          ],
        },
      });
      const wants = await tx.user.count({
        where: {
          OR: [
            { id: requesterId, wantedSkills: { some: { id: wantedSkillId } } },
            { id: receiverId, wantedSkills: { some: { id: offeredSkillId } } },
          ],
        },
      });
      if (offerings !== 2 || wants !== 2)
        throw new HttpError(
          422,
          "Both selected skills must form an active reciprocal match.",
        );

      const pair = [
        { requesterId, receiverId },
        { requesterId: receiverId, receiverId: requesterId },
      ];
      const pending = await tx.swapRequest.findFirst({
        where: { OR: pair, status: "PENDING" },
      });
      const active = await tx.swap.findFirst({
        where: { OR: pair, status: { in: ["PENDING_AGREEMENT", "CONFIRMED"] } },
      });
      if (pending || active)
        throw new HttpError(
          409,
          "An exchange with this student is already pending or active.",
        );

      return tx.swapRequest.create({
        data: {
          requesterId,
          receiverId,
          offeredSkillId,
          wantedSkillId,
          message,
          status: "PENDING",
        },
      });
    });
    res.status(201).json(result);
  });

  requests.get("/", async (req, res) => {
    res.json(
      await db.swapRequest.findMany({
        where: {
          OR: [{ requesterId: actor(req) }, { receiverId: actor(req) }],
        },
        include: {
          ...swapInclude,
          requester: { select: { ...peerSelect, accountDeletion: { select: { userId: true } } } },
          receiver: { select: { ...peerSelect, accountDeletion: { select: { userId: true } } } },
          linkedSwap: { select: { id: true, status: true } },
        },
        orderBy: { createdAt: "desc" },
      }).then(rows => rows.map(row => {
        const { accountDeletion: requesterDeleted, ...requester } = row.requester;
        const { accountDeletion: receiverDeleted, ...receiver } = row.receiver;
        return { ...row, requester, receiver, message: requesterDeleted || receiverDeleted ? null : row.message };
      })),
    );
  });

  requests.patch("/:id/status", async (req, res) => {
    onlyKeys(req.body, ["newStatus"]);
    const status = req.body.newStatus;
    if (status !== "ACCEPTED" && status !== "REJECTED")
      throw new HttpError(422, "Only accept or reject is allowed here.");

    const id = String(req.params.id);
    const participants = await db.swapRequest.findUnique({ where: { id }, select: { requesterId: true, receiverId: true } });
    if (!participants) throw new HttpError(404, "Request not found.");
    if (participants.receiverId !== actor(req)) throw new HttpError(403, "Only the receiving student can accept or reject.");
    const result = await transaction(db, async (tx) => {
      for (const student of [participants.requesterId, participants.receiverId].sort()) await lockLiveStudent(tx, student);
      await tx.$queryRaw`SELECT id FROM SwapRequest WHERE id = ${id} FOR UPDATE`;
      const request = await tx.swapRequest.findUnique({
        where: { id },
        include: { linkedSwap: true },
      });
      if (!request) throw new HttpError(404, "Request not found.");
      if (request.receiverId !== actor(req))
        throw new HttpError(
          403,
          "Only the receiving student can accept or reject.",
        );
      if (
        request.status === status &&
        (status === "REJECTED" || request.linkedSwap)
      )
        return { ...request, redirectId: request.linkedSwap?.id };
      if (request.status !== "PENDING")
        throw new HttpError(409, "This request is no longer pending.");

      if (status === "ACCEPTED") {
        const requester = await tx.user.findFirst({
          where: { id: request.requesterId, isSuspended: false, role: "USER" },
          select: { email: true, emailVerifiedAt: true },
        });
        if (
          !requester ||
          !studentEmailAllowed(requester.email, config) ||
          (config.verificationRequired && !requester.emailVerifiedAt)
        )
          throw new HttpError(
            409,
            "The requester is no longer eligible for a new exchange.",
          );

        const offerings = await tx.userOfferedSkill.count({
          where: {
            isActive: true,
            OR: [
              { userId: request.requesterId, skillId: request.offeredSkillId },
              { userId: request.receiverId, skillId: request.wantedSkillId },
            ],
          },
        });
        const wants = await tx.user.count({
          where: {
            OR: [
              {
                id: request.requesterId,
                wantedSkills: { some: { id: request.wantedSkillId } },
              },
              {
                id: request.receiverId,
                wantedSkills: { some: { id: request.offeredSkillId } },
              },
            ],
          },
        });
        if (offerings !== 2 || wants !== 2)
          throw new HttpError(
            409,
            "The reciprocal skill selections changed. Review the profiles before sending another request.",
          );
      }

      const unlinked = await tx.swap.count({
        where: {
          requesterId: request.requesterId,
          receiverId: request.receiverId,
          offeredSkillId: request.offeredSkillId,
          wantedSkillId: request.wantedSkillId,
          requestId: null,
          status: { in: ["PENDING_AGREEMENT", "CONFIRMED"] },
        },
      });
      if (unlinked)
        throw new HttpError(
          409,
          "This legacy exchange needs administrator reconciliation before proceeding.",
        );

      const updated = await tx.swapRequest.update({
        where: { id },
        data: { status },
      });
      if (status === "REJECTED") return updated;

      const swap = await tx.swap.create({
        data: {
          requestId: request.id,
          requesterId: request.requesterId,
          receiverId: request.receiverId,
          offeredSkillId: request.offeredSkillId,
          wantedSkillId: request.wantedSkillId,
          status: "PENDING_AGREEMENT",
          integrityVerified: true,
        },
      });
      return { ...updated, redirectId: swap.id };
    });
    res.json(result);
  });

  swaps.get("/", async (req, res) => {
    const userId = actor(req);
    const rows = await db.swap.findMany({
      where: { OR: [{ requesterId: userId }, { receiverId: userId }] },
      include: {
        ...swapInclude,
        reviews: { where: { isValidated: true }, select: { reviewerId: true, revieweeId: true } },
      },
      orderBy: { updatedAt: "desc" },
    });
    res.json(rows.map(({ reviews, ...swap }) => {
      const partnerId = swap.requesterId === userId ? swap.receiverId : swap.requesterId;
      return { ...swap, reviewSummary: {
        youSubmitted: reviews.some(r => r.reviewerId === userId && r.revieweeId === partnerId),
        partnerSubmitted: reviews.some(r => r.reviewerId === partnerId && r.revieweeId === userId),
      } };
    }));
  });

  swaps.post("/:id/safety-cancellation", async (req, res) => {
    onlyKeys(req.body, ["description"]);
    const details = text(req.body.description ?? "", "Details", 4000, true);
    const result = await cancelExchangeForSafety(db, String(req.params.id), actor(req), details);
    res.json(result);
  });

  swaps.delete("/cancel/:type/:id", async (req, res) => {
    await transaction(db, async (tx) => {
      const id = String(req.params.id);
      if (req.params.type === "request") {
        await tx.$queryRaw`SELECT id FROM SwapRequest WHERE id = ${id} FOR UPDATE`;
        const r = await tx.swapRequest.findUnique({ where: { id } });
        if (!r) throw new HttpError(404, "Request not found.");
        if (r.requesterId !== actor(req))
          throw new HttpError(
            403,
            "Only the sender can withdraw this request.",
          );
        if (r.status === "WITHDRAWN") return;
        if (r.status !== "PENDING")
          throw new HttpError(
            409,
            "History cannot be deleted. Cancel an active swap from its details.",
          );
        const stranded = await tx.swap.count({
          where: {
            requestId: null,
            requesterId: r.requesterId,
            receiverId: r.receiverId,
            offeredSkillId: r.offeredSkillId,
            wantedSkillId: r.wantedSkillId,
            status: { in: ["PENDING_AGREEMENT", "CONFIRMED"] },
          },
        });
        if (stranded)
          throw new HttpError(
            409,
            "Legacy request requires reconciliation before withdrawal.",
          );
        await tx.swapRequest.update({
          where: { id },
          data: { status: "WITHDRAWN" },
        });
      } else if (req.params.type === "swap") {
        await lockSwap(tx, id);
        const s = await tx.swap.findUnique({ where: { id } });
        if (!s) throw new HttpError(404, "Swap not found.");
        assertParticipant(s, actor(req));
        if (s.status === "CANCELLED") return;
        if (!["PENDING_AGREEMENT", "CONFIRMED"].includes(s.status))
          throw new HttpError(409, "This exchange cannot be cancelled.");
        // Session confirmations use the same swap row lock.
        if (s.status === "CONFIRMED" && s.sessions > 0 &&
            s.requesterSessions >= s.sessions && s.receiverSessions >= s.sessions)
          throw new HttpError(409, "All sessions are confirmed. Submit your review or report a safety concern.");
        await tx.swap.update({
          where: { id },
          data: { status: "CANCELLED", cancelledAt: new Date(), cancelledById: actor(req) },
        });
      } else throw new HttpError(422, "Invalid cancellation type.");
    });
    res.json({ message: "Cancelled. Exchange history has been retained." });
  });

  swaps.get("/:id", async (req, res) => {
    const swap = await db.swap.findUnique({
      where: { id: String(req.params.id) },
      include: swapInclude,
    });
    if (!swap) throw new HttpError(404, "Swap not found.");
    assertParticipant(swap, actor(req));

    const requester = swap.requesterId === actor(req);
    const partnerId = requester ? swap.receiverId : swap.requesterId;
    const reviews = await db.review.findMany({
      where: { swapId: swap.id },
      select: {
        id: true,
        reviewerId: true,
        revieweeId: true,
        rating: true,
        comment: true,
        isValidated: true,
        createdAt: true,
      },
    });
    const own = reviews.find((r) => r.reviewerId === actor(req));
    const nextNumber =
      (requester ? swap.requesterSessions : swap.receiverSessions) + 1;
    const schedule = await db.swapSession.findUnique({
      where: { swapId_sessionNumber: { swapId: swap.id, sessionNumber: nextNumber } },
    });

    res.json({
      ...swap,
      confirmationEligibility: confirmationEligibility(
        swap,
        actor(req),
        nextNumber,
        schedule,
      ),
      sessionConfirmations: await db.sessionConfirmation.findMany({
        where: { swapId: swap.id },
        select: {
          participantId: true,
          sessionNumber: true,
          confirmedAt: true,
          actualCompletedAt: true,
        },
        orderBy: [{ sessionNumber: "asc" }, { confirmedAt: "asc" }],
      }),
      me: requester ? swap.requester : swap.receiver,
      partner: requester ? swap.receiver : swap.requester,
      canReview:
        partnerId !== actor(req) &&
        swap.status === "CONFIRMED" &&
        swap.integrityVerified &&
        swap.requesterSessions >= swap.sessions &&
        swap.receiverSessions >= swap.sessions &&
        !own,
      reviewSummary: {
        myReview: own
          ? {
              id: own.id,
              rating: own.rating,
              comment: own.comment,
              isValidated: own.isValidated,
              createdAt: own.createdAt,
            }
          : null,
        partnerSubmitted: reviews.some(
          (r) =>
            r.reviewerId === partnerId &&
            r.revieweeId === actor(req) &&
            r.isValidated,
        ),
      },
    });
  });

  swaps.post("/:id/session-proposal", async (req, res) => {
    onlyKeys(req.body, ["sessions", "agreementVersion"]);
    const id = String(req.params.id);
    const sessions = integer(req.body.sessions, "Sessions", 1, 30);
    const version = integer(req.body.agreementVersion, "Agreement version", 1, 1000000);
    const userId = actor(req);
    const swap = await transaction(db, async tx => {
      await lockSwap(tx, id);
      const current = await tx.swap.findUnique({ where: { id } });
      if (!current) throw new HttpError(404, "Swap not found.");
      assertParticipant(current, userId);
      if (current.status !== "PENDING_AGREEMENT" || !current.integrityVerified)
        throw new HttpError(409, "Session proposals are available for an eligible pending agreement.");
      if (current.agreementVersion !== version)
        throw new HttpError(409, "Agreement terms changed. Review the latest proposal before trying again.");
      if (current.sessions === sessions && current.duration === null) return current;
      return tx.swap.update({ where: { id }, data: {
        sessions, duration: null, agreementVersion: version + 1,
        requesterApprovedAt: null, receiverApprovedAt: null,
        sessionProposedById: userId, sessionProposedAt: new Date(),
      } });
    });
    res.json({ swap });
  });
  swaps.post("/:id/agreement", async (req, res) => {
    onlyKeys(req.body, [
      "sessions",
      "duration",
      "agreedToTerms",
      "agreementVersion",
    ]);
    const sessions = integer(req.body.sessions, "Sessions", 1, 30);
    // Preserve the old API for legacy clients; new agreements omit fixed hours.
    const suppliedDuration =
      req.body.duration === undefined
        ? undefined
        : req.body.duration === null
          ? null
          : integer(req.body.duration, "Duration", 1, 8);
    const version = integer(
      req.body.agreementVersion,
      "Agreement version",
      1,
      1000000,
    );
    if (req.body.agreedToTerms !== true)
      throw new HttpError(422, "Explicit agreement to the terms is required.");

    const swap = await transaction(db, async (tx) => {
      const id = String(req.params.id);
      await lockSwap(tx, id);
      const s = await tx.swap.findUnique({ where: { id } });
      if (!s) throw new HttpError(404, "Swap not found.");
      assertParticipant(s, actor(req));
      if (!s.integrityVerified)
        throw new HttpError(
          409,
          "Legacy agreement needs administrator reconciliation.",
        );
      if (!["PENDING_AGREEMENT", "CONFIRMED"].includes(s.status))
        throw new HttpError(409, "Agreement is closed.");
      if (s.agreementVersion !== version)
        throw new HttpError(
          409,
          "Agreement terms changed. Reload and review before signing.",
        );

      const duration =
        suppliedDuration === undefined
          ? s.status === "CONFIRMED"
            ? s.duration
            : null
          : suppliedDuration;
      const changed = sessions !== s.sessions || duration !== s.duration;
      if (changed && s.sessionProposedAt)
        throw new HttpError(409, "Approve the current session proposal or save revised terms before approving.");
      if (s.status === "CONFIRMED") {
        if (changed)
          throw new HttpError(409, "A confirmed agreement cannot be edited.");
        return s;
      }

      let requesterApprovedAt = changed ? null : s.requesterApprovedAt;
      let receiverApprovedAt = changed ? null : s.receiverApprovedAt;
      if (s.requesterId === actor(req)) requesterApprovedAt = new Date();
      else receiverApprovedAt = new Date();

      return tx.swap.update({
        where: { id },
        data: {
          sessions,
          duration,
          agreementVersion: changed ? version + 1 : version,
          requesterApprovedAt,
          receiverApprovedAt,
          status:
            requesterApprovedAt && receiverApprovedAt
              ? "CONFIRMED"
              : "PENDING_AGREEMENT",
        },
      });
    });

    res.json({
      message:
        swap.status === "CONFIRMED"
          ? "Both students approved. Exchange confirmed."
          : "Your approval is saved. Waiting for your partner to review these terms.",
      swap,
    });
  });

  swaps.post("/:id/log-session", async (req, res) => {
    onlyKeys(req.body, ["sessionNumber", "completedAt", "completedNow"]);
    const number = integer(req.body.sessionNumber, "Session number", 1, 30);
    const completedNow = req.body.completedNow === true;
    if ((Object.hasOwn(req.body, "completedNow") && !completedNow) ||
        (completedNow && Object.hasOwn(req.body, "completedAt")))
      throw new HttpError(422, "Choose completedNow: true or an explicit completedAt timestamp, never both.");
    const reportedCompletedAt = completedNow ? null : actualCompletionTime(req.body.completedAt);

    const swap = await transaction(db, async (tx) => {
      const id = String(req.params.id);
      await lockSwap(tx, id);
      const s = await tx.swap.findUnique({ where: { id } });
      if (!s) throw new HttpError(404, "Swap not found.");
      assertParticipant(s, actor(req));

      const prior = await tx.sessionConfirmation.findUnique({
        where: {
          swapId_participantId_sessionNumber: {
            swapId: id,
            participantId: actor(req),
            sessionNumber: number,
          },
        },
      });
      if (prior) return s;

      if (s.status !== "CONFIRMED" || !s.integrityVerified)
        throw new HttpError(
          409,
          "Only a confirmed, validated exchange can log sessions.",
        );

      const requester = s.requesterId === actor(req);
      const count = requester ? s.requesterSessions : s.receiverSessions;
      if (number !== count + 1 || number > s.sessions)
        throw new HttpError(
          422,
          "Confirm the next unlogged session within the agreement limit.",
        );

      const schedule = await tx.swapSession.findUnique({
        where: { swapId_sessionNumber: { swapId: id, sessionNumber: number } },
      });
      const eligibility = confirmationEligibility(
        s,
        actor(req),
        number,
        schedule,
      );
      if (!eligibility.eligible) throw new HttpError(409, eligibility.reason);
      // Generate now only after lock, participant, agreement and sequence validation.
      const completedAt = reportedCompletedAt ?? new Date();

      if (
        completedAt.getTime() <
        Math.max(
          s.requesterApprovedAt!.getTime(),
          s.receiverApprovedAt!.getTime(),
        )
      )
        throw new HttpError(
          422,
          "Actual completion cannot predate final agreement approval.",
        );

      await tx.sessionConfirmation.create({
        data: {
          swapId: id,
          participantId: actor(req),
          sessionNumber: number,
          actualCompletedAt: completedAt,
        },
      });

      return tx.swap.update({
        where: { id },
        data: requester
          ? { requesterSessions: { increment: 1 } }
          : { receiverSessions: { increment: 1 } },
      });
    });
    res.json(swap);
  });

  reputation.post("/submit", async (req, res) => {
    onlyKeys(req.body, ["swapId", "partnerId", "rating", "comment"]);
    const swapId = text(req.body.swapId, "Swap");
    const rating = integer(req.body.rating, "Rating", 1, 5);
    const comment = text(req.body.comment ?? "", "Comment", 2000, true);

    const review = await transaction(db, async (tx) => {
      await lockSwap(tx, swapId);
      const s = await tx.swap.findUnique({ where: { id: swapId } });
      if (!s) throw new HttpError(404, "Swap not found.");
      assertParticipant(s, actor(req));

      const revieweeId =
        s.requesterId === actor(req) ? s.receiverId : s.requesterId;
      if (revieweeId === actor(req))
        throw new HttpError(422, "You cannot review yourself.");
      if (req.body.partnerId !== undefined && req.body.partnerId !== revieweeId)
        throw new HttpError(
          422,
          "Review partner does not match this exchange.",
        );

      const existing = await tx.review.findUnique({
        where: { swapId_reviewerId: { swapId, reviewerId: actor(req) } },
      });
      if (existing) {
        if (existing.rating !== rating || (existing.comment || "") !== comment)
          throw new HttpError(409, "An exchange review cannot be replaced.");
        return {
          id: existing.id,
          rating: existing.rating,
          comment: existing.comment,
        };
      }

      if (
        s.status !== "CONFIRMED" ||
        !s.integrityVerified ||
        s.requesterSessions < s.sessions ||
        s.receiverSessions < s.sessions
      )
        throw new HttpError(
          409,
          "Both participants must finish the agreed sessions before reviewing.",
        );

      const saved = await tx.review.create({
        data: {
          swapId,
          reviewerId: actor(req),
          revieweeId,
          rating,
          comment,
          isValidated: true,
        },
      });

      const reviews = await tx.review.findMany({
        where: { swapId, isValidated: true },
        select: { reviewerId: true, revieweeId: true },
      });
      if (
        reviews.some(
          (r) =>
            r.reviewerId === s.requesterId && r.revieweeId === s.receiverId,
        ) &&
        reviews.some(
          (r) =>
            r.reviewerId === s.receiverId && r.revieweeId === s.requesterId,
        )
      ) {
        await tx.swap.update({
          where: { id: swapId },
          data: { status: "COMPLETED", completedAt: new Date() },
        });
      }

      return { id: saved.id, rating: saved.rating, comment: saved.comment };
    });
    res.json(review);
  });

  return { swaps, requests, reputation };
}
