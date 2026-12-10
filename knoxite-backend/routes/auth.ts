import { normalizePersonalName, personalNameError } from "../lib/personalName";
import { confirmStudentPresence, presenceAvailable } from "../services/studentPresence";
import {
  academicOptions,
  validateAcademicSelection,
} from "../services/academics";
import { PrismaClient } from "@prisma/client";
import express from "express";
import { registrationPolicy, requireRegistrationConsent, recordRegistrationConsent } from "../services/registrationConsent";
import { assertIdentityNotRestricted, isDeletedAccountEmail, lockLiveStudent } from "../services/deletedAccounts";
import bcrypt from "bcrypt";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { AppConfig, studentEmailAllowed, pilotAccountAllowed } from "../lib/config";
import { HttpError, onlyKeys, text } from "../lib/http";
import { actor, authentication, requireAdmin, requireStudent } from "../middleware/authMiddleware";
import { VerificationMailer } from "../services/email";
import { verifiedIdentityLogin, assertAccountAllowed } from "../services/authSessions";
import { reconcileStudentSuspension, reconcileSuspensionById } from "../services/studentSuspensions";
import { loginThrottle } from "../lib/loginThrottle";
import { authAttemptLimit, authWorkQueue, emailKey, fieldKey, minute } from "../lib/authLimits";
import { lastInteraction, sessionDeadlines, SESSION_POLICY, timeoutsEnabled } from "../services/sessionPolicy";
import { isAdminAlias, isInternalAdministrator } from "../lib/adminLogin";
import { adminRecoveryContact } from "../services/adminRecovery";
import { password } from "../lib/passwordPolicy";

