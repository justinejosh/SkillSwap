import { PrismaClient } from "@prisma/client";
import { restrictionKeyId } from "./deletedAccounts";
import { AppConfig } from "../lib/config";

// Inspection only. Startup must never migrate, backfill, or approve notices.
export async function assertRuntimeSchema(db: PrismaClient, config: AppConfig) {
  const flexible = await db.$queryRaw<Array<{ count: bigint }>>`SELECT COUNT(*) AS count FROM information_schema.columns WHERE TABLE_SCHEMA=DATABASE() AND IS_NULLABLE='YES' AND ((TABLE_NAME='Swap' AND COLUMN_NAME='duration' AND DATA_TYPE='int') OR (TABLE_NAME='SwapSession' AND COLUMN_NAME='endsAt' AND DATA_TYPE='datetime'))`;
  if (Number(flexible[0]?.count) !== 2)
    throw new Error("Flexible-session schema is unavailable. Reviewed migration required; startup refused.");
  const completion = await db.$queryRaw<Array<{ count: bigint }>>`SELECT COUNT(*) AS count FROM information_schema.columns WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='SessionConfirmation' AND COLUMN_NAME='actualCompletedAt' AND DATA_TYPE='datetime' AND IS_NULLABLE='YES'`;
  if (Number(completion[0]?.count) !== 1)
    throw new Error("Actual session completion schema is unavailable. Reviewed additive migration required; startup refused.");
  const moderation = await db.$queryRaw<Array<{ count: bigint }>>`SELECT COUNT(*) AS count FROM information_schema.tables WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('AdminAudit','ReportEvidence') AND TABLE_TYPE='BASE TABLE'`;
  if (Number(moderation[0]?.count) !== 2) throw new Error("Moderation/evidence schema is unavailable. Reviewed additive migration required; startup refused.");
  const suspensions = await db.$queryRaw<Array<{ count: bigint }>>`SELECT COUNT(*) AS count FROM information_schema.tables WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('StudentSuspension','SuspensionAudit') AND TABLE_TYPE='BASE TABLE'`;
  const ownership = await db.$queryRaw<Array<{ count: bigint }>>`SELECT COUNT(*) AS count FROM information_schema.columns WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='User' AND COLUMN_NAME='activeSuspensionId' AND IS_NULLABLE='YES' AND DATA_TYPE='varchar'`;
  if (Number(suspensions[0]?.count) !== 2 || Number(ownership[0]?.count) !== 1) throw new Error("Temporary suspension schema is unavailable. Reviewed additive migration required; startup refused.");
  const durations = await db.$queryRaw<Array<{ count: bigint }>>`SELECT COUNT(*) AS count FROM information_schema.columns WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='StudentSuspension' AND COLUMN_NAME IN ('durationDays','durationMinutes') AND IS_NULLABLE='YES' AND DATA_TYPE='int'`;
  if (Number(durations[0]?.count) !== 2) throw new Error("Hourly suspension schema is unavailable. Reviewed migration required; startup refused.");
  const cancellationActor = await db.$queryRaw<Array<{ count: bigint }>>`SELECT COUNT(*) AS count FROM information_schema.columns WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='Swap' AND COLUMN_NAME='cancelledById' AND IS_NULLABLE='YES' AND DATA_TYPE='varchar'`;
  if (Number(cancellationActor[0]?.count) !== 1) throw new Error("Swap cancellation schema is unavailable. Reviewed migration required; startup refused.");
  const receipts = await db.$queryRaw<Array<{ count: bigint }>>`SELECT COUNT(*) AS count FROM information_schema.columns WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='Message' AND COLUMN_NAME IN ('deliveredAt','seenAt') AND IS_NULLABLE='YES' AND DATA_TYPE='datetime'`;
  if (Number(receipts[0]?.count) !== 2) throw new Error("Chat receipt schema is unavailable. Reviewed migration required; startup refused.");
  const activity = await db.$queryRaw<Array<{ count: bigint }>>`SELECT COUNT(*) AS count FROM information_schema.columns WHERE TABLE_SCHEMA=DATABASE() AND ((TABLE_NAME='AdminAudit' AND COLUMN_NAME='subjectUserId') OR (TABLE_NAME='NotificationState' AND COLUMN_NAME='eventId'))`;
  if (Number(activity[0]?.count) !== 2) throw new Error("Notification state schema is unavailable. Reviewed migration required; startup refused.");
  const proposal = await db.$queryRaw<Array<{ count: bigint }>>`SELECT COUNT(*) AS count FROM information_schema.columns WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='Swap' AND COLUMN_NAME IN ('sessionProposedAt','sessionProposedById') AND IS_NULLABLE='YES'`;
  if (Number(proposal[0]?.count) !== 2) throw new Error("Session proposal schema is unavailable. Reviewed migration required; startup refused.");
  const deletion = await db.$queryRaw<Array<{ count: bigint }>>`SELECT COUNT(*) AS count FROM information_schema.tables WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('AccountDeletion','IdentityRestriction','SwapCancellation') AND TABLE_TYPE='BASE TABLE'`;
  if (Number(deletion[0]?.count) !== 3) throw new Error("Account deletion and cancellation schema is unavailable. Reviewed migration required; startup refused.");
  const evidenceHolds = await db.$queryRaw<Array<{ count: bigint }>>`SELECT COUNT(*) AS count FROM information_schema.columns WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='ReportEvidenceHold' AND COLUMN_NAME IN ('evidenceId','revision','reason','reviewAt','appliedById','appliedAt') AND IS_NULLABLE='NO'`;
  if (Number(evidenceHolds[0]?.count) !== 6) throw new Error("Photo evidence retention hold schema is unavailable. Reviewed migration required; startup refused.");
  const key = config.accountDeletion?.fingerprintKey;
  const unrecognized = await db.identityRestriction.findFirst({
    where: { expiresAt: { gt: new Date() }, ...(key ? { keyId: { not: restrictionKeyId(key) } } : {}) },
    select: { userId: true },
  });
  if (unrecognized) throw new Error("Active identity restrictions require the existing fingerprint key; startup refused.");
  if (config.sessionTimeouts) {
    const columns = await db.$queryRaw<Array<{ count: bigint }>>`SELECT COUNT(*) AS count FROM information_schema.columns WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='AuthSession' AND COLUMN_NAME='lastInteractiveAt' AND DATA_TYPE='datetime' AND IS_NULLABLE='YES'`;
    if (Number(columns[0]?.count) !== 1) throw new Error("Session policy schema is unavailable; startup refused.");
  }
  if (config.registrationConsent?.enabled) {
    const columns = await db.$queryRaw<Array<{ count: bigint }>>`SELECT COUNT(*) AS count FROM information_schema.columns WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='RegistrationConsent' AND COLUMN_NAME IN ('id','userId','noticeVersion','acceptedAt') AND IS_NULLABLE='NO'`;
    const unique = await db.$queryRaw<Array<{ count: bigint }>>`SELECT COUNT(*) AS count FROM (SELECT INDEX_NAME FROM information_schema.statistics WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='RegistrationConsent' AND NON_UNIQUE=0 GROUP BY INDEX_NAME HAVING GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX)='userId,noticeVersion') AS constraints_found`;
    const relations = await db.$queryRaw<Array<{ count: bigint }>>`SELECT COUNT(*) AS count FROM information_schema.key_column_usage WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='RegistrationConsent' AND COLUMN_NAME='userId' AND REFERENCED_TABLE_NAME='User' AND REFERENCED_COLUMN_NAME='id'`;
    if (Number(columns[0]?.count) !== 4 || Number(unique[0]?.count) !== 1 || Number(relations[0]?.count) !== 1)
      throw new Error("Consent schema or constraints are unavailable; startup refused.");
  }
}
