import { normalizePersonalName, personalNameError } from "../lib/personalName";
import { assertIdentityNotRestricted, lockLiveStudent } from "../services/deletedAccounts";
import express, { Request } from "express";
import { requireRegistrationConsent, recordRegistrationConsent } from "../services/registrationConsent";
import { GoogleAuthChallenge, Prisma, PrismaClient } from "@prisma/client";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import bcrypt from "bcrypt";
import { AppConfig, studentEmailAllowed, pilotAccountAllowed } from "../lib/config";
import { HttpError, onlyKeys, text } from "../lib/http";
import {
  actor,
  authentication,
  requireStudent,
} from "../middleware/authMiddleware";
import {
  eligibleGoogleIdentity,
  GoogleVerifier,
} from "../services/googleIdentity";
import { issueSession, verifiedIdentityLogin } from "../services/authSessions";
import { validateAcademicSelection } from "../services/academics";
import { authAttemptLimit, authWorkQueue, fieldKey, minute } from "../lib/authLimits";

const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const random = () => randomBytes(32).toString("base64url");
type GooglePurpose = "LOGIN" | "LINK" | "PHOTO";
const collision = (linkRequired = false) =>
  new HttpError(
    409,
    "This identity or email already belongs to a Knoxite account. Sign in using your existing method, then link Google in Account security. Use account recovery if needed.",
    linkRequired ? { code: "GOOGLE_ACCOUNT_LINK_REQUIRED" } : undefined,
  );
const invalid = () =>
  new HttpError(
    422,
    "Google sign-in expired or was already used. Start again.",
  );
function sameHash(a: string, b: string) {
  return (
    a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))
  );
}
function matchesNonce(nonce: unknown, saved: GoogleAuthChallenge) {
  return typeof nonce === "string" && /^[A-Za-z0-9_-]{43}$/.test(nonce) &&
    sameHash(saved.nonceHash, digest(nonce));
}

