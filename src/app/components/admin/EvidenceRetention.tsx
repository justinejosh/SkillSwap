import { useRef, useState, type FormEvent } from "react";
import { api } from "@/app/lib/api";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import { ReportEvidencePreview } from "./ReportEvidencePreview";

type Hold = { revision: string; reason: string; reviewAt: string; appliedByName?: string | null; appliedAt: string; reviewOverdue: boolean };
type HoldAction = "apply" | "review" | "modify" | "release";
type Report = {
  id: string; reason: string; target: { name: string }; description: string; status: string; resolvedAt?: string | null;
  evidenceAvailability?: "available" | "expired" | "disabled"; evidenceExpiresAt?: string | null; evidenceHold?: Hold | null;
};
const labels = { apply: "Apply retention hold", review: "Record hold review", modify: "Edit retention hold", release: "Release retention hold" };
const success = { apply: "Retention hold applied.", review: "Retention hold review recorded.", modify: "Retention hold updated.", release: "Retention hold released." };
const retentionDate = (value: string) => new Date(value).toLocaleString();

export function EvidenceRetention({ report, busy, action }: {
  report: Report; busy: boolean; action: (work: () => Promise<unknown>, message: string) => Promise<void>;
}) {
  const [edit, setEdit] = useState<{ mode: HoldAction; revision?: string } | null>(null);
  const [reason, setReason] = useState("");
  const [reviewDate, setReviewDate] = useState("");
  const [error, setError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const hold = report.evidenceHold;
  if (hold === undefined) return <ReportEvidencePreview report={report} />;

  const start = (mode: HoldAction) => {
    setReason(mode === "modify" ? hold?.reason ?? "" : "");
    setReviewDate(mode === "modify" ? hold?.reviewAt.slice(0, 10) ?? "" : "");
    setError("");
    setEdit({ mode, revision: hold?.revision });
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!edit || busy || !reason.trim() || (edit.mode !== "release" && !reviewDate)) return;
    setError("");
    void action(async () => {
      try {
        await api(`/admin/reports/${encodeURIComponent(report.id)}/evidence-hold`, { method: "PATCH", body: JSON.stringify({
          action: edit.mode, revision: edit.revision, reason, reviewDate: edit.mode === "release" ? undefined : reviewDate,
        }) });
        setEdit(null);
      } catch (failure) {
        setError(failure instanceof Error ? failure.message : "The hold could not be updated.");
        throw failure;
      }
    }, success[edit.mode]);
  };

  return <section aria-label="Evidence retention" className="space-y-3 rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/60 sm:p-4">
    <h4 ref={heading} tabIndex={-1} className="font-semibold">Evidence retention</h4>
    {report.evidenceAvailability === "available" && <p className="text-slate-600 dark:text-slate-300">Photo available for administrator review.</p>}
    <ReportEvidencePreview report={report} />
    <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      <div><dt className="text-slate-600 dark:text-slate-300">Report resolved</dt><dd>{report.status === "PENDING" ? "Awaiting resolution" : report.resolvedAt ? retentionDate(report.resolvedAt) : "Resolution date unavailable"}</dd></div>
      <div><dt className="text-slate-600 dark:text-slate-300">Ordinary expiration</dt><dd>{report.evidenceExpiresAt ? retentionDate(report.evidenceExpiresAt) : "No expiration date recorded"}</dd></div>
      <div><dt className="text-slate-600 dark:text-slate-300">Retention hold</dt><dd>{hold ? "Active" : "No active hold"}</dd></div>
      {hold && <div><dt className="text-slate-600 dark:text-slate-300">Next review (UTC)</dt><dd>{hold.reviewAt.slice(0, 10)}{hold.reviewOverdue && <span className="ml-2 font-semibold text-amber-800 dark:text-amber-300">Review overdue</span>}</dd></div>}
      {hold && <div className="min-w-0 sm:col-span-2"><dt className="text-slate-600 dark:text-slate-300">Reason for retention</dt><dd className="whitespace-pre-wrap break-words">{hold.reason}</dd><dd className="mt-1 break-words text-xs text-slate-600 dark:text-slate-300">Applied {retentionDate(hold.appliedAt)} · {hold.appliedByName || "Administrator name unavailable"}</dd></div>}
    </dl>
    {report.evidenceAvailability !== "disabled" && <div className="flex flex-wrap gap-2">
      {(hold ? ["review", "modify", "release"] as const : ["apply"] as const).map(mode =>
        <Button key={mode} type="button" variant="outline" size="sm" disabled={busy} onClick={event => { trigger.current = event.currentTarget; start(mode); }}>{labels[mode]}</Button>)}
    </div>}
    <Dialog open={!!edit} onOpenChange={open => { if (!open && !busy) setEdit(null); }}>
      <DialogContent onCloseAutoFocus={event => {
        event.preventDefault();
        const button = trigger.current;
        (button?.isConnected && !button.disabled ? button : heading.current)?.focus();
      }}>
        {edit && <form onSubmit={submit} className="space-y-4">
          <DialogHeader><DialogTitle>{labels[edit.mode]}</DialogTitle><DialogDescription>{edit.mode === "release"
            ? "The original expiration date still applies. Evidence already past that date becomes eligible for removal."
            : "An active hold protects the photo from ordinary removal. A review date never releases the hold by itself."}</DialogDescription></DialogHeader>
          <label className="block space-y-1 text-sm"><span>{edit.mode === "apply" || edit.mode === "modify" ? "Reason for retention" : "Decision reason"}</span><Textarea required maxLength={200} value={reason} disabled={busy} onChange={e => setReason(e.target.value)} /></label>
          {edit.mode !== "release" && <label className="block space-y-1 text-sm"><span>Next review date (UTC)</span><Input type="date" required min={new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)} value={reviewDate} disabled={busy} onChange={e => setReviewDate(e.target.value)} /></label>}
          {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
          <DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={() => setEdit(null)}>Cancel</Button><Button type="submit" disabled={busy || !reason.trim() || (edit.mode !== "release" && !reviewDate)}>{labels[edit.mode]}</Button></DialogFooter>
        </form>}
      </DialogContent>
    </Dialog>
  </section>;
}
