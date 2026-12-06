import express from "express";
import { PrismaClient } from "@prisma/client";
import { excludeDeletedAccounts, lockLiveStudent } from "../services/deletedAccounts";
import { transaction } from "../lib/transaction";
import multer from "multer";
import { ReportEvidenceService } from "../services/reportEvidence";
import { EVIDENCE_MAX_BYTES } from "../services/privateEvidenceStorage";
import { actor, requireStudent } from "../middleware/authMiddleware";
import { HttpError, onlyKeys, text } from "../lib/http";
export function reportsRouter(db: PrismaClient, evidence?: ReportEvidenceService) {
  let activeUploads = 0;
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: EVIDENCE_MAX_BYTES, files: 1, fields: 3, parts: 4, fieldSize: 16_000, fieldNameSize: 100 } }).single("evidence");
  const router = express.Router();
  router.get("/capabilities", requireStudent, (_req, res) => { res.json({ imageEvidenceEnabled: !!evidence, maxImageBytes: EVIDENCE_MAX_BYTES, acceptedImageTypes: ["image/jpeg", "image/png", "image/webp"] }); });
  router.get("/", async (req, res) => {
    res.json(
      await db.userReport.findMany({
        where: { reporterId: actor(req) },
        select: {
          id: true,
          reason: true,
          description: true,
          status: true,
          resolution: true,
          createdAt: true,
          target: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
    );
  });
  const withImageUpload = (handler: (req: express.Request, res: express.Response) => Promise<void>): express.RequestHandler =>
    async (req, res) => {
      if (!req.is("multipart/form-data")) { await handler(req, res); return; }
      if (!evidence) throw new HttpError(503, "Image attachments are not available yet. Remove the image to submit a text-only report.");
      if (activeUploads >= 2) throw new HttpError(429, "Image uploads are busy. Keep your image selected and retry shortly.");
      activeUploads++;
      try {
        req.setTimeout(30_000, () => req.destroy());
        await new Promise<void>((resolve, reject) => {
          const aborted = () => reject(new HttpError(400, "Image upload interrupted."));
          req.once("aborted", aborted);
          upload(req, res, error => {
            req.off("aborted", aborted);
            if (!error) resolve();
            else if (error.code === "LIMIT_FILE_SIZE") reject(new HttpError(413, "Choose one image no larger than 5 MiB."));
            else reject(new HttpError(422, "Send one JPG, PNG or WebP image and the report fields only."));
          });
        });
        await handler(req, res);
      } finally { activeUploads--; }
    };
  router.post("/:id/evidence", requireStudent, withImageUpload(async (req, res) => {
    if (!req.file || !evidence) throw new HttpError(422, "Choose an image to attach to your safety report.");
    onlyKeys(req.body, []);
    await evidence.attachToSafetyReport(text(req.params.id, "Report"), actor(req), req.file);
    res.status(201).json({ attached: true });
  }));
  router.post("/", requireStudent, withImageUpload(async (req, res) => {
    onlyKeys(req.body, ["targetId", "reason", "description"]);
    const targetId = text(req.body.targetId, "Student ID");
    const reason = text(req.body.reason, "Reason", 50);
    if (
      !["NO_SHOW", "HARASSMENT", "MISREPRESENTATION", "PROFILE_PICTURE", "OTHER"].includes(reason)
    )
      throw new HttpError(422, "Choose a supported report reason.");
    if (targetId === actor(req))
      throw new HttpError(422, "You cannot report yourself.");
    const target = await db.user.findFirst({
        where: { id: targetId, role: "USER", ...excludeDeletedAccounts },
        select: { id: true },
      });
    if (!target)
      throw new HttpError(404, "Student not found.");
    // MySQL IDs can compare case-insensitively. Compare resolved identities,
    // not just the request spelling, before recording a peer report.
    if (target.id === actor(req))
      throw new HttpError(422, "You cannot report yourself.");
    const data = { reporterId: actor(req), targetId: target.id, reason, description: text(req.body.description, "Description", 4000) };
    const saved = req.file && evidence
      ? await evidence.submit(data, req.file)
      : await transaction(db, async tx => {
        for (const id of [data.reporterId, data.targetId].sort()) await lockLiveStudent(tx, id);
        return tx.userReport.create({ data, select: { id: true, status: true } });
      });
    res.status(201).json(saved);
  }));
  return router;
}
