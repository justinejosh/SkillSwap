import { lockLiveStudent } from "../services/deletedAccounts";
import express from "express";
import { Prisma, PrismaClient } from "@prisma/client";
import { HttpError, onlyKeys } from "../lib/http";
import { actor, requireStudent } from "../middleware/authMiddleware";

const feedSize = 100;

async function collectEvents(db: Prisma.TransactionClient, userId: string) {
    const participant = { OR: [{ requesterId: userId }, { receiverId: userId }] };
    const [incoming, outgoing, swaps, messages, comments, confirmations, moderation] = await Promise.all([
      db.swapRequest.findMany({ where: { receiverId: userId }, select: { id: true, createdAt: true },
        orderBy: { createdAt: "desc" }, take: feedSize }),
      db.swapRequest.findMany({ where: { requesterId: userId, status: { in: ["ACCEPTED", "REJECTED"] } },
        select: { id: true, status: true, updatedAt: true, linkedSwap: { select: { id: true, status: true } } },
        orderBy: { updatedAt: "desc" }, take: feedSize }),
      db.swap.findMany({ where: { ...participant, integrityVerified: true },
        select: { id: true, status: true, requesterId: true, receiverId: true, agreementVersion: true,
          requesterApprovedAt: true, receiverApprovedAt: true, completedAt: true,
          cancelledAt: true, cancelledById: true, sessions: true, sessionProposedAt: true, sessionProposedById: true,
          requesterSessions: true, receiverSessions: true,
          sessionLogs: { select: { confirmedAt: true }, orderBy: { confirmedAt: "desc" }, take: 1 },
          reviews: { where: { reviewerId: userId }, select: { id: true } } },
        orderBy: { updatedAt: "desc" }, take: feedSize }),
      db.message.findMany({ where: { receiverId: userId, senderId: { not: userId }, swap: { ...participant, integrityVerified: true } },
        select: { id: true, createdAt: true, swapId: true, senderId: true, seenAt: true, sender: { select: { name: true } }, swap: { select: { status: true } } },
        orderBy: { createdAt: "desc" }, take: feedSize }),
      db.comment.findMany({ where: { authorId: { not: userId }, post: { authorId: userId } },
        select: { id: true, postId: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: feedSize }),
      db.sessionConfirmation.findMany({ where: { participantId: { not: userId }, swap: { ...participant, integrityVerified: true } },
        select: { id: true, swapId: true, sessionNumber: true, confirmedAt: true },
        orderBy: { confirmedAt: "desc" }, take: feedSize }),
      db.adminAudit.findMany({ where: { subjectUserId: userId, action: "REMOVE_PROFILE_PICTURE" },
        select: { id: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: feedSize }),
    ]);
    const events: { id: string; kind: string; at: Date; title: string; description: string; href: string; swapId?: string; seen?: boolean; floatingChat?: boolean }[] = [];
    function add(id: string, kind: string, at: Date, title: string, description: string, href: string, swapId?: string, seen?: boolean, floatingChat?: boolean) {
      events.push({ id, kind, at, title, description, href, swapId, seen, floatingChat });
    }
    for (const request of incoming)
      add("incoming:" + request.id, "incoming", request.createdAt, "New swap request", "A student requested an exchange.", "/notification");
    for (const request of outgoing) {
      const swapId = request.linkedSwap?.id;
      if (request.status === "ACCEPTED" && swapId) {
        const pending = request.linkedSwap?.status === "PENDING_AGREEMENT";
        add("accepted:" + request.id, "accepted", request.updatedAt, "Swap request accepted",
          pending ? "Review and approve your Skill Swap Agreement." : "View the saved exchange terms.",
          "/swap-agreement/" + encodeURIComponent(swapId), swapId);
      }
      if (request.status === "REJECTED")
        add("declined:" + request.id, "declined", request.updatedAt, "Swap request declined", "Open Notifications to see your requests.", "/notification");
    }
    for (const swap of swaps) {
      const partner = swap.requesterId === userId ? swap.receiverId : swap.requesterId;
      const mine = swap.requesterId === userId ? swap.requesterApprovedAt : swap.receiverApprovedAt;
      const theirs = swap.requesterId === userId ? swap.receiverApprovedAt : swap.requesterApprovedAt;
      if (swap.status === "CANCELLED" && swap.cancelledAt && swap.cancelledById === partner && partner !== userId)
        add("cancelled:" + swap.id, "cancelled", swap.cancelledAt, "Swap cancelled", "Your partner cancelled the exchange.", "/swap-details/" + encodeURIComponent(swap.id), swap.id);
      if (swap.status === "PENDING_AGREEMENT" && swap.sessionProposedAt && swap.sessionProposedById === partner && partner !== userId)
        add("proposal:" + swap.id + ":" + swap.agreementVersion, "proposal", swap.sessionProposedAt, "New session proposal", "Review your partner’s proposed session count.", "/swap-agreement/" + encodeURIComponent(swap.id), swap.id);
      if (theirs)
        add("approval:" + swap.id + ":" + swap.agreementVersion, "approval", theirs, "Partner approved the agreement", swap.status === "PENDING_AGREEMENT" ?
          "Review the current agreement version." : "View the recorded agreement and approvals.", "/swap-agreement/" + encodeURIComponent(swap.id), swap.id);
      if (mine && theirs && ["CONFIRMED", "COMPLETED", "CANCELLED"].includes(swap.status)) {
        const active = swap.status === "CONFIRMED";
        add("active:" + swap.id + ":" + swap.agreementVersion, "active", new Date(Math.max(+mine, +theirs)), active ? "Exchange active" : "Agreement was approved",
          active ? "Open Chat to coordinate your sessions." : "View the record of this exchange.",
          active ? "/chat?partnerId=" + encodeURIComponent(partner) + "&swapId=" + encodeURIComponent(swap.id) : "/swap-details/" + encodeURIComponent(swap.id), swap.id, undefined, active);
      }
      if (partner !== userId && swap.status === "CONFIRMED" && swap.requesterSessions >= swap.sessions && swap.receiverSessions >= swap.sessions && !swap.reviews.length && swap.sessionLogs[0])
        add("review:" + swap.id, "review", swap.sessionLogs[0].confirmedAt, "Peer review available", "Both reviews are required to conclude the exchange.", "/reputation?swapId=" + encodeURIComponent(swap.id) + "&partnerId=" + encodeURIComponent(partner), swap.id);
      if (swap.status === "COMPLETED" && swap.completedAt)
        add("completed:" + swap.id, "completed", swap.completedAt, "Exchange completed", "Both reviews have been recorded.", "/swap-details/" + swap.id, swap.id);
    }
    for (const c of confirmations)
      add("session:" + c.id, "session", c.confirmedAt, "Partner confirmed a session", "Your partner confirmed Session " + c.sessionNumber + ".", "/swap-details/" + c.swapId, c.swapId);
    for (const message of messages)
      add("message:" + message.id, "message", message.createdAt, "New message from " + message.sender.name,
        ["COMPLETED", "CANCELLED"].includes(message.swap.status) ? "View your past exchange conversation." : "Open your exchange conversation.",
        "/chat?partnerId=" + encodeURIComponent(message.senderId) + "&swapId=" + encodeURIComponent(message.swapId), message.swapId, !!message.seenAt, ["CONFIRMED", "PENDING_AGREEMENT"].includes(message.swap.status));
    for (const comment of comments)
      add("comment:" + comment.id, "comment", comment.createdAt, "New forum reply", "Another student replied to your thread.", "/community-forum/" + comment.postId);
    for (const record of moderation)
      add("moderation:" + record.id, "moderation", record.createdAt, "Profile picture removed", "An administrator removed your profile picture. You can upload a replacement from your profile.", "/profile");
    events.sort((a, b) => +b.at - +a.at || a.id.localeCompare(b.id));
    return events;
}

export function notificationsRouter(db: PrismaClient) {
  const router = express.Router();
  router.get("/", requireStudent, async (req, res) => {
    const userId = actor(req);
    const events = (await collectEvents(db, userId)).slice(0, feedSize);
    const states = await db.notificationState.findMany({ where: { userId, eventId: { in: events.map(event => event.id) } } });
    const byId = new Map(states.map(state => [state.eventId, state]));
    const visible = events.filter(event => !byId.get(event.id)?.dismissedAt)
      .map(({ seen, ...event }) => ({
        ...event, read: byId.has(event.id) ? !!byId.get(event.id)?.readAt : !!seen,
      }));
    res.json({ events: visible, unread: visible.filter(event => !event.read).length });
  });
  router.patch("/state", requireStudent, async (req, res) => {
    onlyKeys(req.body, ["ids", "action"]);
    const { ids, action } = req.body;
    if (!["read", "unread", "dismiss"].includes(action) || !Array.isArray(ids) || !ids.length || ids.length > feedSize ||
      !ids.every(id => typeof id === "string" && id.length > 0 && id.length <= 191))
      throw new HttpError(422, "Choose a notification action and a valid activity selection.");
    const userId = actor(req);
    const selected = [...new Set<string>(ids)].sort();
    await db.$transaction(async tx => {
      await lockLiveStudent(tx, userId);
      const authorized = new Set((await collectEvents(tx, userId)).map(event => event.id));
      if (selected.some(id => !authorized.has(id))) throw new HttpError(404, "Some activity has changed. Reload and try again.");
      await tx.notificationState.createMany({ data: selected.map(eventId => ({ userId, eventId })), skipDuplicates: true });
      const where = { userId, eventId: { in: selected }, dismissedAt: null };
      const now = new Date();
      if (action === "dismiss") await tx.notificationState.updateMany({ where, data: { dismissedAt: now } });
      else await tx.notificationState.updateMany({ where, data: { readAt: action === "read" ? now : null } });
    });
    res.status(204).end();
  });
  return router;
}
