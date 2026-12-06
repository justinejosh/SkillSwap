import { randomUUID, createHash } from "node:crypto";
import { Prisma, PrismaClient } from "@prisma/client";
import { lockLiveStudent } from "./deletedAccounts";
import { transaction } from "../lib/transaction";
import { HttpError } from "../lib/http";
import { EvidenceStorage } from "./privateEvidenceStorage";
import { SAFETY_REASON } from "./safetyCancellation";
import { sanitizeEvidence } from "./evidenceImage";

type EvidenceFile = { buffer: Buffer; mimetype: string };
type EvidenceReport = { status: string; createdAt: Date; resolvedAt: Date | null };

const dayMs = 86_400_000;
const finalReportStatuses = ["RESOLVED", "DISMISSED"];

function expiration(report: EvidenceReport, attachmentCreatedAt: Date, retentionDays: number, now: Date) {
  if (!finalReportStatuses.includes(report.status) || !report.resolvedAt) return null;
  const resolvedAt = report.resolvedAt.getTime();
  if (!(resolvedAt >= Math.max(report.createdAt.getTime(), attachmentCreatedAt.getTime()) && resolvedAt <= now.getTime())) return null;
  return new Date(resolvedAt + retentionDays * dayMs);
}

// Candidate selection mirrors expiration(). Recheck the same policy with both rows locked before removing bytes.
function expiredPredicate(cutoff: Date) {
  return Prisma.sql`CAST(r.status AS BINARY) IN (${Prisma.join(finalReportStatuses)})
    AND r.resolvedAt >= GREATEST(r.createdAt, e.createdAt) AND r.resolvedAt <= ${cutoff}`;
}

const attachedReports = Prisma.sql`FROM ReportEvidence e JOIN UserReport r ON r.id = e.reportId
  WHERE e.state = 'ATTACHED' AND CAST(e.state AS BINARY) = 'ATTACHED'`;

export class ReportEvidenceService {
  constructor(private db: PrismaClient, private storage: EvidenceStorage, private retentionDays: number) {
    if (!Number.isInteger(retentionDays) || retentionDays < 1) throw new Error("Reviewed evidence retention is required.");
  }

  async submit(data: { reporterId: string; targetId: string; reason: string; description: string }, file: EvidenceFile) {
    return this.saveImage(file, async (tx, attach) => {
      for (const id of [data.reporterId, data.targetId].sort()) await lockLiveStudent(tx, id);
      const report = await tx.userReport.create({ data, select: { id: true, status: true } });
      await attach(report.id);
      return report;
    }, "The image could not be saved. No report was created. Keep the image selected and retry, or remove it to submit a text-only report.");
  }

  async attachToSafetyReport(reportId: string, reporterId: string, file: EvidenceFile) {
    const where = { id: reportId, reporterId, reason: SAFETY_REASON, safetyCancellation: { isNot: null } };
    const report = await this.db.userReport.findFirst({ where, select: { status: true } });
    if (!report) throw new HttpError(404, "Safety report not found.");
    if (report.status !== "PENDING") throw new HttpError(409, "Review has ended. This report cannot receive an attachment.");

    return this.saveImage(file, async (tx, attach) => {
      await lockLiveStudent(tx, reporterId);
      await tx.$queryRaw`SELECT id FROM UserReport WHERE id = ${reportId} FOR UPDATE`;
      const current = await tx.userReport.findFirst({ where, select: { id: true, status: true, evidence: { select: { state: true } } } });
      if (!current) throw new HttpError(404, "Safety report not found.");
      if (current.status !== "PENDING") throw new HttpError(409, "Review has ended. This report cannot receive an attachment.");
      if (current.evidence) throw new HttpError(409, "An image is already recorded for this report.");
      await attach(current.id);
      return { id: current.id, status: current.status };
    }, "The image could not be attached. The exchange is cancelled and the report is saved. Keep the image selected and retry, or finish without it.");
  }

  private async saveImage(
    file: EvidenceFile,
    persist: (tx: Prisma.TransactionClient, attach: (reportId: string) => Promise<void>) => Promise<{ id: string; status: string }>,
    failureMessage: string,
  ) {
    const { bytes, ...metadata } = await sanitizeEvidence(file.buffer, file.mimetype);
    const id = randomUUID(), objectKey = `report-evidence/${id}.webp`;
    // Durable intent precedes external I/O, including uncertain upload outcomes.
    await this.db.reportEvidence.create({ data: { id, objectKey, ...metadata } });
    try {
      await this.storage.put(objectKey, bytes);
      return await transaction(this.db, tx => persist(tx, async reportId => {
        const attached = await tx.reportEvidence.updateMany({
          where: { id, reportId: null, state: "PENDING" }, data: { reportId, state: "ATTACHED" },
        });
        if (attached.count !== 1) throw new Error("Evidence attachment changed.");
      }));
    } catch (failure) {
      // A lost commit acknowledgement must never delete an attached object.
      let current;
      try { current = await this.db.reportEvidence.findUnique({ where: { id } }); }
      catch { throw new HttpError(503, "The attachment result could not be confirmed. Your selected image has not been discarded."); }
      if (current?.state === "ATTACHED" && current.reportId) {
        const report = await this.db.userReport.findUnique({ where: { id: current.reportId }, select: { id: true, status: true } });
        if (report) return report;
      }
      // Keep the intent even after removal succeeds: an uncertain PUT can finish later.
      try { await this.removePending(id, false); } catch { /* Durable PENDING intent remains retryable. */ }
      if (failure instanceof HttpError) throw failure;
      throw new HttpError(503, failureMessage);
    }
  }