export function googleRouter(
  db: PrismaClient,
  config: AppConfig,
  verify: GoogleVerifier,
  work = authWorkQueue(),
) {
  const router = express.Router();
  const auth = authentication(db, config);
  const transact = <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) =>
    db.$transaction(fn, {
      isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
      timeout: 15000,
    });
  router.get("/providers", (_req, res) =>
    res.json({
      google: {
        enabled: config.google.enabled,
        ...(config.google.enabled ? { clientId: config.google.clientId } : {}),
      },
    }),
  );
  // Works against the old schema while Google is disabled: no new-table query.
  router.get("/methods", auth, async (req, res) => {
    const user = await db.user.findUniqueOrThrow({
      where: { id: actor(req) },
      select: { passwordHash: true, email: true, role: true },
    });
    const identity =
      config.google.enabled && user.role === "USER"
        ? await db.externalIdentity.findUnique({
            where: {
              userId_provider: { userId: actor(req), provider: "GOOGLE" },
            },
            select: { id: true },
          })
        : null;
    res.json({
      hasPassword: !!user.passwordHash,
      email: user.email,
      googleEnabled: config.google.enabled && user.role === "USER",
      googleLinked: config.google.enabled ? !!identity : null,
    });
  });
  router.use(
    "/google",
    (req, _res, next) => {
      if (!config.google.enabled)
        throw new HttpError(
          503,
          "Google Sign-In is disabled pending institutional and security approval. Use email and password.",
        );
      if (!config.origins.includes(req.get("Origin") || ""))
        throw new HttpError(403, "Unapproved authentication origin.");
      if (!req.is("application/json"))
        throw new HttpError(415, "Use an application/json request.");
      next();
    },
  );
  const anonymous = (network: number, aggregate: number, key: ReturnType<typeof fieldKey>, attempts = 4) =>
    authAttemptLimit({ network, aggregate, window: 10 * minute, identity: { limit: attempts, window: 10 * minute, key } });
  const challengeLimit = anonymous(180, 540, fieldKey("browserProofHash", /^[a-f0-9]{64}$/));
  const loginLimit = anonymous(200, 600, fieldKey("challengeId", /^[A-Za-z0-9_-]+$/));
  const onboardingLimit = anonymous(160, 480, fieldKey("onboardingId", /^[A-Za-z0-9_-]+$/), 6);
  const linkedLimit = () => authAttemptLimit({ network: 160, aggregate: 480, window: 15 * minute,
    identity: { limit: 10, window: 15 * minute, key: actor } });
  let cleanedAt = 0;
  let cleanup: Promise<void> | undefined;
  async function cleanExpiredChallenges() {
    if (Date.now() - cleanedAt < minute) return;
    cleanup ??= db.googleAuthChallenge.deleteMany({ where: { expiresAt: { lt: new Date() } } })
      .then(() => { cleanedAt = Date.now(); })
      .finally(() => { cleanup = undefined; });
    await cleanup;
  }

  async function freshPassword(req: Request) {
    const user = await db.user.findUniqueOrThrow({ where: { id: actor(req) } });
    if (!user.passwordHash)
      throw new HttpError(
        422,
        "Set up your email/password fallback through account recovery before changing linked sign-in methods.",
      );
    if (
      typeof req.body.currentPassword !== "string" ||
      Buffer.byteLength(req.body.currentPassword) > 72 ||
      !(await bcrypt.compare(req.body.currentPassword, user.passwordHash))
    )
      throw new HttpError(403, "Current password is incorrect.");
    return user;
  }
  async function setDefaultGooglePhoto(tx: Prisma.TransactionClient, userId: string, photo?: string) {
    if (!photo) return;
    // A moderator's removal must also survive subsequent automatic sign-ins.
    const removed = await tx.adminAudit.findFirst({
      where: { subjectUserId: userId, action: "REMOVE_PROFILE_PICTURE" },
      select: { id: true },
    });
    if (removed) return;
    const changed = await tx.user.updateMany({
      where: { id: userId, avatarUrl: null },
      data: { avatarUrl: photo },
    });
    if (changed.count) return photo;
  }
  async function challenge(req: Request, purpose: GooglePurpose) {
    const browserProofHash = text(
      req.body.browserProofHash,
      "Browser proof",
      64,
    );
    if (!/^[a-f0-9]{64}$/.test(browserProofHash)) throw invalid();
    const user = purpose === "LINK" ? await freshPassword(req)
      : purpose === "PHOTO" ? await db.user.findUniqueOrThrow({ where: { id: actor(req) } }) : null;
    const nonce = random();
    await cleanExpiredChallenges();
    const createChallenge = (client: Prisma.TransactionClient) => client.googleAuthChallenge.create({
      data: {
        purpose,
        nonceHash: digest(nonce),
        browserProofHash,
        policyVersion: config.google.policyVersion,
        userId: user?.id,
        sessionId: user ? req.sessionId : null,
        tokenVersion: user?.tokenVersion,
        expiresAt: new Date(Date.now() + 5 * 60_000),
      },
    });
    const saved = user ? await transact(async tx => {
      await lockLiveStudent(tx, user.id);
      const current = await tx.user.findUnique({ where: { id: user.id }, select: { passwordHash: true, tokenVersion: true } });
      if (!current || current.passwordHash !== user.passwordHash || current.tokenVersion !== user.tokenVersion) throw invalid();
      return createChallenge(tx);
    }) : await createChallenge(db);
    return { challengeId: saved.id, nonce };
  }
  router.post("/google/challenge", challengeLimit, work(async (req, res) => {
    onlyKeys(req.body, ["browserProofHash"]);
    res.json(await challenge(req, "LOGIN"));
  }));
  router.post(
    "/google/link/challenge",
    auth,
    requireStudent,
    linkedLimit(),
    work(async (req, res) => {
      onlyKeys(req.body, ["browserProofHash", "currentPassword"]);
      res.json(await challenge(req, "LINK"));
    }),
  );
  router.post("/google/photo/challenge", auth, requireStudent, linkedLimit(), work(async (req, res) => {
    onlyKeys(req.body, ["browserProofHash"]);
    const linked = await db.externalIdentity.findUnique({
      where: { userId_provider: { userId: actor(req), provider: "GOOGLE" } },
      select: { id: true },
    });
    if (!linked) throw new HttpError(403, "Connect your institutional Google account first.");
    res.json(await challenge(req, "PHOTO"));
  }));

  function validateChallenge(
    saved: GoogleAuthChallenge | null,
    req: Request,
    purpose: string,
  ) {
    const proof = req.body.browserProof;
    if (
      !saved ||
      saved.purpose !== purpose ||
      saved.usedAt ||
      saved.expiresAt <= new Date() ||
      saved.policyVersion !== config.google.policyVersion ||
      typeof proof !== "string" ||
      !/^[A-Za-z0-9_-]{43}$/.test(proof) ||
      !sameHash(saved.browserProofHash, digest(proof))
    )
      throw invalid();
    if (
      (purpose === "LINK" || purpose === "PHOTO") &&
      (saved.userId !== actor(req) || saved.sessionId !== req.sessionId)
    )
      throw invalid();
    return saved;
  }
  async function consume(tx: Prisma.TransactionClient, id: string) {
    const changed = await tx.googleAuthChallenge.updateMany({
      where: { id, usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    });
    if (changed.count !== 1) throw invalid();
  }
  async function credential(req: Request, purpose: GooglePurpose) {
    onlyKeys(req.body, ["challengeId", "credential", "browserProof", ...(purpose === "PHOTO" ? ["preview"] : [])]);
    const id = text(req.body.challengeId, "Challenge", 100);
    const saved = validateChallenge(
      await db.googleAuthChallenge.findUnique({ where: { id } }),
      req,
      purpose,
    );
    const payload = await verify(
      text(req.body.credential, "Google credential", 16384),
      config.google.clientId,
    );
    const identity = eligibleGoogleIdentity(payload, config);
    const nonce = (payload as typeof payload & { nonce?: string }).nonce;
    if (!matchesNonce(nonce, saved)) throw invalid();
    return { saved, identity };
  }
  router.post("/google/login", loginLimit, work(async (req, res) => {
    const { saved, identity } = await credential(req, "LOGIN");
    const result = await transact(async (tx) => {
      await consume(tx, saved.id);
      const linked = await tx.externalIdentity.findUnique({
        where: {
          provider_subject: { provider: "GOOGLE", subject: identity.subject },
        },
      });
      if (linked) {
        await tx.$queryRaw`SELECT id FROM User WHERE id = ${linked.userId} FOR UPDATE`;
        const currentLink = await tx.externalIdentity.findUnique({
          where: { id: linked.id },
        });
        const user = await tx.user.findUniqueOrThrow({
          where: { id: linked.userId },
        });
        if (
          !currentLink ||
          user.role !== "USER" ||
          user.email.toLowerCase() !== identity.email
        )
          throw new HttpError(
            403,
            "The linked institutional identity changed. Contact the administrator.",
          );
        const session = await verifiedIdentityLogin(
          tx,
          config,
          user,
          req.get("User-Agent") || "Unknown device",
        );
        if ("user" in session && user.avatarUrl === null) {
          const photo = await setDefaultGooglePhoto(tx, user.id, identity.picture);
          if (photo) session.user.avatarUrl = photo;
        }
        await tx.externalIdentity.update({
          where: { id: linked.id },
          data: {
            lastVerifiedAt: new Date(),
            verifiedEmail: identity.email,
            hostedDomain: identity.hostedDomain,
            policyVersion: config.google.policyVersion,
          },
        });
        return session;
      }
      if (
        await tx.user.findUnique({
          where: { email: identity.email },
          select: { id: true },
        })
      )
        throw collision(true);
      const pending = await tx.googleAuthChallenge.create({
        data: {
          purpose: "ONBOARD",
          nonceHash: saved.nonceHash,
          browserProofHash: saved.browserProofHash,
          policyVersion: config.google.policyVersion,
          subject: identity.subject,
          verifiedEmail: identity.email,
          hostedDomain: identity.hostedDomain,
          displayName: identity.name,
          expiresAt: saved.expiresAt,
        },
      });
      return {
        requiresOnboarding: true,
        onboardingId: pending.id,
        email: identity.email,
        name: identity.name,
        ...(identity.picture ? { hasPhoto: true } : {}),
      };
    });
    if ("suspension" in result) { res.status(403).json({ error: "Your account access is suspended.", details: { code: "ACCOUNT_SUSPENDED", suspension: result.suspension } }); return; }
    res.json(result);
  }));
  router.post("/google/onboard", onboardingLimit, work(async (req, res) => {
    onlyKeys(req.body, [
      "onboardingId",
      "browserProof",
      "name",
      "programId",
      "yearLevelId",
      "termsAccepted",
      "noticeVersion",
      "photoCredential",
    ]);
    if (req.body.termsAccepted !== true)
      throw new HttpError(
        422,
        "Accept the Terms of Service and Privacy Policy.",
      );
    const consentVersion = requireRegistrationConsent(req.body.termsAccepted, req.body.noticeVersion, config);
    const id = text(req.body.onboardingId, "Onboarding", 100);
    const name = normalizePersonalName(req.body.name);
    if (!name) throw new HttpError(422, personalNameError);
    const programId = text(req.body.programId, "College program");
    const yearLevelId = text(req.body.yearLevelId, "Year level");
    let verifiedPhoto: { subject: string; email: string; hostedDomain: string; picture: string } | undefined;
    if (req.body.photoCredential !== undefined) {
      const pending = validateChallenge(await db.googleAuthChallenge.findUnique({ where: { id } }), req, "ONBOARD");
      try {
        const payload = await verify(text(req.body.photoCredential, "Google credential", 16384), config.google.clientId);
        const identity = eligibleGoogleIdentity(payload, config);
        if (identity.picture && matchesNonce((payload as typeof payload & { nonce?: string }).nonce, pending))
          verifiedPhoto = { ...identity, picture: identity.picture };
      } catch {
        // The onboarding ticket is already verified. Optional photo retrieval cannot block registration.
      }
    }
    const result = await transact(async (tx) => {
      await tx.$queryRaw`SELECT id FROM GoogleAuthChallenge WHERE id = ${id} FOR UPDATE`;
      const pending = validateChallenge(
        await tx.googleAuthChallenge.findUnique({ where: { id } }),
        req,
        "ONBOARD",
      );
      if (!pending.subject || !pending.verifiedEmail || !pending.hostedDomain)
        throw invalid();
      if (
        !config.google.hostedDomains.includes(pending.hostedDomain) ||
        !studentEmailAllowed(pending.verifiedEmail, config)
      )
        throw invalid();
      if (!pilotAccountAllowed(pending.verifiedEmail, config))
        throw new HttpError(403, "This account is not authorized for the local OAuth pilot.");
      await validateAcademicSelection(tx, programId, yearLevelId);
      await consume(tx, id);
      if (
        (await tx.user.findUnique({
          where: { email: pending.verifiedEmail },
          select: { id: true },
        })) ||
        (await tx.externalIdentity.findUnique({
          where: {
            provider_subject: { provider: "GOOGLE", subject: pending.subject },
          },
        }))
      )
        throw collision();
      const user = await tx.user.create({
        data: {
          name,
          email: pending.verifiedEmail,
          passwordHash: null,
          role: "USER",
          emailVerifiedAt: new Date(),
          programId,
          yearLevelId,
          ...(verifiedPhoto && verifiedPhoto.subject === pending.subject &&
            verifiedPhoto.email === pending.verifiedEmail && verifiedPhoto.hostedDomain === pending.hostedDomain
            ? { avatarUrl: verifiedPhoto.picture } : {}),
        },
      });
      await recordRegistrationConsent(tx, user.id, consentVersion);
      await tx.externalIdentity.create({
        data: {
          provider: "GOOGLE",
          subject: pending.subject,
          userId: user.id,
          verifiedEmail: pending.verifiedEmail,
          hostedDomain: pending.hostedDomain,
          policyVersion: config.google.policyVersion,
        },
      });
      await assertIdentityNotRestricted(tx, config.accountDeletion, { email: user.email, googleSubject: pending.subject });
      return issueSession(
        tx,
        config,
        user,
        req.get("User-Agent") || "Unknown device",
      );
    });
    res.status(201).json(result);
  }));
  router.post("/google/link", auth, requireStudent, linkedLimit(), work(async (req, res) => {
    const { saved, identity } = await credential(req, "LINK");
    await transact(async (tx) => {
      await tx.$queryRaw`SELECT id FROM User WHERE id = ${actor(req)} FOR UPDATE`;
      const user = await tx.user.findUniqueOrThrow({
        where: { id: actor(req) },
      });
      const session = await tx.authSession.findFirst({
        where: {
          id: req.sessionId,
          userId: user.id,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
      });
      if (
        !session ||
        user.role !== "USER" ||
        user.tokenVersion !== saved.tokenVersion ||
        user.isSuspended ||
        !user.emailVerifiedAt ||
        user.email.toLowerCase() !== identity.email
      )
        throw new HttpError(
          403,
          "The authenticated account and institutional Google identity must match. Start again if your account changed.",
        );
      await consume(tx, saved.id);
      if (
        await tx.externalIdentity.findFirst({
          where: {
            OR: [
              { provider: "GOOGLE", subject: identity.subject },
              { provider: "GOOGLE", userId: user.id },
            ],
          },
        })
      )
        throw collision();
      await tx.externalIdentity.create({
        data: {
          provider: "GOOGLE",
          subject: identity.subject,
          userId: user.id,
          verifiedEmail: identity.email,
          hostedDomain: identity.hostedDomain,
          policyVersion: config.google.policyVersion,
        },
      });
      await assertIdentityNotRestricted(tx, config.accountDeletion, { email: user.email, googleSubject: identity.subject });
      if (user.avatarUrl === null) await setDefaultGooglePhoto(tx, user.id, identity.picture);
    });
    res.json({
      message:
        "Google linked to your existing account. Your profile and exchange history are preserved.",
    });
  }));
  router.post("/google/photo", auth, requireStudent, linkedLimit(), work(async (req, res) => {
    if (req.body?.preview !== undefined && typeof req.body.preview !== "boolean") throw invalid();
    const { saved, identity } = await credential(req, "PHOTO");
    const picture = identity.picture;
    if (!picture) throw new HttpError(422, "Your linked Google account did not provide a photo.");
    await transact(async tx => {
      await lockLiveStudent(tx, actor(req));
      const user = await tx.user.findUniqueOrThrow({ where: { id: actor(req) } });
      const [session, linked] = await Promise.all([
        tx.authSession.findFirst({ where: {
          id: req.sessionId, userId: user.id, revokedAt: null, expiresAt: { gt: new Date() },
        }, select: { id: true } }),
        tx.externalIdentity.findUnique({
          where: { userId_provider: { userId: user.id, provider: "GOOGLE" } },
          select: { subject: true },
        }),
      ]);
      if (!session || user.role !== "USER" || user.tokenVersion !== saved.tokenVersion ||
          user.isSuspended || user.activeSuspensionId || !user.emailVerifiedAt ||
          user.email.toLowerCase() !== identity.email || linked?.subject !== identity.subject)
        throw new HttpError(403, "Choose the institutional Google account already linked to Knoxite.");
      await assertIdentityNotRestricted(tx, config.accountDeletion, { email: user.email, googleSubject: identity.subject });
      if (req.body.preview !== true) {
        await consume(tx, saved.id);
        await tx.user.update({ where: { id: user.id }, data: { avatarUrl: picture } });
      }
    });
    res.json({ avatarUrl: picture });
  }));
  router.delete("/google/link", auth, requireStudent, linkedLimit(), work(async (req, res) => {
    onlyKeys(req.body, ["currentPassword"]);
    const verified = await freshPassword(req);
    await transact(async (tx) => {
      await tx.$queryRaw`SELECT id FROM User WHERE id = ${actor(req)} FOR UPDATE`;
      const user = await tx.user.findUniqueOrThrow({
        where: { id: actor(req) },
      });
      const session = await tx.authSession.findFirst({
        where: {
          id: req.sessionId,
          userId: user.id,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
      });
      if (
        !session ||
        user.role !== "USER" ||
        user.passwordHash !== verified.passwordHash ||
        user.tokenVersion !== verified.tokenVersion ||
        !user.emailVerifiedAt ||
        user.isSuspended
      )
        throw invalid();
      await tx.externalIdentity.deleteMany({
        where: { userId: user.id, provider: "GOOGLE" },
      });
      await tx.user.update({
        where: { id: user.id },
        data: { tokenVersion: { increment: 1 } },
      });
      await tx.authSession.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await tx.googleAuthChallenge.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: new Date() },
      });
    });
    res.json({
      message: "Google unlinked. Sign in again using email and password.",
    });
  }));
  return router;
}
