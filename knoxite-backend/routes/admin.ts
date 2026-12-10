import { normalizePersonalName } from "../lib/personalName";
import { onlineStudentIds, presenceAvailable, studentActivities, type StudentActivity } from "../services/studentPresence";
import { AppConfig } from "../lib/config";
import { RETAKE_POLICY } from "../services/assessmentRules";
import { overviewReviewWhere } from "../services/reviewReporting";
import { previewStudentSuspension, suspendStudent, reconcileDueSuspensions, reconcileSuspensionById } from "../services/studentSuspensions";
import { SAFETY_REASON, safetyOutcomes, type SafetyOutcome, clearResolvedIdentityHold, decideSafetyCancellation } from "../services/safetyCancellation";
import { ReportEvidenceService, evidenceHoldMetadata } from "../services/reportEvidence";
import express from "express";
import { Prisma, PrismaClient } from "@prisma/client";
import { actor, requireAdmin } from "../middleware/authMiddleware";
import { HttpError, integer, onlyKeys, text } from "../lib/http";
import { transaction } from "../lib/transaction";
import { createHash } from "node:crypto";
import { moderationReason } from "../services/moderationAudit";
import { departmentNameKey } from "../services/departmentNames";
import { ensureSkillCatalog } from "../services/skillCatalog";
import { validateBankInput } from "../services/bankValidation";
import { seedAcademicCatalog } from "../services/academics";
import {
  importDepartmentDraft,
  reviewedDepartmentDraft,
} from "../services/departmentDraft";
import { integrityRouter } from "./integrity";
import { INTEGRITY_REVIEW_REASON } from "../services/exchangeIntegrity";
import { excludeDeletedAccounts, isDeletedAccountEmail } from "../services/deletedAccounts";
import { isInternalAdministrator } from "../lib/adminLogin";
import { ONGOING_EXCHANGE_STATUS, ongoingExchangeSelect, summarizeOngoingExchange } from "../services/ongoingExchanges";

const directorySelect = {
  id: true, name: true, email: true, role: true, isSuspended: true, createdAt: true, activeSuspensionId: true,
  emailVerifiedAt: true,
  activeSuspension: { select: { expiresAt: true } },
  program: { select: { id: true, code: true, label: true, department: { select: { name: true } } } },
  yearLevel: { select: { id: true, name: true } },
} satisfies Prisma.UserSelect;

const avatarFingerprint = (value: string) => createHash("sha256").update(value).digest("hex");

async function picturedStudents(db: PrismaClient, ids: string[]) {
  if (!ids.length) return new Set<string>();
  const pictured = await db.user.findMany({
    where: { id: { in: ids }, role: "USER", avatarUrl: { not: "" } }, select: { id: true },
  });
  return new Set(pictured.map(({ id }) => id));
}