  private async removePending(id: string, final: boolean) {
    return transaction(this.db, async tx => {
      await tx.$queryRaw`SELECT id FROM ReportEvidence WHERE id = ${id} FOR UPDATE`;
      const row = await tx.reportEvidence.findUnique({ where: { id } });
      if (!row || row.reportId || !["PENDING", "CLEANUP_PENDING"].includes(row.state)) return false;
      if (final && row.createdAt.getTime() > Date.now() - 3600_000) return false;
      await this.storage.remove(row.objectKey);
      if (final) await tx.reportEvidence.delete({ where: { id } });
      else await tx.reportEvidence.update({ where: { id }, data: { state: "CLEANUP_PENDING" } });
      return true;
    });
  }

  async cleanupOrphans() {
    const rows = await this.db.reportEvidence.findMany({ where: { reportId: null, state: { in: ["PENDING", "CLEANUP_PENDING"] }, createdAt: { lte: new Date(Date.now() - 3600_000) } }, orderBy: { createdAt: "asc" }, take: 10, select: { id: true } });
    let removed = 0, failed = 0;
    for (const row of rows) { try { if (await this.removePending(row.id, true)) removed++; } catch { failed++; } }
    return { inspected: rows.length, removed, failed }; // No keys or content in the response.
  }

  availability(report: EvidenceReport, attachmentCreatedAt: Date, now: Date) {
    const expiresAt = expiration(report, attachmentCreatedAt, this.retentionDays, now);
    return { evidenceAvailability: expiresAt && expiresAt <= now ? "expired" : "available", evidenceExpiresAt: expiresAt };
  }

  async preview(reportId: string, administratorId: string) {
    const evidence = await this.db.reportEvidence.findUnique({ where: { reportId }, include: {
      report: { select: { status: true, createdAt: true, resolvedAt: true } },
    } });
    if (!evidence?.report || evidence.state !== "ATTACHED") throw new HttpError(404, "No image evidence is attached to this report.");
    if (this.availability(evidence.report, evidence.createdAt, new Date()).evidenceAvailability === "expired")
      throw new HttpError(410, "This image has reached the configured retention limit and awaits authorized removal.");
    let bytes: Buffer;
    try { bytes = await this.storage.get(evidence.objectKey); }
    catch { throw new HttpError(503, "Private evidence storage is unavailable. The report remains unchanged."); }
    if (bytes.length !== evidence.byteLength || createHash("sha256").update(bytes).digest("hex") !== evidence.sha256)
      throw new HttpError(503, "Evidence integrity check failed. The image was not served.");
    // Fail closed if access auditing is unavailable; no bytes sent before this.
    await this.db.adminAudit.create({ data: { administratorId, action: "VIEW_REPORT_EVIDENCE", reportId, evidenceId: evidence.id } });
    return bytes;
  }

  async purgeExpired(administratorId: string, confirm: boolean) {
    const now = new Date();
    const cutoff = new Date(now.getTime() - this.retentionDays * dayMs);
    const expired = expiredPredicate(cutoff);
    const [{ count }] = await this.db.$queryRaw<{ count: bigint }[]>`
      SELECT COUNT(*) AS count ${attachedReports} AND (${expired})`;
    const eligible = Number(count);
    if (!confirm) {
      // Estimate attachments formerly denied by upload age and retained by the current rule.
      const [{ count: retained }] = await this.db.$queryRaw<{ count: bigint }[]>`
        SELECT COUNT(*) AS count ${attachedReports}
        AND e.createdAt <= ${cutoff} AND NOT COALESCE((${expired}), FALSE)`;
      return { eligible, pastUploadWindowRetained: Number(retained), removed: 0, failed: 0, retentionDays: this.retentionDays };
    }
    const rows = await this.db.$queryRaw<{ id: string; reportId: string }[]>`
      SELECT e.id, e.reportId ${attachedReports} AND (${expired})
      ORDER BY r.resolvedAt, e.id LIMIT 10`;
    let removed = 0, failed = 0;
    for (const { id, reportId } of rows) {
      try {
        const changed = await transaction(this.db, async tx => {
          // Match the report-before-attachment lock order used by safety report uploads.
          await tx.$queryRaw`SELECT id FROM UserReport WHERE id = ${reportId} FOR UPDATE`;
          await tx.$queryRaw`SELECT id FROM ReportEvidence WHERE id = ${id} FOR UPDATE`;
          const row = await tx.reportEvidence.findUnique({ where: { id } });
          if (!row || row.reportId !== reportId || row.state !== "ATTACHED") return false;
          const report = await tx.userReport.findUnique({ where: { id: reportId }, select: { status: true, createdAt: true, resolvedAt: true } });
          if (!report || this.availability(report, row.createdAt, now).evidenceAvailability !== "expired") return false;
          await tx.adminAudit.create({ data: { administratorId, action: "DELETE_EXPIRED_REPORT_EVIDENCE", reportId, evidenceId: id } });
          await this.storage.remove(row.objectKey);
          await tx.reportEvidence.delete({ where: { id } });
          return true;
        });
        if (changed) removed++;
      } catch { failed++; } // Retain the record and retry uncertain removals.
    }
    return { eligible, removed, failed, retentionDays: this.retentionDays };
  }
}
