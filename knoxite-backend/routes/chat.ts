import express from "express";
import { Prisma, PrismaClient } from "@prisma/client";
import { actor } from "../middleware/authMiddleware";
import { HttpError, onlyKeys, text } from "../lib/http";
import { assertParticipant } from "./swaps";
import { lockLiveStudent } from "../services/deletedAccounts";
import { lockSwap, transaction } from "../lib/transaction";
import { validateChatContent } from "../services/chatContent";
import { clientSubmissionId, createOnce } from "../services/clientSubmission";
export function chatRouter(db: PrismaClient) {
  const router = express.Router();
  router.get("/summaries", async (req, res) => {
    const userId = actor(req);
    const tracked: Prisma.SwapWhereInput = {
      integrityVerified: true, status: { in: ["PENDING_AGREEMENT", "CONFIRMED"] },
      OR: [{ requesterId: userId }, { receiverId: userId }],
    };
    const [swaps, unreadRows] = await Promise.all([
      db.swap.findMany({
        where: tracked, take: 40, orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
        select: { id: true, requesterId: true, updatedAt: true,
          requester: { select: { id: true, name: true } }, receiver: { select: { id: true, name: true } },
          messages: { take: 1, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { content: true, createdAt: true } },
        },
      }),
      // A recipient can organize message notifications without changing sender-visible receipts.
      db.$queryRaw<Array<{ swapId: string; unread: bigint }>>`
        SELECT m.swapId, COUNT(*) AS unread
        FROM Message m
        JOIN Swap s ON s.id = m.swapId
        LEFT JOIN NotificationState n ON n.userId = m.receiverId AND n.eventId = CONCAT('message:', m.id)
        WHERE m.receiverId = ${userId}
          AND (s.requesterId = ${userId} OR s.receiverId = ${userId})
          AND s.integrityVerified = TRUE AND s.status IN ('PENDING_AGREEMENT', 'CONFIRMED')
          AND n.dismissedAt IS NULL
          AND ((n.eventId IS NULL AND m.seenAt IS NULL) OR (n.eventId IS NOT NULL AND n.readAt IS NULL))
        GROUP BY m.swapId`,
    ]);
    const unreadBySwap = new Map(unreadRows.map(row => [row.swapId, Number(row.unread)]));
    const unread = unreadRows.reduce((sum, row) => sum + Number(row.unread), 0);
    const summaries = swaps.map(swap => {
      const partner = swap.requesterId === userId ? swap.receiver : swap.requester;
      const message = swap.messages[0];
      return { swapId: swap.id, partner, preview: message ? [...message.content].slice(0, 160).join("") : null,
        at: message?.createdAt ?? swap.updatedAt, unread: unreadBySwap.get(swap.id) ?? 0 };
    }).sort((a, b) => +b.at - +a.at || a.swapId.localeCompare(b.swapId));
    const partners = [...new Set(summaries.map(entry => entry.partner.id))];
    const avatars = partners.length ? await db.$queryRaw<Array<{ id: string; avatarUrl: string | null }>>`
      SELECT id, IF(CHAR_LENGTH(avatarUrl) <= 8192, avatarUrl, NULL) AS avatarUrl
      FROM User WHERE id IN (${Prisma.join(partners)})` : [];
    const byPartner = new Map(avatars.map(avatar => [avatar.id, avatar.avatarUrl]));
    res.json({ unread, conversations: summaries.map(entry => ({
      ...entry, partner: { ...entry.partner, avatarUrl: byPartner.get(entry.partner.id) ?? null },
    })) });
  });
  async function conversation(
    swapId: string,
    userId: string,
    partnerId: string,
    client: Prisma.TransactionClient = db,
  ) {
    const swap = await client.swap.findUnique({ where: { id: swapId } });
    if (!swap) throw new HttpError(404, "Swap not found.");
    assertParticipant(swap, userId);
    if (
      partnerId !==
      (swap.requesterId === userId ? swap.receiverId : swap.requesterId)
    )
      throw new HttpError(422, "Invalid conversation partner.");
    if (!swap.integrityVerified) throw new HttpError(404, "Conversation unavailable.");
    return swap;
  }
  router.post("/send", async (req, res) => {
    onlyKeys(req.body, ["swapId", "receiverId", "content", "submissionId"]);
    const swapId = text(req.body.swapId, "Swap");
    const receiverId = text(req.body.receiverId, "Receiver");
    const id = clientSubmissionId(req.body.submissionId);
    const senderId = actor(req);
    const content = validateChatContent(req.body.content);
    const message = await transaction(db, async tx => {
      await lockSwap(tx, swapId);
      const swap = await conversation(swapId, senderId, receiverId, tx);
      if (!["PENDING_AGREEMENT", "CONFIRMED"].includes(swap.status))
        throw new HttpError(409, "This conversation is read-only because the exchange has ended.");
      return createOnce(id,
        () => tx.message.create({ data: { id, swapId, senderId, receiverId, content } }),
        async id => {
          const saved = await tx.message.findUnique({ where: { id } });
          return saved?.senderId === senderId && saved.receiverId === receiverId && saved.swapId === swapId && saved.content === content ? saved : null;
        });
    });
    res.status(201).json(message);
  });
  router.get("/conversation/:partnerId", async (req, res) => {
    const swapId = text(req.query.swapId, "Swap");
    const partnerId = String(req.params.partnerId);
    await conversation(swapId, actor(req), partnerId);
    res.json(
      await db.message.findMany({
        where: {
          swapId,
          OR: [
            { senderId: actor(req), receiverId: partnerId },
            { senderId: partnerId, receiverId: actor(req) },
          ],
        },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      }),
    );
  });
  router.post("/conversation/:partnerId/receipt", async (req, res) => {
    onlyKeys(req.body, ["swapId", "throughMessageId", "seen", "coincidentMessageIds"]);
    const swapId = text(req.body.swapId, "Swap");
    const receiverId = actor(req);
    const senderId = String(req.params.partnerId);
    const throughMessageId = text(req.body.throughMessageId, "Message");
    const { seen, coincidentMessageIds } = req.body;
    if (typeof seen !== "boolean") throw new HttpError(422, "Choose a delivery or seen acknowledgement.");
    if (coincidentMessageIds !== undefined && (!seen || !Array.isArray(coincidentMessageIds) ||
        coincidentMessageIds.length > 100 || !coincidentMessageIds.every(id =>
          typeof id === "string" && id.length > 0 && id.length <= 191)))
      throw new HttpError(422, "Invalid message acknowledgement selection.");
    await transaction(db, async tx => {
      await lockLiveStudent(tx, receiverId);
      await conversation(swapId, receiverId, senderId, tx);
      const anchor = await tx.message.findFirst({
        where: { id: throughMessageId, swapId, senderId, receiverId },
        select: { id: true, createdAt: true },
      });
      if (!anchor) throw new HttpError(404, "Message unavailable for acknowledgement.");

      // The current client names the messages it received with the anchor's
      // timestamp. An unseen message can otherwise sort before a random UUID
      // created in the same millisecond.
      const matchingTime = coincidentMessageIds === undefined ? Prisma.sql`m.id <= ${anchor.id}` :
        Prisma.sql`m.id IN (${Prisma.join([...new Set<string>([anchor.id, ...coincidentMessageIds])])})`;
      const throughAnchor = Prisma.sql`(m.createdAt < ${anchor.createdAt} OR (m.createdAt = ${anchor.createdAt} AND ${matchingTime}))`;
      if (seen) {
        // A first seen receipt supersedes a prior manual unread setting. A
        // duplicate receipt must not undo a later explicit Mark as unread.
        await tx.$executeRaw`
          UPDATE NotificationState n INNER JOIN Message m
            ON n.eventId = CONCAT('message:', m.id)
          SET n.readAt = COALESCE(n.readAt, UTC_TIMESTAMP(3))
          WHERE n.userId = ${receiverId} AND n.dismissedAt IS NULL
            AND m.swapId = ${swapId} AND m.receiverId = ${receiverId} AND m.senderId = ${senderId}
            AND m.seenAt IS NULL AND ${throughAnchor}`;
      }

      // MySQL records the first acknowledgement and preserves it across retries.
      await tx.$executeRaw`
        UPDATE Message m
        SET deliveredAt = COALESCE(deliveredAt, UTC_TIMESTAMP(3)),
            seenAt = CASE WHEN ${seen} THEN COALESCE(seenAt, GREATEST(UTC_TIMESTAMP(3), deliveredAt)) ELSE seenAt END
        WHERE swapId = ${swapId} AND receiverId = ${receiverId} AND senderId = ${senderId}
          AND ${throughAnchor}
          AND (deliveredAt IS NULL OR (${seen} AND seenAt IS NULL))`;
    });
    res.status(204).end();
  });
  return router;
}
