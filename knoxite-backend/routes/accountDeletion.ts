import express from "express";
import bcrypt from "bcrypt";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { AppConfig } from "../lib/config";
import { authAttemptLimit, authWorkQueue, minute } from "../lib/authLimits";
import { HttpError, onlyKeys, text } from "../lib/http";
import { actor, requireStudent } from "../middleware/authMiddleware";
import { deleteStudentAccount } from "../services/accountDeletion";
import { eligibleGoogleIdentity, GoogleVerifier } from "../services/googleIdentity";
import { transaction } from "../lib/transaction";
import { lockLiveStudent } from "../services/deletedAccounts";

const digest = (value: string) => createHash("sha256").update(value).digest("hex");
const sameHash = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const invalid = () => new HttpError(422, "Google reauthentication expired or was used. Try again.");

export function accountDeletionRouter(db: PrismaClient, config: AppConfig, verify: GoogleVerifier, work = authWorkQueue()) {
  const router = express.Router();
  router.use(requireStudent);
  const limit = () => authAttemptLimit({
    network: 160, aggregate: 480, window: 15 * minute, identity: { limit: 5, window: 15 * minute, key: actor },
  });
  router.get("/", async (req, res) => {
    if (!config.accountDeletion?.enabled) { res.json({ enabled: false }); return; }
    const user = await db.user.findUniqueOrThrow({ where: { id: actor(req) }, select: { passwordHash: true } });
    const identity = !user.passwordHash && config.google.enabled
      ? await db.externalIdentity.findUnique({ where: { userId_provider: { userId: actor(req), provider: "GOOGLE" } }, select: { id: true } })
      : null;
    res.json({
      enabled: true, method: user.passwordHash ? "password" : identity ? "google" : "unavailable",
      ...(identity ? { clientId: config.google.clientId } : {}),
    });
  });
  router.use((req, _res, next) => {
    if (!config.accountDeletion?.enabled) throw new HttpError(503, "Account deletion is not available yet.");
    if (!config.origins.includes(req.get("Origin") ?? "")) throw new HttpError(403, "Unapproved authentication origin.");
    if (!req.is("application/json")) throw new HttpError(415, "Use an application/json request.");
    next();
  });
  const confirm = (value: unknown) => {
    if (value !== "DELETE") throw new HttpError(422, "Type DELETE to confirm.");
  };
  const proof = (req: express.Request, passwordHash: string | null) => ({
    userId: actor(req), sessionId: req.sessionId!, tokenVersion: req.sessionTokenVersion!, passwordHash,
  });
  router.post("/", limit(), work(async (req, res) => {
    onlyKeys(req.body, ["currentPassword", "confirmation"]);
    confirm(req.body.confirmation);
    const { passwordHash } = await db.user.findUniqueOrThrow({ where: { id: actor(req) }, select: { passwordHash: true } });
    if (!passwordHash || typeof req.body.currentPassword !== "string" || Buffer.byteLength(req.body.currentPassword) > 72 ||
      !(await bcrypt.compare(req.body.currentPassword, passwordHash)))
      throw new HttpError(403, "Current password is incorrect.");
    await deleteStudentAccount(db, config, proof(req, passwordHash));
    res.status(204).end();
  }));
  router.use("/google", (_req, _res, next) => {
    if (!config.google.enabled) throw new HttpError(503, "Google reauthentication is unavailable.");
    next();
  });
  router.post("/google/challenge", limit(), work(async (req, res) => {
    onlyKeys(req.body, ["browserProofHash"]);
    const browserProofHash = text(req.body.browserProofHash, "Browser proof", 64);
    if (!/^[a-f0-9]{64}$/.test(browserProofHash)) throw invalid();
    const userId = actor(req);
    const nonce = randomBytes(32).toString("base64url");
    const saved = await transaction(db, async tx => {
      await lockLiveStudent(tx, userId);
      const [user, identity, session] = await Promise.all([
        tx.user.findUniqueOrThrow({ where: { id: userId }, select: { tokenVersion: true, passwordHash: true } }),
        tx.externalIdentity.findUnique({ where: { userId_provider: { userId, provider: "GOOGLE" } }, select: { id: true } }),
        tx.authSession.findFirst({ where: { id: req.sessionId!, userId, revokedAt: null, expiresAt: { gt: new Date() } }, select: { id: true } }),
      ]);
      if (user.passwordHash || user.tokenVersion !== req.sessionTokenVersion || !identity || !session) throw invalid();
      await tx.googleAuthChallenge.deleteMany({ where: { purpose: "DELETE", userId, OR: [{ expiresAt: { lte: new Date() } }, { sessionId: session.id }] } });
      return tx.googleAuthChallenge.create({ data: {
        purpose: "DELETE", nonceHash: digest(nonce), browserProofHash, policyVersion: config.google.policyVersion,
        userId, sessionId: session.id, tokenVersion: user.tokenVersion, expiresAt: new Date(Date.now() + 5 * minute),
      }, select: { id: true } });
    });
    res.json({ challengeId: saved.id, nonce });
  }));
  router.post("/google", limit(), work(async (req, res) => {
    onlyKeys(req.body, ["challengeId", "credential", "browserProof", "confirmation"]);
    confirm(req.body.confirmation);
    const id = text(req.body.challengeId, "Challenge", 100);
    const saved = await db.googleAuthChallenge.findUnique({ where: { id } });
    const browserProof = req.body.browserProof;
    if (!saved || saved.purpose !== "DELETE" || saved.usedAt || saved.expiresAt <= new Date() ||
      saved.policyVersion !== config.google.policyVersion || saved.userId !== actor(req) ||
      saved.sessionId !== req.sessionId || saved.tokenVersion !== req.sessionTokenVersion ||
      typeof browserProof !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(browserProof) ||
      !sameHash(saved.browserProofHash, digest(browserProof))) throw invalid();
    const payload = await verify(text(req.body.credential, "Google credential", 16384), config.google.clientId);
    const identity = eligibleGoogleIdentity(payload, config);
    const nonce = (payload as typeof payload & { nonce?: string }).nonce;
    if (typeof nonce !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(nonce) || !sameHash(saved.nonceHash, digest(nonce))) throw invalid();
    const user = await db.user.findUniqueOrThrow({ where: { id: actor(req) }, select: { email: true } });
    if (identity.email !== user.email.toLowerCase()) throw invalid();
    await deleteStudentAccount(db, config, { ...proof(req, null), google: {
      challengeId: id, subject: identity.subject, policyVersion: config.google.policyVersion,
    } });
    res.status(204).end();
  }));
  return router;
}