function emailAddress(value: unknown): string {
  const email = text(value, "Email", 191).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    throw new HttpError(422, "Enter a valid email address.");
  return email;
}
function opaqueToken(value: unknown): string {
  // All issued tokens are 32 random bytes encoded as 43 base64url characters.
  // Reject altered or prefixed links before looking up any token.
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(value))
    throw new HttpError(
      422,
      "This account link is invalid. Request a new link.",
    );
  return value;
}
export function authRouter(
  db: PrismaClient,
  config: AppConfig,
  mailer: VerificationMailer,
  work = authWorkQueue(),
) {
  const router = express.Router();
  const auth = authentication(db, config);
  const passwordFailures = loginThrottle();
  const mail = () => authAttemptLimit({ network: 180, aggregate: 540, window: 15 * minute,
    identity: { limit: 3, window: 30 * minute, key: emailKey } });
  const linkToken = fieldKey("token", /^[A-Za-z0-9_-]{43}$/);
  const redemption = (network: number, aggregate: number) => authAttemptLimit({ network, aggregate, window: 10 * minute,
    identity: { limit: 5, window: 10 * minute, key: linkToken } });
  router.get("/academic-options", async (_req, res) => {
    res.json({ ...await academicOptions(db), registrationPolicy: registrationPolicy(config) });
  });
  const emailDeliveryAvailable = () => mailer.isConfigured?.() ?? true;
  function requireDelivery() {
    if (!emailDeliveryAvailable())
      throw new HttpError(
        503,
        "Email delivery is not configured. Verification and emailed password recovery are unavailable. Contact the Knoxite administrator.",
      );
  }
  router.get("/recovery-options", (_req, res) => {
    res.json({ emailDeliveryAvailable: emailDeliveryAvailable() });
  });
  // A keyed, purpose-separated hash safely reuses the expiring one-use store.
  // A recovery token (or prefixed token) cannot become a verification preimage,
  // even for a verification consumer from an older deployment revision.
  // Existing verification hashes and links retain their previous format.
  const resetTokenHash = (token: string) =>
    createHmac("sha256", config.jwtSecret)
      .update(`knoxite:password-reset:v1:${token}`)
      .digest("hex");
  const adminContactTokenHash = (token: string) =>
    createHmac("sha256", config.jwtSecret).update(`knoxite:admin-contact:v1:${token}`).digest("hex");
  const recoverable = (user: {
    isSuspended: boolean;
    role: string;
    email: string;
  }) =>
    !user.isSuspended &&
    (user.role === "ADMIN" || studentEmailAllowed(user.email, config));
  async function saveMailToken(user: { id: string; email: string }, tokenHash: string, expiresAt: Date) {
    return db.$transaction(async tx => {
      const [current] = await tx.$queryRaw<Array<{ email: string }>>`SELECT email FROM User WHERE id = ${user.id} FOR UPDATE`;
      if (!current || current.email !== user.email || isDeletedAccountEmail(current.email)) return null;
      return tx.emailVerificationToken.create({ data: { userId: user.id, tokenHash, expiresAt } });
    });
  }
  async function sendVerification(user: { id: string; email: string }) {
    if (isAdminAlias(user.email)) return false;
    const token = randomBytes(32).toString("base64url");
    const saved = await saveMailToken(user, createHash("sha256").update(token).digest("hex"), new Date(Date.now() + 30 * 60_000));
    if (!saved) return false;
    try {
      await mailer(
        user.email,
        `${config.publicAppUrl}/verify-email#token=${token}`,
      );
    } catch {
      await db.emailVerificationToken.updateMany({
        where: { id: saved.id },
        data: { usedAt: new Date() },
      });
      return false;
    }
    return true;
  }
  async function deliverPasswordLink(email: string, token: string, tokenId: string) {
    try {
      await mailer(email, `${config.publicAppUrl}/reset-password#token=${token}`, "password-reset");
      return true;
    } catch {
      await db.emailVerificationToken.updateMany({ where: { id: tokenId }, data: { usedAt: new Date() } });
      return false;
    }
  }
  router.post("/register", authAttemptLimit({ network: 160, aggregate: 480, window: 15 * minute, identity: { limit: 3, window: 60 * minute, key: emailKey } }), work(async (req, res) => {
    onlyKeys(req.body, [
      "name",
      "email",
      "password",
      "confirmPassword",
      "programId",
      "yearLevelId",
      "termsAccepted",
      "noticeVersion",
    ]);
    const consentVersion = requireRegistrationConsent(req.body.termsAccepted, req.body.noticeVersion, config);
    const name = normalizePersonalName(req.body.name);
    if (!name) throw new HttpError(422, personalNameError);
    const email = emailAddress(req.body.email);
    const programId = text(req.body.programId, "College program");
    const yearLevelId = text(req.body.yearLevelId, "Year level");
    if (!config.institutionDomains.length)
      throw new HttpError(
        503,
        "Institutional registration is awaiting the official email-domain configuration.",
      );
    if (!studentEmailAllowed(email, config))
      throw new HttpError(
        422,
        config.institutionDomains.includes("student.fatima.edu.ph")
          ? "Use your university-issued email in the confirmed initials/surname/four-digit Laguna format. Contact the administrator for an eligibility review if your issued address differs."
          : "Use your OLFU Santa Rosa institutional email with the configured campus identifier before @.",
      );
    if (!pilotAccountAllowed(email, config))
      throw new HttpError(403, "This account is not authorized for the local OAuth pilot.");
    const registrationPassword = password(req.body.password, req.body.confirmPassword);
    await validateAcademicSelection(db, programId, yearLevelId);
    if (await db.user.findUnique({ where: { email }, select: { id: true } }))
      throw new HttpError(
        409,
        "This email is registered. Sign in or request email verification.",
      );
    const passwordHash = await bcrypt.hash(registrationPassword, 12);
    const user = await db.$transaction(async tx => {
      const saved = await tx.user.create({
      data: { name, email, passwordHash, programId, yearLevelId },
      select: { id: true, email: true },
      });
      await assertIdentityNotRestricted(tx, config.accountDeletion, { email });
      await recordRegistrationConsent(tx, saved.id, consentVersion);
      return saved;
    });
    const verificationSent = await sendVerification(user);
    res.status(201).json({
      message: verificationSent
        ? "Account created. Verify your institutional email before signing in."
        : "Account created, but verification delivery is unavailable. Request verification again when delivery is restored.",
      verificationSent,
    });
  }));
  router.post("/request-verification", mail(), work(async (req, res) => {
    onlyKeys(req.body, ["email"]);
    const email = emailAddress(req.body.email);
    requireDelivery();
    let user = await db.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        emailVerifiedAt: true,
        isSuspended: true,
        activeSuspensionId: true,
        role: true,
      },
    });
    if (user?.activeSuspensionId) user = await reconcileSuspensionById(db, user.id);
    if (
      user &&
      !user.emailVerifiedAt &&
      !user.isSuspended &&
      (user.role === "ADMIN" || studentEmailAllowed(user.email, config))
    ) {
      await sendVerification(user);
    }
    res.status(202).json({
      message:
        "If an eligible account exists and email delivery is available, a verification message will be sent.",
    });
  }));
  router.post("/request-password-reset", mail(), work(async (req, res) => {
    onlyKeys(req.body, ["email"]);
    const email = emailAddress(req.body.email);
    requireDelivery();
    let user = await db.user.findUnique({
      where: { email },
      select: { id: true, email: true, role: true, isSuspended: true, activeSuspensionId: true },
    });
    if (user?.activeSuspensionId) user = await reconcileSuspensionById(db, user.id);
    const destination = user && isAdminAlias(user.email)
      ? isInternalAdministrator(user) && (await adminRecoveryContact(db, user.id))
      : user ? { email: user.email, verifiedAt: true } : undefined;
    if (user && recoverable(user) && destination && destination.verifiedAt) {
      const token = randomBytes(32).toString("base64url");
      const saved = await saveMailToken(user, resetTokenHash(token), new Date(Date.now() + 15 * 60_000));
      // Keep the public response identical even when delivery fails.
      if (saved) await deliverPasswordLink(destination.email, token, saved.id);
    }
    res
      .status(202)
      .json({
        message:
          "If an eligible account exists, a password reset link will be sent. The link expires after 15 minutes. If no message arrives, contact the Knoxite administrator.",
      });
  }));
  router.get("/admin-recovery", auth, requireAdmin, async (req, res) => {
    const user = await db.user.findUniqueOrThrow({ where: { id: actor(req) }, select: { email: true, role: true } });
    if (!isInternalAdministrator(user)) { res.json({ status: "legacy" }); return; }
    const contact = await adminRecoveryContact(db, actor(req));
    res.json({ status: contact?.verifiedAt ? "verified" : contact ? "pending" : "unavailable" });
  });
  router.post("/admin-recovery/verify-request", auth, requireAdmin,
    authAttemptLimit({ network: 90, aggregate: 270, window: 15 * minute,
      identity: { limit: 3, window: 30 * minute, key: actor } }), work(async (req, res) => {
      onlyKeys(req.body, ["currentPassword"]);
      requireDelivery();
      const id = actor(req);
      const user = await db.user.findUniqueOrThrow({ where: { id },
        select: { id: true, email: true, role: true, passwordHash: true, tokenVersion: true } });
      const current = req.body.currentPassword;
      if (!isInternalAdministrator(user) || !user.passwordHash || typeof current !== "string" ||
          Buffer.byteLength(current, "utf8") > 72 || !await bcrypt.compare(current, user.passwordHash))
        throw new HttpError(403, "Current password is incorrect or recovery setup is unavailable.");
      const contact = await adminRecoveryContact(db, id);
      if (!contact || contact.verifiedAt) throw new HttpError(409, "No recovery contact is awaiting verification.");
      const token = randomBytes(32).toString("base64url");
      const saved = await db.$transaction(async tx => {
        await tx.$queryRaw`SELECT id FROM User WHERE id = ${id} FOR UPDATE`;
        const latest = await tx.user.findUniqueOrThrow({ where: { id }, select: {
          email: true, role: true, isSuspended: true, activeSuspensionId: true, tokenVersion: true,
        } });
        const session = req.sessionId && await tx.authSession.findFirst({ where: {
          id: req.sessionId, userId: id, revokedAt: null, expiresAt: { gt: new Date() },
        }, select: { id: true } });
        if (!session || !isInternalAdministrator(latest) || latest.isSuspended || latest.activeSuspensionId ||
            latest.tokenVersion !== req.sessionTokenVersion)
          throw new HttpError(401, "Sign in again to verify your recovery contact.");
        const latestContact = await adminRecoveryContact(tx, id);
        if (!latestContact || latestContact.email !== contact.email || latestContact.verifiedAt)
          throw new HttpError(409, "No recovery contact is awaiting verification.");
        return tx.emailVerificationToken.create({ data: {
          userId: id, tokenHash: adminContactTokenHash(token), expiresAt: new Date(Date.now() + 30 * minute),
        }, select: { id: true } });
      });
      try { await mailer(contact.email, `${config.publicAppUrl}/verify-email#token=${token}`); }
      catch {
        await db.emailVerificationToken.updateMany({ where: { id: saved.id }, data: { usedAt: new Date() } });
        throw new HttpError(503, "The verification link could not be sent. Try again later.");
      }
      res.status(202).json({ message: "Verification link sent to the recovery address on file." });
    }));
  router.post("/request-password-setup", auth, requireStudent,
    authAttemptLimit({ network: 180, aggregate: 540, window: 15 * minute,
      identity: { limit: 3, window: 30 * minute, key: actor } }), work(async (req, res) => {
      onlyKeys(req.body, []);
      requireDelivery();
      const id = actor(req);
      const sessionId = req.sessionId;
      if (!sessionId) throw new HttpError(401, "Sign in again before requesting a setup link.");
      const token = randomBytes(32).toString("base64url");
      const setup = await db.$transaction(async tx => {
        await lockLiveStudent(tx, id);
        const user = await tx.user.findUniqueOrThrow({ where: { id }, select: {
          email: true, role: true, emailVerifiedAt: true, passwordHash: true,
          isSuspended: true, activeSuspensionId: true, tokenVersion: true,
        } });
        if (user.role !== "USER" || !user.emailVerifiedAt || !recoverable(user) || user.activeSuspensionId)
          throw new HttpError(403, "This account is not eligible for password setup.");
        const session = await tx.authSession.findFirst({ where: {
          id: sessionId, userId: id, revokedAt: null, expiresAt: { gt: new Date() },
        }, select: { id: true } });
        if (!session || user.tokenVersion !== req.sessionTokenVersion)
          throw new HttpError(401, "Sign in again before requesting a setup link.");
        if (user.passwordHash) throw new HttpError(409, "A Knoxite password is already set up. Refresh your sign-in methods.");
        const saved = await tx.emailVerificationToken.create({ data: {
          userId: id, tokenHash: resetTokenHash(token), expiresAt: new Date(Date.now() + 15 * minute),
        }, select: { id: true } });
        return { email: user.email, tokenId: saved.id };
      });
      if (!await deliverPasswordLink(setup.email, token, setup.tokenId))
        throw new HttpError(503, "The email provider could not send the password setup link. Try again later.");
      res.status(202).json({ message: "Your password setup link was sent for delivery to your institutional email. It expires in 15 minutes." });
    }));
  router.post("/reset-password", redemption(150, 450), work(async (req, res) => {
    onlyKeys(req.body, ["token", "newPassword", "confirmPassword"]);
    const tokenHash = resetTokenHash(opaqueToken(req.body.token));
    const newPassword = password(req.body.newPassword, req.body.confirmPassword);
    const saved = await db.emailVerificationToken.findUnique({
      where: { tokenHash },
    });
    const invalid = () =>
      new HttpError(
        422,
        "Password reset link is invalid or expired. Request a new link.",
      );
    if (!saved || saved.usedAt || saved.expiresAt <= new Date())
      throw invalid();
    const passwordHash = await bcrypt.hash(newPassword, 12);
    await db.$transaction(async (tx) => {
      // Serialize resets for the same account, including different valid links.
      await tx.$queryRaw`SELECT id FROM User WHERE id = ${saved.userId} FOR UPDATE`;
      let user = await tx.user.findUnique({
        where: { id: saved.userId },
        select: { id: true, email: true, role: true, isSuspended: true, activeSuspensionId: true, tokenVersion: true },
      });
      if (user) user = await reconcileStudentSuspension(tx, user);
      if (!user || !recoverable(user) || (isAdminAlias(user.email) &&
        (!isInternalAdministrator(user) || !(await adminRecoveryContact(tx, user.id))?.verifiedAt))) throw invalid();
      const consumed = await tx.emailVerificationToken.updateMany({
        where: { id: saved.id, usedAt: null, expiresAt: { gt: new Date() } },
        data: { usedAt: new Date() },
      });
      if (consumed.count !== 1) throw invalid();
      await tx.user.update({
        where: { id: saved.userId },
        data: { passwordHash, tokenVersion: { increment: 1 } },
      });
      await tx.authSession.updateMany({
        where: { userId: saved.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await tx.emailVerificationToken.updateMany({
        where: { userId: saved.userId, usedAt: null },
        data: { usedAt: new Date() },
      });
    });
    res.json({
      message:
        "Password reset. Sign in with your new password. Institutional email verification is still required for unverified accounts.",
    });
  }));
  router.post("/verify-email", redemption(240, 720), work(async (req, res) => {
    onlyKeys(req.body, ["token"]);
    const rawToken = opaqueToken(req.body.token);
    const tokenHash = createHash("sha256")
      .update(rawToken)
      .digest("hex");
    const adminToken = await db.$transaction(async (tx) => {
      const verification = await tx.emailVerificationToken.findUnique({ where: { tokenHash } });
      const contactVerification = !verification && await tx.emailVerificationToken.findUnique({
        where: { tokenHash: adminContactTokenHash(rawToken) },
      });
      const token = verification || contactVerification;
      if (!token || token.usedAt || token.expiresAt <= new Date())
        throw new HttpError(422, "Verification link is invalid or expired.");
      await tx.$queryRaw`SELECT id FROM User WHERE id = ${token.userId} FOR UPDATE`;
      const user = await tx.user.findUniqueOrThrow({ where: { id: token.userId }, select: {
        email: true, role: true, isSuspended: true, activeSuspensionId: true,
      } });
      if (contactVerification ? !isInternalAdministrator(user) || user.isSuspended || user.activeSuspensionId : isAdminAlias(user.email))
        throw new HttpError(422, "Verification link is invalid or expired.");
      const consumed = await tx.emailVerificationToken.updateMany({
        where: { id: token.id, usedAt: null, expiresAt: { gt: new Date() } },
        data: { usedAt: new Date() },
      });
      if (consumed.count !== 1)
        throw new HttpError(409, "Verification link has already been used.");
      if (contactVerification) {
        const updated = await tx.$executeRaw`UPDATE AdminRecoveryContact SET verifiedAt = NOW(3) WHERE userId = ${token.userId} AND verifiedAt IS NULL`;
        if (updated !== 1) throw new HttpError(422, "Verification link is invalid or expired.");
        return true;
      }
      await tx.user.update({
        where: { id: token.userId },
        data: { emailVerifiedAt: new Date() },
      });
    });
    res.json({ message: adminToken ? "Administrator recovery contact verified." : "Email verified. You can now sign in." });
  }));
  router.post("/login", authAttemptLimit({ network: 300, aggregate: 900, window: 5 * minute }), work(async (req, res) => {
    passwordFailures(req, res, () => {});
    onlyKeys(req.body, ["email", "password"]);
    const email = emailAddress(req.body.email);
    if (
      typeof req.body.password !== "string" ||
      Buffer.byteLength(req.body.password) > 72
    )
      throw new HttpError(422, "Invalid password input.");
    const user = await db.user.findUnique({ where: { email } });
    if (
      !user?.passwordHash ||
      !(await bcrypt.compare(req.body.password, user.passwordHash))
    )
      throw new HttpError(401, "Invalid email or password.");
    const result = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM User WHERE id = ${user.id} FOR UPDATE`;
      const current = await tx.user.findUniqueOrThrow({
        where: { id: user.id },
      });
      if (current.passwordHash !== user.passwordHash)
        throw new HttpError(401, "Credentials changed. Please sign in again.");
      return verifiedIdentityLogin(
        tx,
        config,
        current,
        req.get("User-Agent") || "Unknown device",
      );
    });
    if ("suspension" in result) { res.status(403).json({ error: "Your account access is suspended.", details: { code: "ACCOUNT_SUSPENDED", suspension: result.suspension } }); return; }
    res.json(result);
  }));
  router.get("/session-status", auth, async (req, res) => {
    const studentPresence = req.userRole === "USER" && await presenceAvailable(db);
    res.setHeader("Cache-Control", "private, no-store");
    res.json({ ...(req.sessionTiming ?? { enabled: false }), ...(studentPresence ? { studentPresence } : {}) });
  });
  router.post("/student-presence", auth, requireStudent, async (req, res) => {
    if (!config.origins.includes(req.get("Origin") || ""))
      throw new HttpError(403, "Use the configured Knoxite application.");
    onlyKeys(req.body, []);
    if (!await presenceAvailable(db)) throw new HttpError(503, "Student activity is unavailable.");
    await confirmStudentPresence(db, config, actor(req), req.sessionId!, req.sessionTokenVersion!);
    res.status(204).end();
  });
  router.post("/session-activity", auth, async (req, res) => {
    if (!timeoutsEnabled(config)) throw new HttpError(404, "Session activity is not enabled.");
    if (!config.origins.includes(req.get("Origin") || ""))
      throw new HttpError(403, "Use the configured Knoxite application.");
    onlyKeys(req.body, ["interaction"]);
    if (!["pointer", "key", "touch", "scroll", "stay"].includes(req.body.interaction))
      throw new HttpError(422, "Explicit user interaction is required.");
    const timing = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM User WHERE id = ${actor(req)} FOR UPDATE`;
      await tx.$queryRaw`SELECT id FROM AuthSession WHERE id = ${req.sessionId!} FOR UPDATE`;
      const session = await tx.authSession.findFirst({
        where: { id: req.sessionId!, userId: actor(req), revokedAt: null },
        select: { createdAt: true, expiresAt: true, user: { select: {
          role: true, email: true, isSuspended: true, emailVerifiedAt: true, tokenVersion: true,
        } } },
      });
      if (!session || session.user.tokenVersion !== req.sessionTokenVersion)
        throw new HttpError(401, "Session has been revoked.");
      assertAccountAllowed(session.user, config);
      const now = new Date();
      const claims = { sessionPolicy: SESSION_POLICY, sessionRole: req.sessionIssuedRole };
      sessionDeadlines(session, session.user.role, claims, await lastInteraction(tx, req.sessionId!), now);
      await tx.$executeRaw`UPDATE AuthSession SET lastInteractiveAt = ${now}
        WHERE id = ${req.sessionId!} AND revokedAt IS NULL`;
      return sessionDeadlines(session, session.user.role, claims, now, now);
    });
    res.json(timing);
  });
  router.get("/sessions", auth, async (req, res) => {
    const sessions = await db.authSession.findMany({
      where: {
        userId: actor(req),
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: { id: true, userAgent: true, createdAt: true, expiresAt: true },
    });
    res.json(sessions.map((s) => ({ ...s, current: s.id === req.sessionId })));
  });
  router.post("/logout", auth, async (req, res) => {
    await db.authSession.updateMany({
      where: { id: req.sessionId!, userId: actor(req) },
      data: { revokedAt: new Date() },
    });
    res.json({ message: "Signed out." });
  });
  router.post("/password", auth, authAttemptLimit({ network: 160, aggregate: 480, window: 15 * minute, identity: { limit: 10, window: 15 * minute, key: actor } }), work(async (req, res) => {
    onlyKeys(req.body, ["currentPassword", "newPassword", "confirmPassword"]);
    if (typeof req.body.currentPassword !== "string")
      throw new HttpError(422, "Current password is required.");
    const user = await db.user.findUniqueOrThrow({ where: { id: actor(req) } });
    if (isInternalAdministrator(user) && (typeof req.body.confirmPassword !== "string" || req.body.confirmPassword !== req.body.newPassword))
      throw new HttpError(422, "New passwords do not match.");
    if (!user.passwordHash)
      throw new HttpError(
        422,
        "Set up your email/password fallback through an emailed password reset link first.",
      );
    if (
      Buffer.byteLength(req.body.currentPassword) > 72 ||
      !(await bcrypt.compare(req.body.currentPassword, user.passwordHash))
    )
      throw new HttpError(403, "Current password is incorrect.");
    const passwordHash = await bcrypt.hash(password(req.body.newPassword, req.body.confirmPassword), 12);
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM User WHERE id = ${user.id} FOR UPDATE`;
      const current = await tx.user.findUniqueOrThrow({
        where: { id: user.id },
      });
      assertAccountAllowed(current, config);
      if (
        current.passwordHash !== user.passwordHash ||
        current.tokenVersion !== user.tokenVersion
      )
        throw new HttpError(
          409,
          "Your credentials changed. Sign in again before changing your password.",
        );
      await tx.user.update({
        where: { id: user.id },
        data: { passwordHash, tokenVersion: { increment: 1 } },
      });
      await tx.authSession.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await tx.emailVerificationToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: new Date() },
      });
    });
    res.json({ message: "Password updated. Sign in again on all devices." });
  }));
  return router;
}
