import { PrismaClient } from "@prisma/client";
import type { AppConfig } from "../lib/config";
import { HttpError } from "../lib/http";
import { transaction } from "../lib/transaction";
import { lockLiveStudent, deletedAccountEmail, identityFingerprint, restrictionKeyId } from "./deletedAccounts";
import { SAFETY_REASON } from "./safetyCancellation";
import { lastInteraction, timeoutsEnabled, sessionLimits } from "./sessionPolicy";

export interface DeletionProof {
  userId: string;
  sessionId: string;
  tokenVersion: number;
  passwordHash: string | null;
  google?: { challengeId: string; subject: string; policyVersion: string };
}

export async function deleteStudentAccount(db: PrismaClient, config: AppConfig, proof: DeletionProof) {
  const settings = config.accountDeletion;
  if (!settings?.enabled) throw new HttpError(503, "Account deletion is not available yet.");
  const id = proof.userId;
  return transaction(db, async tx => {
    await lockLiveStudent(tx, id);
    await tx.$queryRaw`SELECT id FROM AuthSession WHERE id = ${proof.sessionId} FOR UPDATE`;
    const now = new Date();
    const user = await tx.user.findUniqueOrThrow({ where: { id } });
    const session = await tx.authSession.findFirst({
      where: { id: proof.sessionId, userId: id, revokedAt: null, expiresAt: { gt: now } },
    });
    if (!session || user.role !== "USER" || user.isSuspended || user.activeSuspensionId ||
      user.tokenVersion !== proof.tokenVersion || user.passwordHash !== proof.passwordHash)
      throw new HttpError(409, "Your session or credentials changed. Sign in again before deleting your account.");
    if (timeoutsEnabled(config)) {
      const interaction = await lastInteraction(tx, session.id);
      const limits = sessionLimits(user.role);
      if (!interaction || +now >= Math.min(+interaction + limits.idleMs, +session.createdAt + limits.absoluteMs))
        throw new HttpError(401, "Your session has expired. Sign in again.");
    }
    const identities = await tx.externalIdentity.findMany({ where: { userId: id } });
    const google = identities.find(identity => identity.provider === "GOOGLE");
    if (proof.google) {
      if (google?.subject !== proof.google.subject)
        throw new HttpError(403, "Use the Google account currently linked to Knoxite.");
      const claimed = await tx.googleAuthChallenge.updateMany({
        where: {
          id: proof.google.challengeId, purpose: "DELETE", userId: id, sessionId: session.id,
          tokenVersion: proof.tokenVersion, policyVersion: proof.google.policyVersion, expiresAt: { gt: now }, usedAt: null,
        },
        data: { usedAt: now },
      });
      if (claimed.count !== 1) throw new HttpError(422, "Google reauthentication expired or was used. Try again.");
    } else if (!user.passwordHash) {
      throw new HttpError(403, "Reauthenticate with Google to delete this account.");
    }

    const pending = await tx.userReport.findFirst({ where: {
      status: "PENDING", OR: [{ targetId: id }, { reporterId: id, reason: SAFETY_REASON }],
    }, select: { id: true } });
    if (pending) {
      const common = { userId: id, expiresAt: new Date(+now + settings.reportHoldDays * 86_400_000), keyId: restrictionKeyId(settings.fingerprintKey) };
      await tx.identityRestriction.createMany({ data: [
        { ...common, kind: "EMAIL", fingerprint: identityFingerprint(settings.fingerprintKey, "EMAIL", user.email) },
        ...(google ? [{ ...common, kind: "GOOGLE", fingerprint: identityFingerprint(settings.fingerprintKey, "GOOGLE", google.subject) }] : []),
      ] });
    }

    await tx.$queryRaw`SELECT id FROM SwapRequest WHERE requesterId = ${id} OR receiverId = ${id} ORDER BY id FOR UPDATE`;
    const involved = { OR: [{ requesterId: id }, { receiverId: id }] };
    await tx.swapRequest.updateMany({ where: { requesterId: id, status: "PENDING" }, data: { status: "WITHDRAWN" } });
    await tx.swapRequest.updateMany({ where: { receiverId: id, status: "PENDING" }, data: { status: "REJECTED" } });
    await tx.swapRequest.updateMany({ where: involved, data: { meetingLink: null, scheduledDate: null } });
    await tx.swapRequest.updateMany({
      where: { ...involved, NOT: { linkedSwap: { cancellation: { reportId: { not: null } } } } },
      data: { message: null },
    });
    const active = await tx.$queryRaw<Array<{id: string}>>`SELECT id FROM Swap
      WHERE (requesterId = ${id} OR receiverId = ${id}) AND status IN ('PENDING_AGREEMENT','CONFIRMED') ORDER BY id FOR UPDATE`;
    const activeIds = active.map(swap => swap.id);
    if (activeIds.length) {
      await tx.swap.updateMany({ where: { id: { in: activeIds } }, data: { status: "CANCELLED", cancelledAt: now, cancelledById: id } });
      await tx.swapCancellation.createMany({ data: activeIds.map(swapId => ({
        swapId, classification: "ACCOUNT_DELETION", requesterEligible: false, receiverEligible: false,
      })) });
    }

    await tx.swapSession.updateMany({ where: { swap: involved }, data: { meetingLink: null } });
    await tx.authSession.deleteMany({ where: { userId: id } });
    await tx.emailVerificationToken.deleteMany({ where: { userId: id } });
    await tx.googleAuthChallenge.deleteMany({ where: { OR: [{ userId: id }, { verifiedEmail: user.email }, ...(google ? [{ subject: google.subject }] : [])] } });
    await tx.externalIdentity.deleteMany({ where: { userId: id } });
    await tx.notificationState.deleteMany({ where: { userId: id } });
    await tx.boardPost.deleteMany({ where: { authorId: id } });
    await tx.userOfferedSkill.updateMany({ where: { userId: id }, data: { awardAttemptId: null } });
    await tx.assessmentAttemptItem.deleteMany({ where: { attempt: { offering: { userId: id } } } });
    await tx.assessmentAttempt.deleteMany({ where: { offering: { userId: id } } });
    await tx.userOfferedSkill.deleteMany({ where: { userId: id } });
    await tx.comment.updateMany({ where: { authorId: id }, data: { content: "[Removed after account deletion]" } });
    await tx.post.updateMany({ where: { authorId: id }, data: { title: "[Deleted post]", content: "[Removed after account deletion]" } });
    await tx.user.update({ where: { id }, data: {
      name: "Deleted Student", email: deletedAccountEmail(id), passwordHash: null, bio: null, gender: null,
      avatarUrl: null, location: null, programId: null, yearLevelId: null, emailVerifiedAt: null,
      tokenVersion: { increment: 1 }, offeredSkills: { set: [] }, wantedSkills: { set: [] },
    } });
    await tx.accountDeletion.create({ data: { userId: id, deletedAt: now, policyReference: settings.privacyReviewReference } });
  });
}
