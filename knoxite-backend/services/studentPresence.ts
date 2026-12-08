import { Prisma, PrismaClient } from "@prisma/client";
import { AppConfig } from "../lib/config";
import { sessionLimits, timeoutsEnabled } from "./sessionPolicy";

export type ActivityFilter = "ONLINE" | "OFFLINE" | "UNAVAILABLE";
export type StudentActivity = { activity: ActivityFilter; lastSeenAt: Date | null };

const readiness = new WeakMap<PrismaClient, { expires: number; result: Promise<boolean> }>();
const offline = (): StudentActivity => ({ activity: "OFFLINE", lastSeenAt: null });

export function presenceAvailable(db: PrismaClient): Promise<boolean> {
  const now = Date.now();
  const entry = readiness.get(db);
  if (entry && entry.expires > now) return entry.result;
  const result = Promise.resolve().then(() => db.$queryRaw<Array<{ count: bigint }>>`
    SELECT COUNT(*) AS count FROM information_schema.columns
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'AuthSession'
      AND COLUMN_NAME = 'lastPresenceAt' AND DATA_TYPE = 'datetime' AND IS_NULLABLE = 'YES'
  `).then(rows => Number(rows[0]?.count) === 1).catch(() => false);
  readiness.set(db, { expires: now + 30_000, result });
  return result;
}

const now = Prisma.sql`UTC_TIMESTAMP(3)`;
const recent = Prisma.sql`s.lastPresenceAt > TIMESTAMPADD(SECOND, -90, ${now})`;

function liveSession(config?: AppConfig) {
  const limits = sessionLimits("USER");
  const policy = config && timeoutsEnabled(config) ? Prisma.sql`
    AND s.lastInteractiveAt > TIMESTAMPADD(SECOND, ${-limits.idleMs / 1000}, ${now})
    AND s.createdAt > TIMESTAMPADD(SECOND, ${-limits.absoluteMs / 1000}, ${now})
  ` : Prisma.empty;
  return Prisma.sql`s.revokedAt IS NULL AND s.expiresAt > ${now}
    AND u.role = 'USER' AND u.isSuspended = 0 AND u.activeSuspensionId IS NULL ${policy}`;
}

export async function confirmStudentPresence(
  db: PrismaClient, config: AppConfig, userId: string, sessionId: string, tokenVersion: number,
): Promise<void> {
  await db.$executeRaw`UPDATE AuthSession s JOIN User u ON u.id = s.userId
    SET s.lastPresenceAt = ${now}
    WHERE s.id = ${sessionId} AND s.userId = ${userId} AND u.tokenVersion = ${tokenVersion}
      AND ${liveSession(config)}
      AND (s.lastPresenceAt IS NULL OR s.lastPresenceAt <= TIMESTAMPADD(SECOND, -25, ${now}))`;
}

export async function onlineStudentIds(db: PrismaClient, config?: AppConfig): Promise<string[]> {
  const rows = await db.$queryRaw<{ userId: string }[]>`
    SELECT DISTINCT s.userId FROM AuthSession s JOIN User u ON u.id = s.userId
    WHERE ${recent} AND ${liveSession(config)}`;
  return rows.map(row => row.userId);
}

export async function studentActivities(db: PrismaClient, ids: string[], config?: AppConfig): Promise<Map<string, StudentActivity>> {
  const activities = new Map(ids.map(id => [id, offline()]));
  if (!ids.length) return activities;
  const rows = await db.$queryRaw<Array<{ userId: string; lastSeenAt: Date; online: bigint }>>`
    SELECT s.userId, MAX(s.lastPresenceAt) AS lastSeenAt,
      MAX(CASE WHEN ${recent} AND ${liveSession(config)} THEN 1 ELSE 0 END) AS online
    FROM AuthSession s JOIN User u ON u.id = s.userId
    WHERE s.userId IN (${Prisma.join(ids)}) AND s.lastPresenceAt IS NOT NULL
    GROUP BY s.userId`;
  for (const row of rows) {
    activities.set(row.userId, { activity: Number(row.online) ? "ONLINE" : "OFFLINE", lastSeenAt: row.lastSeenAt });
  }
  return activities;
}