async function administratorNames(db: PrismaClient, ids: (string | null)[]) {
  const unique = [...new Set(ids.filter((id): id is string => !!id))];
  const rows = unique.length ? await db.user.findMany({
    where: { role: "ADMIN", id: { in: unique } }, select: { id: true, name: true },
  }) : [];
  return new Map(rows.map(row => [row.id, row.name]));
}
export function adminRouter(db: PrismaClient, evidence?: ReportEvidenceService, config?: AppConfig) {
  const router = express.Router();
  router.use(requireAdmin);
  router.get("/ongoing-exchanges", async (req, res) => {
    const requestedPage = integer(Number(req.query.page ?? 1), "Page", 1, 100000);
    const search = text(req.query.search ?? "", "Participant or skill", 100, true);
    const contains = search.replace(/[\\%_]/g, "\\$&");
    const pageSize = 10;
    const scope = { status: ONGOING_EXCHANGE_STATUS };
    const where: Prisma.SwapWhereInput = search ? { ...scope, OR: [
      { requester: { name: { contains } } }, { receiver: { name: { contains } } },
      { offeredSkill: { name: { contains } } }, { wantedSkill: { name: { contains } } },
    ] } : scope;
    const snapshot = await transaction(db, async tx => {
      const ongoingTotal = await tx.swap.count({ where: scope });
      const total = search ? await tx.swap.count({ where }) : ongoingTotal;
      const page = Math.min(requestedPage, Math.max(1, Math.ceil(total / pageSize)));
      const rows = await tx.swap.findMany({
        where, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: pageSize, skip: (page - 1) * pageSize, select: ongoingExchangeSelect,
      });
      return { ongoingTotal, total, page, rows };
    }, Prisma.TransactionIsolationLevel.RepeatableRead);
    const now = new Date();
    res.json({
      ongoingTotal: snapshot.ongoingTotal, total: snapshot.total, page: snapshot.page, pageSize,
      exchanges: snapshot.rows.map(row => summarizeOngoingExchange(row, now)),
    });
  });
  router.get("/peer-evaluations", async (req, res) => {
    const page = integer(Number(req.query.page ?? 1), "Page", 1, 100000);
    const pageSize = integer(Number(req.query.pageSize ?? 20), "Page size", 1, 50);
    const search = text(req.query.search ?? "", "Student name", 100, true);
    const validation = req.query.validation ?? "COUNTED", sort = req.query.sort ?? "newest";
    if (!["COUNTED", "VALIDATED", "UNVALIDATED", "ALL"].includes(String(validation)) || typeof validation !== "string") throw new HttpError(422, "Choose a supported validation view.");
    if (!["newest", "oldest"].includes(String(sort)) || typeof sort !== "string") throw new HttpError(422, "Choose newest or oldest order.");
    const rating = req.query.rating === undefined ? undefined : integer(Number(req.query.rating), "Rating", 1, 5);
    const where: Prisma.ReviewWhereInput = {
      ...(validation === "COUNTED" ? overviewReviewWhere : validation === "VALIDATED" ? { isValidated: true } : validation === "UNVALIDATED" ? { isValidated: false } : {}),
      ...(rating === undefined ? {} : { rating }),
      ...(search ? { OR: [{ reviewer: { name: { contains: search } } }, { reviewee: { name: { contains: search } } }] } : {}),
    };
    const direction = sort === "oldest" ? "asc" : "desc";
    const [total, reviews] = await Promise.all([
      db.review.count({ where }),
      db.review.findMany({ where, orderBy: [{ createdAt: direction }, { id: direction }], skip: (page - 1) * pageSize, take: pageSize,
        select: { id: true, rating: true, comment: true, createdAt: true, isValidated: true,
          reviewer: { select: { name: true } }, reviewee: { select: { name: true } },
          swap: { select: { id: true, status: true, integrityVerified: true, offeredSkill: { select: { name: true } }, wantedSkill: { select: { name: true } } } },
        },
      }),
    ]);
    res.json({ page, pageSize, total, validation, reviews: reviews.map(review => ({ ...review, countedInOverview: review.isValidated && review.swap.integrityVerified && review.swap.status === "COMPLETED" })) });
  });
  router.get("/users", async (req, res) => {
    await reconcileDueSuspensions(db);
    const page = integer(Number(req.query.page ?? 1), "Page", 1, 100000);
    const pageSize = integer(Number(req.query.pageSize ?? 20), "Page size", 1, 50);
    const search = text(req.query.search ?? "", "Search", 100, true);
    const role = req.query.role, status = req.query.status;
    const activity = req.query.activity;
    if (activity && activity !== "ONLINE" && activity !== "OFFLINE" && activity !== "UNAVAILABLE")
      throw new HttpError(422, "Unsupported activity filter.");
    const programId = text(req.query.programId ?? "", "Program", 191, true);
    const yearLevelId = text(req.query.yearLevelId ?? "", "Year level", 191, true);
    if (role && role !== "USER" && role !== "ADMIN") throw new HttpError(422, "Unsupported account role.");
    if (status && status !== "ACTIVE" && status !== "SUSPENDED") throw new HttpError(422, "Unsupported account status.");
    const includePresence = req.query.includePresence !== "false" || !!activity;
    let tracking = includePresence && await presenceAvailable(db);
    if (!tracking && (activity === "ONLINE" || activity === "OFFLINE"))
      throw new HttpError(503, "Student activity is unavailable.");
    const online = activity === "ONLINE" || activity === "OFFLINE"
      ? await onlineStudentIds(db, config).catch(() => { throw new HttpError(503, "Student activity is unavailable."); })
      : [];
    const selectedActivity: Prisma.UserWhereInput | undefined = activity === "ONLINE" || activity === "OFFLINE"
      ? { AND: [{ role: "USER" }, excludeDeletedAccounts, { id: activity === "ONLINE" ? { in: online } : { notIn: online } }] }
      : activity === "UNAVAILABLE" && tracking
        ? { OR: [{ role: "ADMIN" }, { NOT: excludeDeletedAccounts }] } : undefined;
    const where: Prisma.UserWhereInput = { ...(selectedActivity ? { AND: [selectedActivity] } : {}), ...(search ? { OR: [{ name: { contains: search } }, { email: { contains: search } }] } : {}),
      ...(role ? { role: role as "USER" | "ADMIN" } : {}), ...(status ? { isSuspended: status === "SUSPENDED" } : {}),
      ...(programId ? { programId } : {}), ...(yearLevelId ? { yearLevelId } : {}) };
    const orderBy: Prisma.UserOrderByWithRelationInput[] = [{ createdAt: "desc" }, { id: "asc" }];
    let total: number;
    let users;
    if (req.query.nameReview === "true") {
      // Restrict the read-only audit to students and fetch only names and IDs during classification.
      const auditWhere: Prisma.UserWhereInput = { AND: [where, { role: "USER" }, excludeDeletedAccounts] };
      const ids: string[] = [];
      const offset = (page - 1) * pageSize;
      let cursor: string | undefined;
      total = 0;
      for (;;) {
        const batch: { id: string; name: string }[] = await db.user.findMany({
          where: auditWhere, orderBy, take: 250, select: { id: true, name: true },
          ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        });
        for (const row of batch) {
          if (normalizePersonalName(row.name) === row.name) continue;
          if (total >= offset && ids.length < pageSize) ids.push(row.id);
          total++;
        }
        if (batch.length < 250) break;
        cursor = batch.at(-1)!.id;
      }
      users = await db.user.findMany({ where: { AND: [auditWhere, { id: { in: ids } }] }, orderBy, select: directorySelect });
    } else {
      [total, users] = await Promise.all([
        db.user.count({ where }),
        db.user.findMany({ where, skip: (page - 1) * pageSize, take: pageSize, orderBy, select: directorySelect }),
      ]);
    }
    const pictured = await picturedStudents(db, users.map(({ id }) => id));
    let activities: Map<string, StudentActivity> | undefined;
    if (tracking) {
      try {
        activities = await studentActivities(db, users.filter(user => user.role === "USER" && !isDeletedAccountEmail(user.email)).map(user => user.id), config);
      } catch {
        if (activity === "ONLINE" || activity === "OFFLINE") throw new HttpError(503, "Student activity is unavailable.");
        tracking = false;
      }
    }
    res.setHeader("Cache-Control", "private, no-store");
    res.json({ users: users.map(({ emailVerifiedAt, ...user }) => ({
      ...user, hasAvatar: pictured.has(user.id),
      accountStatus: isDeletedAccountEmail(user.email) ? "Deleted" : user.isSuspended || user.activeSuspensionId ? "Suspended"
        : config?.verificationRequired && !emailVerifiedAt && !isInternalAdministrator(user) ? "Verification pending" : "Not suspended",
      ...(includePresence ? activities?.get(user.id) ?? { activity: "UNAVAILABLE", lastSeenAt: null } : {}),
    })), total, page, pageSize, presenceAvailable: tracking,
      suspensionCreationEnabled: config?.suspensionCreationEnabled === true });
  });
  router.get("/student-presence", async (req, res) => {
    const ids = [...new Set(text(req.query.ids ?? "", "Student accounts", 5000, true).split(",").filter(Boolean))];
    if (!ids.length || ids.length > 50 || ids.some(id => id.length > 64))
      throw new HttpError(422, "Choose up to 50 student accounts.");
    res.setHeader("Cache-Control", "private, no-store");
    if (!await presenceAvailable(db)) {
      res.json({ presenceAvailable: false, activities: {} });
      return;
    }
    const users = await db.user.findMany({ where: {
      ...excludeDeletedAccounts, id: { in: ids }, role: "USER",
    }, select: { id: true } });
    const activities = await studentActivities(db, users.map(user => user.id), config);
    res.json({ presenceAvailable: true, activities: Object.fromEntries(activities) });
  });
  router.get("/user-directory-options", async (_req, res) => {
    const [programs, yearLevels] = await Promise.all([
      db.program.findMany({ select: { id: true, code: true, label: true }, orderBy: [{ label: "asc" }, { id: "asc" }] }),
      db.yearLevel.findMany({ select: { id: true, name: true }, orderBy: [{ order: "asc" }, { id: "asc" }] }),
    ]);
    res.json({ programs, yearLevels });
  });
  router.get("/users/:id/avatar", async (req, res) => {
    const student = await db.user.findFirst({
      where: { id: String(req.params.id), role: "USER" }, select: { avatarUrl: true },
    });
    if (!student) throw new HttpError(404, "Student not found.");
    res.setHeader("Cache-Control", "private, no-store");
    res.json({ url: student.avatarUrl, fingerprint: student.avatarUrl ? avatarFingerprint(student.avatarUrl) : null });
  });
  router.delete("/users/:id/avatar", async (req, res) => {
    onlyKeys(req.body, ["reason", "explanation", "fingerprint"]);
    const reason = moderationReason(req.body);
    const fingerprint = text(req.body.fingerprint, "Picture fingerprint", 64);
    const id = String(req.params.id);
    await transaction(db, async tx => {
      await tx.$queryRaw`SELECT id FROM User WHERE id = ${id} FOR UPDATE`;
      const student = await tx.user.findFirst({ where: { id, role: "USER" }, select: { avatarUrl: true } });
      if (!student) throw new HttpError(404, "Student not found.");
      if (!student.avatarUrl || avatarFingerprint(student.avatarUrl) !== fingerprint)
        throw new HttpError(409, "The profile picture has changed. Open the current picture before reviewing it.");
      await tx.user.update({ where: { id }, data: { avatarUrl: null } });
      await tx.adminAudit.create({ data: { administratorId: actor(req), subjectUserId: id,
        action: "REMOVE_PROFILE_PICTURE", ...reason } });
    });
    res.status(204).end();
  });
  const suspensionConfig = () => { if (!config) throw new HttpError(503, "Suspension configuration is unavailable."); return config; };
  const authority = (req: express.Request) => ({ id: actor(req), tokenVersion: req.sessionTokenVersion!, sessionId: req.sessionId! });
  router.post("/users/:id/suspensions/preview", async (req, res) => { res.json(await previewStudentSuspension(db, suspensionConfig(), authority(req), String(req.params.id), req.body)); });
  const suspend: express.RequestHandler = async (req, res) => { res.status(201).json(await suspendStudent(db, suspensionConfig(), authority(req), String(req.params.id), req.body)); };
  router.post("/users/:id/suspensions", suspend);
  // Preserve the old route's authorization, but never its reason-free bypass.
  router.delete("/users/:id", suspend);
  router.get("/users/:id/suspensions", async (req, res) => {
    const user = await reconcileSuspensionById(db, String(req.params.id));
    if (!user) throw new HttpError(404, "Account not found.");
    if (user.role !== "USER") throw new HttpError(422, "Suspension history is for student accounts.");
    const page = integer(Number(req.query.page ?? 1), "Page", 1, 100000), pageSize = 10;
    const where = { userId: user.id };
    const [total, suspensions] = await Promise.all([db.studentSuspension.count({ where }), db.studentSuspension.findMany({ where, take: pageSize, skip: (page - 1) * pageSize, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: {
      id: true, reason: true, reasonExplanation: true, studentExplanation: true, privateNotes: true, durationDays: true, durationMinutes: true, startsAt: true, expiresAt: true, status: true, expiredAt: true, reactivatedAt: true, createdAt: true,
      administrator: { select: { name: true } }, events: { orderBy: { createdAt: "asc" }, select: { action: true, createdAt: true, actorAdministrator: { select: { name: true } } } },
    } })]);
    res.json({ student: { name: user.name, isSuspended: user.isSuspended, legacyRestriction: user.isSuspended && !user.activeSuspensionId }, page, pageSize, total, suspensions });
  });
  router.post("/skill-catalog/initialize", async (req, res) => {
    onlyKeys(req.body, []);
    res.json(await ensureSkillCatalog(db));
  });
  router.use("/integrity", integrityRouter(db));
  router.post("/academic-programs/provisional-mapping", async (req, res) => {
    onlyKeys(req.body, []);
    res.json(await importDepartmentDraft(db));
  });
  router.patch("/academic-programs/:id/department-draft", async (req, res) => {
    onlyKeys(req.body, ["departmentId", "proposalNotes", "mappingVersion"]);
    const departmentId = text(req.body.departmentId, "Department");
    if (
      !(await db.department.findFirst({
        where: { id: departmentId, isActive: true },
      }))
    )
      throw new HttpError(422, "Choose a configured department.");
    const result = await db.program.updateMany({
      where: {
        id: String(req.params.id),
        mappingValidatedAt: null,
        mappingVersion: integer(
          req.body.mappingVersion,
          "Mapping version",
          0,
          1000000,
        ),
      },
      data: {
        departmentId,
        mappingNotes: text(req.body.proposalNotes, "Proposal notes", 5000),
        mappingValidatedById: null,
        mappingVersion: { increment: 1 },
      },
    });
    if (!result.count)
      throw new HttpError(
        409,
        "Mapping changed or is already validated. Reload and use the evidence-backed workflow for validated mappings.",
      );
    res.json({
      message: "Provisional mapping saved. It does not contribute to WRMR.",
    });
  });
  router.post("/academic-options/initialize", async (req, res) => {
    onlyKeys(req.body, []);
    await seedAcademicCatalog(db);
    res.json({
      message:
        "Team-approved college programmes and year levels initialized. Department mapping remains pending.",
    });
  });
  router.get("/academic-programs", async (_req, res) => {
    const [programs, departments, yearLevels] = await Promise.all([
      db.program.findMany({
        include: { department: true, yearLevels: true },
        orderBy: { label: "asc" },
      }),
      db.department.findMany({ orderBy: { name: "asc" } }),
      db.yearLevel.findMany({ orderBy: { order: "asc" } }),
    ]);
    const reviewers = await administratorNames(db, programs.map(program => program.mappingValidatedById));
    res.json({
      programs: programs.map(program => ({
        ...program, mappingValidatedByName: reviewers.get(program.mappingValidatedById ?? "") ?? null,
      })),
      departments,
      yearLevels,
      provisionalDraft: reviewedDepartmentDraft(),
    });
  });
  router.post("/academic-programs", async (req, res) => {
    onlyKeys(req.body, ["code", "label", "yearLevelIds"]);
    const code = text(req.body.code, "Program code", 40);
    const label = text(req.body.label, "Program label", 100);
    const ids = req.body.yearLevelIds;
    if (
      !Array.isArray(ids) ||
      !ids.length ||
      ids.some((id) => typeof id !== "string") ||
      new Set(ids).size !== ids.length ||
      (await db.yearLevel.count({
        where: { id: { in: ids }, isActive: true },
      })) !== ids.length
    )
      throw new HttpError(422, "Choose supported year levels.");
    res.status(201).json(
      await db.program.create({
        data: {
          code,
          label,
          yearLevels: { connect: ids.map((id) => ({ id })) },
        },
      }),
    );
  });
  router.patch("/academic-programs/:id/year-levels", async (req, res) => {
    onlyKeys(req.body, ["yearLevelIds"]);
    const ids = req.body.yearLevelIds;
    if (
      !Array.isArray(ids) ||
      !ids.length ||
      ids.some((id) => typeof id !== "string") ||
      new Set(ids).size !== ids.length ||
      (await db.yearLevel.count({
        where: { id: { in: ids }, isActive: true },
      })) !== ids.length
    )
      throw new HttpError(422, "Choose supported year levels.");
    await db.program.update({
      where: { id: String(req.params.id) },
      data: { yearLevels: { set: ids.map((id) => ({ id })) } },
    });
    res.json({
      message:
        "Program year-level options updated. Existing student records are retained.",
    });
  });
  router.post("/academic-programs/:id/department", async (req, res) => {
    onlyKeys(req.body, [
      "departmentId",
      "validationNotes",
      "officiallyConfirmed",
    ]);
    if (req.body.officiallyConfirmed !== true)
      throw new HttpError(
        422,
        "Record official mapping confirmation before assigning a department.",
      );
    const departmentId = text(req.body.departmentId, "Department");
    if (
      !(await db.department.findFirst({
        where: { id: departmentId, isActive: true },
      }))
    )
      throw new HttpError(422, "Choose a configured department.");
    await db.program.update({
      where: { id: String(req.params.id) },
      data: {
        departmentId,
        mappingNotes: text(
          req.body.validationNotes,
          "Official mapping evidence",
          5000,
        ),
        mappingValidatedAt: new Date(),
        mappingValidatedById: actor(req),
        mappingVersion: { increment: 1 },
      },
    });
    res.json({
      message:
        "Official program-to-department mapping recorded. Students derive their department from this mapping.",
    });
  });
  router.get("/dashboard-data", async (_req, res) => {
    const [
      totalUsers,
      activeSwaps,
      completedSwaps,
      reportedIssues,
      recentUsers,
    ] = await Promise.allSettled([
      db.user.count(),
      db.swap.count({
        where: { status: { in: ["PENDING_AGREEMENT", "CONFIRMED"] } },
      }),
      db.swap.count({
        where: { status: "COMPLETED", integrityVerified: true },
      }),
      db.userReport.count({ where: { status: "PENDING" } }),
      db.user.findMany({
        take: 6,
        where: { role: "USER", ...excludeDeletedAccounts },
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        select: {
          id: true,
          name: true,
          program: directorySelect.program,
          yearLevel: directorySelect.yearLevel,
        },
      }),
    ]);
    const value = <T,>(result: PromiseSettledResult<T>) => result.status === "fulfilled" ? result.value : null;
    res.json({
      stats: { totalUsers: value(totalUsers), activeSwaps: value(activeSwaps), completedSwaps: value(completedSwaps), reportedIssues: value(reportedIssues) },
      recentUsers: value(recentUsers),
    });
  });
  router.post("/academic-options", async (req, res) => {
    onlyKeys(req.body, ["type", "code", "name", "order"]);
    const code = text(req.body.code, "Code", 40).toUpperCase();
    const name = text(req.body.name, "Name", 150);
    if (!/^[A-Z0-9_-]+$/.test(code))
      throw new HttpError(422, "Use a stable institutional code.");
    if (req.body.type === "department") {
      const saved = await transaction(db, async (tx) => {
        const departments = await tx.department.findMany();
        if (departments.some((d) => departmentNameKey(d.name) === departmentNameKey(name)))
          throw new HttpError(409, "A college with this name already exists. Select the existing department instead of adding another copy.");
        return tx.department.create({ data: { code, name } });
      });
      res.status(201).json(saved);
    }
    else if (req.body.type === "yearLevel")
      res.status(201).json(
        await db.yearLevel.create({
          data: {
            code,
            name,
            order: integer(req.body.order, "Order", 1, 100),
          },
        }),
      );
    else throw new HttpError(422, "Choose department or yearLevel.");
  });
  router.get("/assessment-catalog", async (_req, res) => {
    res.json(
      await db.skill.findMany({
        select: { id: true, name: true, category: true },
        orderBy: { name: "asc" },
      }),
    );
  });
  router.get("/assessments", async (_req, res) => {
    const banks = await db.assessmentBank.findMany({
        include: {
          skill: true,
          versions: {
            orderBy: { version: "desc" },
            include: {
              items: { include: { options: true } },
              _count: { select: { attempts: true } },
            },
          },
        },
        orderBy: { title: "asc" },
    });
    const names = await administratorNames(db, banks.flatMap(bank =>
      bank.versions.flatMap(version => [version.createdById, version.validatedById])));
    res.json(banks.map(bank => ({
      ...bank,
      retakePolicy: RETAKE_POLICY,
      publicationEnabled: bank.level === "BASIC" || config?.advancedAssessmentsEnabled === true,
      versions: bank.versions.map(version => ({
        ...version,
        createdByName: names.get(version.createdById ?? "") ?? null,
        validatedByName: names.get(version.validatedById ?? "") ?? null,
      })),
    })));
  });
  router.post("/assessments/versions", async (req, res) => {
    const guarded = req.body?.requireEmptyBank === true;
    const body = guarded ? { ...req.body } : req.body;
    if (guarded) delete body.requireEmptyBank;
    const input = validateBankInput(body);
    if (guarded && input.level !== "BASIC") throw new HttpError(422, "An empty-bank publication plan supports Basic only.");
    const saved = await transaction(db, async (tx) => {
      if (!(await tx.skill.findUnique({ where: { id: input.skillId } })))
        throw new HttpError(404, "Skill not found.");
      const bank = await tx.assessmentBank.upsert({
        where: {
          skillId_level: { skillId: input.skillId, level: input.level },
        },
        create: {
          skillId: input.skillId,
          level: input.level,
          title: input.title,
        },
        update: {},
      });
      await tx.$queryRaw`SELECT id FROM AssessmentBank WHERE id = ${bank.id} FOR UPDATE`;
      const latest = await tx.assessmentVersion.findFirst({
        where: { bankId: bank.id },
        orderBy: { version: "desc" },
      });
      if (guarded && latest) throw new HttpError(409, "This bank already has a version. Review it before importing.");
      return tx.assessmentVersion.create({
        data: {
          bankId: bank.id,
          version: (latest?.version ?? 0) + 1,
          createdById: actor(req),
          questionCount: input.questionCount,
          passingPercent: input.passingPercent,
          durationMinutes: input.durationMinutes,
          learningOutcomes: input.learningOutcomes,
          items: {
            create: input.items.map((item: any) => ({
              ...item,
              options: { create: item.options },
            })),
          },
        },
        select: { id: true, version: true, status: true },
      });
    });
    res.status(201).json(saved);
  });
  router.post("/assessments/versions/:id/validate", async (req, res) => {
    onlyKeys(req.body, ["validationNotes", "onlyIfUnvalidated"]);
    if (req.body.onlyIfUnvalidated !== undefined && req.body.onlyIfUnvalidated !== true)
      throw new HttpError(422, "Invalid validation guard.");
    const notes = text(req.body.validationNotes, "Validation notes", 5000);
    const result = await db.assessmentVersion.updateMany({
      where: { id: String(req.params.id), status: "DRAFT", ...(req.body.onlyIfUnvalidated ? { validatedAt: null, validatedById: null, validationNotes: null } : {}) },
      data: {
        validatedById: actor(req),
        validatedAt: new Date(),
        validationNotes: notes,
      },
    });
    if (!result.count)
      throw new HttpError(409, "Only a draft version can be validated.");
    res.json({
      message:
        "Human validation recorded. Publish only after reviewing competency coverage and grading.",
    });
  });
  router.post("/assessments/versions/:id/publish", async (req, res) => {
    onlyKeys(req.body, ["requiredValidationNotes"]);
    const requiredNotes = req.body.requiredValidationNotes === undefined ? undefined :
      text(req.body.requiredValidationNotes, "Expected validation notes", 5000);
    await transaction(db, async (tx) => {
      const id = String(req.params.id);
      const version = await tx.assessmentVersion.findUnique({
        where: { id },
        include: { bank: true, items: { include: { options: true } } },
      });
      if (
        !version ||
        version.status !== "DRAFT" ||
        !version.validatedById ||
        !version.validatedAt ||
        !version.validationNotes
      )
        throw new HttpError(409, "A validated draft is required.");
      if (version.bank.level === "ADVANCED" && config?.advancedAssessmentsEnabled !== true)
        throw new HttpError(409, "Advanced publication is disabled in the Basic-only defense configuration. Draft review, retirement and historical records remain available.");
      validateBankInput({
        skillId: version.bank.skillId,
        level: version.bank.level,
        title: version.bank.title,
        learningOutcomes: version.learningOutcomes,
        questionCount: version.questionCount,
        passingPercent: version.passingPercent,
        durationMinutes: version.durationMinutes,
        items: version.items.map((i) => ({
          kind: i.kind,
          prompt: i.prompt,
          competency: i.competency,
          rubric: i.rubric,
          points: i.points,
          options: i.options.map((o) => ({
            text: o.text,
            isCorrect: o.isCorrect,
          })),
        })),
      });
      await tx.$queryRaw`SELECT id FROM AssessmentBank WHERE id = ${version.bankId} FOR UPDATE`;
      if (requiredNotes !== undefined && (version.validationNotes !== requiredNotes ||
          version.bank.level !== "BASIC" || await tx.assessmentVersion.count({ where: { bankId: version.bankId, id: { not: id } } })))
        throw new HttpError(409, "The Basic version or its validation has changed. Review it before publishing.");
      await tx.assessmentVersion.updateMany({
        where: { bankId: version.bankId, status: "PUBLISHED" },
        data: { status: "RETIRED" },
      });
      await tx.assessmentVersion.update({
        where: { id },
        data: { status: "PUBLISHED", publishedAt: new Date() },
      });
    });
    res.json({
      message:
        "Assessment version published. Existing attempts keep their original version.",
    });
  });
  router.post("/assessments/versions/:id/retire", async (req, res) => {
    onlyKeys(req.body, []);
    const result = await db.assessmentVersion.updateMany({
      where: { id: String(req.params.id), status: "PUBLISHED" },
      data: { status: "RETIRED" },
    });
    if (!result.count) throw new HttpError(409, "Published version not found.");
    res.json({
      message:
        "Retired for new attempts. Existing attempts and earned tiers are retained.",
    });
  });
  router.get("/moderation-audit", async (req, res) => {
    const page = integer(Number(req.query.page ?? 1), "Page", 1, 100000);
    const threadId = text(req.query.threadId ?? "", "Thread", 191, true);
    const where = { action: "DELETE_REPLY", ...(threadId ? { threadId } : {}) };
    const [total, records] = await Promise.all([db.adminAudit.count({ where }), db.adminAudit.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page-1)*20, take: 20 })]);
    res.json({ total, page, pageSize: 20, records });
  });
  router.get("/reports/:id/evidence", async (req, res) => {
    if (!evidence) throw new HttpError(503, "Private evidence storage is not enabled.");
    const bytes = await evidence.preview(String(req.params.id), actor(req));
    res.set({ "Content-Type": "image/webp", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox", "Content-Disposition": "inline; filename=report-evidence.webp" });
    res.send(bytes);
  });
  router.patch("/reports/:id/evidence-hold", async (req, res) => {
    onlyKeys(req.body, ["action", "reason", "reviewDate", "revision"]);
    if (!evidence) throw new HttpError(503, "Private evidence storage is not enabled.");
    const { action, reviewDate, revision } = req.body;
    if (action !== "apply" && action !== "review" && action !== "modify" && action !== "release")
      throw new HttpError(422, "Choose a retention hold action.");
    const reason = text(req.body.reason, "Decision reason", 200);
    const expectedRevision = action === "apply" ? undefined : text(revision, "Hold revision", 36);
    let reviewAt: Date | undefined;
    if (action !== "release") {
      if (typeof reviewDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(reviewDate))
        throw new HttpError(422, "Choose a valid review date (UTC).");
      reviewAt = new Date(`${reviewDate}T00:00:00.000Z`);
      if (!Number.isFinite(reviewAt.getTime()) || reviewAt.toISOString().slice(0, 10) !== reviewDate)
        throw new HttpError(422, "Choose a valid review date (UTC).");
    }
    res.set("Cache-Control", "private, no-store").json(await evidence.changeHold(String(req.params.id), actor(req), {
      action, reason, reviewAt, revision: expectedRevision,
    }));
  });
  router.post("/report-evidence/retention", async (req, res) => {
    onlyKeys(req.body, ["confirm"]);
    if (req.body.confirm !== undefined && typeof req.body.confirm !== "boolean") throw new HttpError(422, "Confirm must be a boolean.");
    if (!evidence) throw new HttpError(503, "Private evidence storage is not enabled.");
    res.json(await evidence.purgeExpired(actor(req), req.body.confirm === true));
  });
  router.post("/report-evidence/cleanup", async (req, res) => {
    onlyKeys(req.body, []);
    if (!evidence) throw new HttpError(503, "Private evidence storage is not enabled.");
    await db.adminAudit.create({ data: { administratorId: actor(req), action: "CLEANUP_EVIDENCE_ORPHANS" } });
    res.json(await evidence.cleanupOrphans());
  });
  router.post("/identity-restrictions/cleanup", async (req, res) => {
    const body = req.body ?? {};
    onlyKeys(body, ["confirm"]);
    if (body.confirm !== undefined && typeof body.confirm !== "boolean") throw new HttpError(422, "Confirm must be a boolean.");
    const cutoff = new Date();
    const limit = 100;
    const eligible = await db.identityRestriction.count({ where: { expiresAt: { lte: cutoff } } });
    const removed = body.confirm === true ? await transaction(db, async tx => {
      const count = await tx.$executeRaw`DELETE FROM IdentityRestriction WHERE expiresAt <= ${cutoff}
        ORDER BY expiresAt, userId, kind LIMIT ${limit}`;
      if (count) await tx.adminAudit.create({ data: { administratorId: actor(req),
        action: "CLEANUP_IDENTITY_RESTRICTIONS", explanation: `Removed ${count} expired registration restrictions.`,
      } });
      return count;
    }) : 0;
    res.json({ eligible, removed, limit });
  });
  router.get("/reports", async (_req, res) => {
    const rows = await db.userReport.findMany({
        where: { reason: { not: INTEGRITY_REVIEW_REASON } },
        include: {
          reporter: { select: { id: true, name: true } },
          target: { select: { id: true, name: true } },
          evidence: { select: { createdAt: true, state: true, retentionHold: true } },
          safetyCancellation: { select: { swapId: true, outcome: true, requesterEligible: true, receiverEligible: true,
            swap: { select: { createdAt: true, offeredSkill: { select: { name: true } }, wantedSkill: { select: { name: true } } } } } },
        },
        orderBy: { createdAt: "desc" },
      });
    const targets = [...new Set(rows.map(report => report.target.id))];
    const [pictured, holds, reviewerNames] = await Promise.all([
      picturedStudents(db, targets),
      targets.length ? db.identityRestriction.findMany({
        where: { userId: { in: targets }, expiresAt: { gt: new Date() } }, distinct: ["userId"],
        select: { userId: true, expiresAt: true },
      }) : [],
      administratorNames(db, rows.flatMap(report => [report.resolvedById, report.evidence?.retentionHold?.appliedById ?? null])),
    ]);
    const holdEnd = new Map(holds.map(hold => [hold.userId, hold.expiresAt]));
    const now = new Date();
    res.set("Cache-Control", "private, no-store").json(rows.map(({ evidence: attachment, ...report }) => {
      const hasEvidence = attachment?.state === "ATTACHED";
      return {
        ...report, target: { ...report.target, hasAvatar: pictured.has(report.target.id) }, hasEvidence,
        resolvedByName: report.resolvedById ? reviewerNames.get(report.resolvedById) ?? null : null,
        ...(hasEvidence && evidence
          ? evidence.availability(report, attachment.createdAt, now, !!attachment.retentionHold)
          : { evidenceAvailability: hasEvidence ? "disabled" : null, evidenceExpiresAt: null }),
        evidenceHold: hasEvidence && attachment.retentionHold ? {
          ...evidenceHoldMetadata(attachment.retentionHold, now),
          appliedByName: reviewerNames.get(attachment.retentionHold.appliedById) ?? null,
        } : null,
        identityRestrictionUntil: holdEnd.get(report.target.id) ?? null,
      };
    }));
  });
  router.get("/reports/:id/safety-evidence", async (req, res) => {
    const reportId = String(req.params.id);
    const rawBefore = req.query.before;
    const report = await db.userReport.findFirst({
      where: { id: reportId, reason: SAFETY_REASON },
      select: { targetId: true, safetyCancellation: { select: {
        swapId: true, swap: { select: { request: { select: { message: true } } } },
      } } },
    });
    if (!report?.safetyCancellation) throw new HttpError(404, "Safety cancellation review not found.");
    const swapId = report.safetyCancellation.swapId;
    const anchor = rawBefore === undefined ? null : await db.message.findFirst({
      where: { id: text(rawBefore, "Message cursor"), swapId }, select: { id: true, createdAt: true },
    });
    if (rawBefore !== undefined && !anchor) throw new HttpError(422, "Invalid evidence page.");
    const messages = await db.message.findMany({
      where: { swapId, ...(anchor ? { OR: [{ createdAt: { lt: anchor.createdAt } },
        { createdAt: anchor.createdAt, id: { lt: anchor.id } }] } : {}) },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 51,
      select: { id: true, content: true, senderId: true, createdAt: true },
    });
    await db.adminAudit.create({ data: {
      administratorId: actor(req), reportId, subjectUserId: report.targetId, action: "SAFETY_EVIDENCE_VIEW",
    } });
    const decision = await db.adminAudit.findFirst({
      where: { reportId, action: "SAFETY_CANCELLATION_REVIEW" }, select: { explanation: true },
    });
    res.set("Cache-Control", "private, no-store").json({
      messages: messages.slice(0, 50), hasOlder: messages.length > 50, decisionReason: decision?.explanation,
      requestMessage: report.safetyCancellation.swap.request?.message ?? null,
    });
  });
  router.patch("/reports/:id/safety-decision", async (req, res) => {
    onlyKeys(req.body, ["outcome", "reason"]);
    const outcome = req.body.outcome as SafetyOutcome;
    if (!safetyOutcomes.includes(outcome)) throw new HttpError(422, "Choose a supported safety review outcome.");
    await decideSafetyCancellation(db, String(req.params.id), actor(req), outcome, text(req.body.reason, "Decision reason", 250));
    res.json({ message: "Safety decision recorded." });
  });
  router.patch("/reports/:id", async (req, res) => {
    onlyKeys(req.body, ["status", "resolution", "retainIdentityRestriction"]);
    const retain = req.body.retainIdentityRestriction;
    if (retain !== undefined && (typeof retain !== "boolean" || (retain && req.body.status !== "RESOLVED")))
      throw new HttpError(422, "A retained identity restriction requires a resolved finding.");
    if (!["RESOLVED", "DISMISSED"].includes(req.body.status))
      throw new HttpError(422, "Choose RESOLVED or DISMISSED.");
    const reportId = String(req.params.id);
    const resolution = text(req.body.resolution, "Resolution", 2000);
    const report = await db.userReport.findFirst({
      where: { id: reportId, status: "PENDING", reason: { notIn: [INTEGRITY_REVIEW_REASON, SAFETY_REASON] } },
      select: { targetId: true },
    });
    if (!report) throw new HttpError(409, "Pending report not found.");
    await transaction(db, async tx => {
      await tx.$queryRaw`SELECT id FROM User WHERE id = ${report.targetId} FOR UPDATE`;
      const result = await tx.userReport.updateMany({
        where: { id: reportId, status: "PENDING" },
        data: { status: req.body.status, resolution, resolvedById: actor(req), resolvedAt: new Date() },
      });
      if (!result.count) throw new HttpError(409, "Pending report not found.");
      if (retain) {
        const restriction = await tx.identityRestriction.updateMany({
          where: { userId: report.targetId, expiresAt: { gt: new Date() } }, data: { retainedAfterFinding: true },
        });
        if (!restriction.count) throw new HttpError(409, "No active identity restriction to retain.");
        await tx.adminAudit.create({ data: { administratorId: actor(req), reportId, subjectUserId: report.targetId, action: "RETAIN_IDENTITY_RESTRICTION" } });
      }
      await clearResolvedIdentityHold(tx, report.targetId);
    });
    res.json({ message: "Report disposition saved." });
  });
  return router;
}
