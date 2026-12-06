import { Prisma, PrismaClient } from "@prisma/client";
import { HttpError } from "../lib/http";
import { lockSwap, transaction } from "../lib/transaction";
import { lockLiveStudent } from "./deletedAccounts";

export const SAFETY_REASON = "EXCHANGE_SAFETY";
export const safetyOutcomes = ["PROTECTED", "MISCONDUCT_CONFIRMED", "INSUFFICIENT_EVIDENCE", "MALICIOUS_REPORT"] as const;
export type SafetyOutcome = typeof safetyOutcomes[number];

export async function cancelExchangeForSafety(db: PrismaClient, swapId: string, reporterId: string, description: string) {
  const participants = await db.swap.findUnique({ where: { id: swapId }, select: { requesterId: true, receiverId: true } });
  if (!participants || ![participants.requesterId, participants.receiverId].includes(reporterId) || participants.requesterId === participants.receiverId)
    throw new HttpError(404, "Exchange unavailable.");
  return transaction(db, async tx => {
    for (const id of [participants.requesterId, participants.receiverId].sort()) await lockLiveStudent(tx, id);
    await lockSwap(tx, swapId);
    const swap = await tx.swap.findUnique({
      where: { id: swapId },
      select: { requesterId: true, receiverId: true, status: true, cancellation: { select: { report: { select: { id: true, reporterId: true } } } } },
    });
    if (!swap || ![swap.requesterId, swap.receiverId].includes(reporterId) || swap.requesterId === swap.receiverId)
      throw new HttpError(404, "Exchange unavailable.");
    const prior = swap.cancellation?.report;
    if (prior?.reporterId === reporterId) return { reportId: prior.id };
    if (swap.status !== "CONFIRMED" && swap.status !== "PENDING_AGREEMENT")
      throw new HttpError(409, "This exchange has already ended. You can still report a concern from the student's profile.");
    const targetId = swap.requesterId === reporterId ? swap.receiverId : swap.requesterId;
    const report = await tx.userReport.create({ data: {
      reporterId, targetId, reason: SAFETY_REASON,
      description: description || "Student requested a safety cancellation without adding details.",
    }, select: { id: true } });
    await tx.swap.update({ where: { id: swapId }, data: { status: "CANCELLED", cancelledAt: new Date(), cancelledById: reporterId } });
    await tx.swapCancellation.create({ data: {
      swapId, reportId: report.id, classification: "PENDING_SAFETY_REVIEW", requesterEligible: false, receiverEligible: false,
    } });
    return { reportId: report.id };
  });
}

export function safetyDecision(outcome: SafetyOutcome, reporterIsRequester: boolean) {
  const attributableToReporter = outcome === "MALICIOUS_REPORT";
  const attributableToTarget = outcome === "MISCONDUCT_CONFIRMED";
  return {
    classification: outcome === "PROTECTED" || attributableToTarget ? "PROTECTED_SAFETY" : "SAFETY_REVIEWED",
    requesterEligible: reporterIsRequester ? attributableToReporter : attributableToTarget,
    receiverEligible: reporterIsRequester ? attributableToTarget : attributableToReporter,
    outcome,
  };
}

export async function clearResolvedIdentityHold(tx: Prisma.TransactionClient, targetId: string) {
  const pending = await tx.userReport.findFirst({ where: {
    status: "PENDING", OR: [{ targetId }, { reporterId: targetId, reason: SAFETY_REASON }],
  }, select: { id: true } });
  if (!pending) await tx.identityRestriction.deleteMany({ where: { userId: targetId, retainedAfterFinding: false } });
}

export async function decideSafetyCancellation(db: PrismaClient, reportId: string, administratorId: string, outcome: SafetyOutcome, reason: string) {
  const report = await db.userReport.findUnique({ where: { id: reportId }, select: {
    reason: true, status: true, targetId: true, reporterId: true,
    safetyCancellation: { select: { swapId: true, swap: { select: { requesterId: true } } } },
  } });
  if (!report || report.reason !== SAFETY_REASON || !report.safetyCancellation)
    throw new HttpError(404, "Safety cancellation review not found.");
  const decision = safetyDecision(outcome, report.safetyCancellation.swap.requesterId === report.reporterId);
  return transaction(db, async tx => {
    for (const id of [report.targetId, report.reporterId].sort())
      await tx.$queryRaw`SELECT id FROM User WHERE id = ${id} FOR UPDATE`;
    const now = new Date();
    const closed = await tx.userReport.updateMany({
      where: { id: reportId, status: "PENDING" },
      data: { status: outcome === "INSUFFICIENT_EVIDENCE" ? "DISMISSED" : "RESOLVED", resolvedById: administratorId, resolvedAt: now },
    });
    if (closed.count !== 1) throw new HttpError(409, "This safety review was already decided.");
    const changed = await tx.swapCancellation.updateMany({ where: { reportId, classification: "PENDING_SAFETY_REVIEW" }, data: decision });
    if (changed.count !== 1) throw new HttpError(409, "This cancellation already has a metric decision.");
    await tx.adminAudit.create({ data: {
      administratorId, reportId, subjectUserId: report.targetId, action: "SAFETY_CANCELLATION_REVIEW", reason: outcome, explanation: reason, createdAt: now,
    } });
    const responsible = outcome === "MISCONDUCT_CONFIRMED" ? report.targetId : outcome === "MALICIOUS_REPORT" ? report.reporterId : null;
    if (responsible)
      await tx.identityRestriction.updateMany({ where: { userId: responsible }, data: { retainedAfterFinding: true } });
    await clearResolvedIdentityHold(tx, report.targetId);
    await clearResolvedIdentityHold(tx, report.reporterId);
  });
}
