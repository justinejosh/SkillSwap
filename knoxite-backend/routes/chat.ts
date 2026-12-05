import express from "express";
import { PrismaClient } from "@prisma/client";
import { actor } from "../middleware/authMiddleware";
import { HttpError, onlyKeys, text } from "../lib/http";
import { assertParticipant } from "./swaps";
import { validateChatContent } from "../services/chatContent";
import { clientSubmissionId, createOnce } from "../services/clientSubmission";
export function chatRouter(db: PrismaClient) {
  const router = express.Router();
  async function conversation(
    swapId: string,
    userId: string,
    partnerId: string,
  ) {
    const swap = await db.swap.findUnique({ where: { id: swapId } });
    if (!swap) throw new HttpError(404, "Swap not found.");
    assertParticipant(swap, userId);
    if (
      partnerId !==
      (swap.requesterId === userId ? swap.receiverId : swap.requesterId)
    )
      throw new HttpError(422, "Invalid conversation partner.");
    return swap;
  }
  router.post("/send", async (req, res) => {
    onlyKeys(req.body, ["swapId", "receiverId", "content", "submissionId"]);
    const swapId = text(req.body.swapId, "Swap");
    const receiverId = text(req.body.receiverId, "Receiver");
    const swap = await conversation(swapId, actor(req), receiverId);
    if (!["PENDING_AGREEMENT", "CONFIRMED"].includes(swap.status))
      throw new HttpError(
        409,
        "This conversation is read-only because the exchange has ended.",
      );
    const id = clientSubmissionId(req.body.submissionId);
    const senderId = actor(req);
    const content = validateChatContent(req.body.content);
    const message = await createOnce(id,
      () => db.message.create({ data: { id, swapId, senderId, receiverId, content } }),
      async id => {
        const saved = await db.message.findUnique({ where: { id } });
        return saved?.senderId === senderId && saved.receiverId === receiverId && saved.swapId === swapId && saved.content === content ? saved : null;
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
    onlyKeys(req.body, ["swapId", "throughMessageId", "seen"]);
    const swapId = text(req.body.swapId, "Swap");
    const receiverId = actor(req);
    const senderId = String(req.params.partnerId);
    const throughMessageId = text(req.body.throughMessageId, "Message");
    const { seen } = req.body;
    if (typeof seen !== "boolean") throw new HttpError(422, "Choose a delivery or seen acknowledgement.");
    await conversation(swapId, receiverId, senderId);
    const anchor = await db.message.findFirst({
      where: { id: throughMessageId, swapId, senderId, receiverId },
      select: { id: true, createdAt: true },
    });
    if (!anchor) throw new HttpError(404, "Message unavailable for acknowledgement.");

    // MySQL records the first acknowledgement and preserves it across retries.
    await db.$executeRaw`
      UPDATE Message
      SET deliveredAt = COALESCE(deliveredAt, UTC_TIMESTAMP(3)),
          seenAt = CASE WHEN ${seen} THEN COALESCE(seenAt, GREATEST(UTC_TIMESTAMP(3), deliveredAt)) ELSE seenAt END
      WHERE swapId = ${swapId} AND receiverId = ${receiverId} AND senderId = ${senderId}
        AND (createdAt < ${anchor.createdAt} OR (createdAt = ${anchor.createdAt} AND id <= ${anchor.id}))
        AND (deliveredAt IS NULL OR (${seen} AND seenAt IS NULL))`;
    res.status(204).end();
  });
  return router;
}
