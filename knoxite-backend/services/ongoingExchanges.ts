import { Prisma, SwapStatus } from "@prisma/client";
import { scheduledSessionEnd } from "../lib/scheduling";

export const ONGOING_EXCHANGE_STATUS = SwapStatus.CONFIRMED;

export const ongoingExchangeSelect = {
  sessions: true,
  requesterId: true,
  receiverId: true,
  requesterSessions: true,
  receiverSessions: true,
  requesterApprovedAt: true,
  receiverApprovedAt: true,
  duration: true,
  requester: { select: { name: true, avatarUrl: true, role: true } },
  receiver: { select: { name: true, avatarUrl: true, role: true } },
  offeredSkill: { select: { name: true } },
  wantedSkill: { select: { name: true } },
  sessionLogs: { select: { sessionNumber: true, participantId: true, confirmedAt: true } },
  schedule: { select: { sessionNumber: true, scheduledAt: true, endsAt: true } },
} satisfies Prisma.SwapSelect;

type Exchange = Prisma.SwapGetPayload<{ select: typeof ongoingExchangeSelect }>;

export function summarizeOngoingExchange(exchange: Exchange, now: Date) {
  const validNumber = (number: number) => Number.isInteger(number) && number >= 1 && number <= exchange.sessions;
  const participants = [exchange.requesterId, exchange.receiverId];
  const recorded = new Map<number, Map<string, Date>>();
  if (exchange.requesterId !== exchange.receiverId) {
    for (const { sessionNumber, participantId, confirmedAt } of exchange.sessionLogs) {
      if (!validNumber(sessionNumber) || !participants.includes(participantId)) continue;
      const confirmations = recorded.get(sessionNumber) ?? new Map();
      confirmations.set(participantId, confirmedAt);
      recorded.set(sessionNumber, confirmations);
    }
  }
  const sessions = [...recorded.entries()].sort(([a], [b]) => a - b).map(([number, confirmations]) => ({
    number,
    requesterConfirmedAt: confirmations.get(exchange.requesterId) ?? null,
    receiverConfirmedAt: confirmations.get(exchange.receiverId) ?? null,
  }));
  const bothConfirmed = sessions.flatMap(({ number, requesterConfirmedAt, receiverConfirmedAt }) =>
    requesterConfirmedAt && receiverConfirmedAt
      ? [{ number, confirmedAt: requesterConfirmedAt > receiverConfirmedAt ? requesterConfirmedAt : receiverConfirmedAt }]
      : [],
  ).sort((a, b) => b.confirmedAt.getTime() - a.confirmedAt.getTime() || b.number - a.number);
  const { requesterApprovedAt, receiverApprovedAt } = exchange;
  const agreedAt = requesterApprovedAt && receiverApprovedAt
    ? (requesterApprovedAt > receiverApprovedAt ? requesterApprovedAt : receiverApprovedAt)
    : null;
  const acknowledgedThrough = Math.max(exchange.requesterSessions, exchange.receiverSessions);
  const upcoming = exchange.schedule.filter(item =>
    validNumber(item.sessionNumber) && item.sessionNumber > acknowledgedThrough &&
    !recorded.has(item.sessionNumber) && item.scheduledAt > now && (!agreedAt || item.scheduledAt > agreedAt),
  ).sort((a, b) => a.scheduledAt.getTime() - b.scheduledAt.getTime() || a.sessionNumber - b.sessionNumber)
    .map(item => {
      let endsAt: Date | null = null;
      try {
        endsAt = scheduledSessionEnd(item.scheduledAt, exchange.duration, item.endsAt);
      } catch {
        // The recorded start is useful even when a historical end is unavailable.
      }
      return { number: item.sessionNumber, startsAt: item.scheduledAt, endsAt };
    });
  function participant(user: Exchange["requester"], skill: string) {
    return { name: user.name, avatarUrl: user.role === "USER" ? user.avatarUrl : null, skill };
  }
  return {
    participants: [
      participant(exchange.requester, exchange.offeredSkill.name),
      participant(exchange.receiver, exchange.wantedSkill.name),
    ],
    status: "Ongoing" as const,
    agreedAt,
    sessionCount: exchange.sessions,
    confirmedSessions: bothConfirmed.length,
    latestConfirmed: bothConfirmed[0] ?? null,
    sessions,
    upcoming,
  };
}
