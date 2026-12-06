import { createHmac } from "node:crypto";
import { Prisma } from "@prisma/client";
import { HttpError } from "../lib/http";

const domain = "@deleted.knoxite.invalid";
export const deletedAccountEmail = (id: string) => `deleted-${id}${domain}`;
export const isDeletedAccountEmail = (email: unknown) => typeof email === "string" && email.toLowerCase().endsWith(domain);
export const excludeDeletedAccounts: Prisma.UserWhereInput = { NOT: { email: { endsWith: domain } } };

export interface AccountDeletionSettings {
  enabled: boolean;
  privacyReviewReference: string;
  fingerprintKey: string;
  reportHoldDays: number;
}

export function accountDeletionSettings(env: NodeJS.ProcessEnv): AccountDeletionSettings {
  if (env.ACCOUNT_DELETION_ENABLED !== undefined && !["true", "false"].includes(env.ACCOUNT_DELETION_ENABLED))
    throw new Error("ACCOUNT_DELETION_ENABLED must be true or false.");
  const enabled = env.ACCOUNT_DELETION_ENABLED === "true";
  const privacyReviewReference = (env.ACCOUNT_DELETION_PRIVACY_REVIEW_REFERENCE ?? "").trim();
  const fingerprintKey = env.ACCOUNT_DELETION_FINGERPRINT_KEY ?? "";
  const days = env.ACCOUNT_DELETION_REPORT_HOLD_DAYS ?? "";
  if ((enabled || fingerprintKey) && (Buffer.byteLength(fingerprintKey.trim()) < 32 || fingerprintKey === env.JWT_SECRET || /replace-with|change-me/i.test(fingerprintKey)))
    throw new Error("Account deletion requires a separate fingerprint secret of at least 32 bytes.");
  if (enabled && (!privacyReviewReference || privacyReviewReference.length > 191 || !/^[1-9]\d{0,3}$/.test(days)))
    throw new Error("Account deletion requires an approved privacy reference and explicit positive moderation hold duration.");
  return { enabled, privacyReviewReference, fingerprintKey, reportHoldDays: Number(days) || 0 };
}

export function restrictionKeyId(key: string) {
  return createHmac("sha256", key).update("knoxite:identity-restriction:key-id:v1").digest("hex");
}

type IdentityKind = "EMAIL" | "GOOGLE";
export function identityFingerprint(key: string, kind: IdentityKind, value: string) {
  return createHmac("sha256", key)
    .update(`knoxite:identity-restriction:v1:${kind}:${kind === "EMAIL" ? value.trim().toLowerCase() : value}`)
    .digest("hex");
}

// Run after acquiring the identity's unique User/ExternalIdentity row in the
// same transaction. Deletion commits holds before releasing those identities.
export async function assertIdentityNotRestricted(
  tx: Prisma.TransactionClient,
  settings: AccountDeletionSettings | undefined,
  identity: { email?: string; googleSubject?: string },
) {
  const key = settings?.fingerprintKey;
  if (!key) return; // Startup refuses this configuration if any active hold exists.
  const matches: Prisma.IdentityRestrictionWhereInput[] = [];
  if (identity.email) matches.push({ kind: "EMAIL", fingerprint: identityFingerprint(key, "EMAIL", identity.email) });
  if (identity.googleSubject) matches.push({ kind: "GOOGLE", fingerprint: identityFingerprint(key, "GOOGLE", identity.googleSubject) });
  if (await tx.identityRestriction.findFirst({ where: { OR: matches, expiresAt: { gt: new Date() } }, select: { userId: true } }))
    throw new HttpError(403, "This identity cannot be registered right now. Contact the Knoxite administrator.");
}

export async function lockLiveStudent(tx: Prisma.TransactionClient, id: string) {
  const rows = await tx.$queryRaw<Array<{ email: string }>>`SELECT email FROM User WHERE id = ${id} FOR UPDATE`;
  if (!rows.length || isDeletedAccountEmail(rows[0].email))
    throw new HttpError(409, "This student account is no longer available.");
}
