import express from "express";
import { AssessmentAccess } from "../services/assessmentService";
import { PrismaClient } from "@prisma/client";
import { actor, requireStudent } from "../middleware/authMiddleware";
import { HttpError, onlyKeys } from "../lib/http";
import {
  assessmentAvailability,
  publishedReviewedVersion,
  startAssessment,
  submitAssessment,
  viewAssessment,
} from "../services/assessmentService";
export function assessmentsRouter(db: PrismaClient, access: AssessmentAccess = {}) {
  const router = express.Router();
  router.use(requireStudent);
  router.get("/availability", async (_req, res) => {
    const skills = await db.skill.findMany({
      where: { assessmentBanks: { some: { level: "BASIC", versions: { some: publishedReviewedVersion } } } },
      select: { id: true, name: true, category: true },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    });
    res.json({ skills });
  });
  router.get("/offerings/:id", async (req, res) => {
    res.json(
      await assessmentAvailability(db, String(req.params.id), actor(req), access),
    );
  });
  router.post("/offerings/:id/attempts", async (req, res) => {
    onlyKeys(req.body, ["level"]);
    if (req.body.level !== "BASIC" && req.body.level !== "ADVANCED")
      throw new HttpError(422, "Choose BASIC or ADVANCED.");
    res
      .status(201)
      .json(
        await startAssessment(
          db,
          String(req.params.id),
          actor(req),
          req.body.level,
          access,
        ),
      );
  });
  router.get("/attempts/:id", async (req, res) => {
    res.json(await viewAssessment(db, String(req.params.id), actor(req), access));
  });
  router.post("/attempts/:id/submit", async (req, res) => {
    onlyKeys(req.body, ["answers"]);
    res.json(
      await submitAssessment(
        db,
        String(req.params.id),
        actor(req),
        req.body.answers,
        access,
      ),
    );
  });
  return router;
}
