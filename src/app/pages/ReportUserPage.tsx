import { ReportImageInput, submitReportImage, useReportImage } from "@/app/components/ReportImageInput";
import { KnoxiteLogo } from "@/app/components/KnoxiteLogo";
import { ArrowLeft } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { api, ApiError } from "@/app/lib/api";
import { Button } from "@/app/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/app/components/ui/avatar";
import { useVerifiedUser } from "@/app/components/AuthGuard";
import type { PublicProfile } from "./PublicProfilePage";

type ReportTarget = Pick<PublicProfile, "id" | "name" | "avatarUrl" | "program" | "yearLevel" | "department">;
type TargetLookup = { kind: "loading" | "invalid" | "unavailable" } | { kind: "ready"; profile: ReportTarget };

export default function ReportUserPage() {
  const [params] = useSearchParams();
  const ids = params.getAll("userId");
  const targetId = ids.length === 1 ? ids[0].trim() : "";
  return <ReportForm key={JSON.stringify(ids)} targetId={targetId} hasTarget={ids.length > 0} />;
}

function ReportForm({ targetId, hasTarget }: { targetId: string; hasTarget: boolean }) {
  const student = useVerifiedUser();
  const isSelf = !!student && targetId.toLowerCase() === student.id.toLowerCase();
  const validTargetId = !!targetId && targetId.length <= 191 && targetId !== "." && targetId !== "..";
  const [lookup, setLookup] = useState<TargetLookup>({ kind: "loading" });
  const [lookupAttempt, setLookupAttempt] = useState(0);
  const target = lookup.kind === "ready" && validTargetId && !isSelf && student?.role === "USER" ? lookup.profile : null;
  const [reason, setReason] = useState("NO_SHOW");
  const [description, setDescription] = useState("");
  const [reports, setReports] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const evidence = useReportImage();

  useEffect(() => {
    if (!validTargetId || isSelf || student?.role !== "USER") return;
    const controller = new AbortController();
    api<ReportTarget>(`/users/${encodeURIComponent(targetId)}/profile`, { signal: controller.signal })
      .then(profile => {
        if (controller.signal.aborted) return;
        if (typeof profile?.id !== "string" || profile.id.toLowerCase() !== targetId.toLowerCase() ||
            typeof profile.name !== "string" || !profile.name.trim()) {
          setLookup({ kind: "unavailable" });
          return;
        }
        setLookup({ kind: "ready", profile });
      })
      .catch(error => {
        if (!controller.signal.aborted) setLookup({ kind: error instanceof ApiError && error.status === 404 ? "invalid" : "unavailable" });
      });
    return () => controller.abort();
  }, [targetId, validTargetId, isSelf, student?.role, lookupAttempt]);

  const load = () => api<any[]>("/reports").then(setReports);

  useEffect(() => {
    void load().catch((e) => setError(e.message));
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!target || busy || evidence.checking || evidence.error) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (evidence.image) {
        const form = new FormData();
        form.set("targetId", target.id);
        form.set("reason", reason);
        form.set("description", description);
        form.set("evidence", evidence.image);
        await submitReportImage("/reports", form);
      } else {
        await api("/reports", {
          method: "POST",
          body: JSON.stringify({ targetId: target.id, reason, description }),
        });
      }
      setNotice("Report saved for administrator review.");
      setDescription("");
      evidence.remove();
      void load().catch(() => setError("Report saved. Could not refresh report history."));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const targetAcademic = target && [target.program?.label, target.yearLevel?.name, target.department?.name].filter(Boolean).join(" · ");

  return (
    <main className="knoxite-surface min-h-screen text-slate-900 dark:text-slate-100 font-sans flex flex-col relative overflow-x-hidden transition-colors duration-200">
      <div className="sticky top-4 z-30 px-4 sm:px-6">
        <header className="knoxite-student-header max-w-2xl mx-auto">
          <div className="flex items-center gap-2.5">
            <Button
              asChild
              variant="ghost"
              size="icon"
              className="knoxite-student-back text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-800 hover:text-blue-700 transition-colors shrink-0"
              title="Back to Dashboard"
            >
              <Link to="/dashboard">
                <ArrowLeft className="size-5" aria-hidden="true" />
              </Link>
            </Button>

            <div className="h-5 w-[1px] bg-slate-200 dark:bg-slate-800 mx-0.5 hidden sm:block" />

            <Link
              to="/dashboard"
              aria-label="Knoxite dashboard"
              className="flex items-center gap-2.5 rounded-lg"
            >
              <KnoxiteLogo className="size-9" />
              <span className="text-xl font-black text-slate-900 dark:text-white tracking-tight">
                Report Concern
              </span>
            </Link>
          </div>
        </header>
      </div>

      <div className="mx-auto max-w-2xl w-full px-4 sm:px-6 pt-7 pb-20 space-y-6">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            Report a concern
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Flag a swap issue, safety concern, or policy violation for administrator review.
          </p>
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50/80 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300"
          >
            {error}
          </p>
        )}
        {notice && (
          <p
            role="status"
            className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-sm font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200"
          >
            {notice}
          </p>
        )}
        <form
          onSubmit={submit}
          className="space-y-4 rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-7 shadow-xs dark:border-slate-800 dark:bg-slate-900"
        >
          <section aria-label="Reported student" className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">Reported student</h2>
            {target ? <div className="flex items-center gap-3">
              <Avatar className="size-11 rounded-xl">
                <AvatarImage src={target.avatarUrl ?? undefined} alt="" referrerPolicy="no-referrer" className="object-cover" />
                <AvatarFallback aria-hidden="true" className="rounded-xl bg-blue-100 font-bold text-blue-800 dark:bg-blue-950 dark:text-blue-200">
                  {target.name.trim()[0].toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 break-words">
                <p className="text-sm font-semibold">{target.name}</p>
                {targetAcademic && <p className="text-xs text-slate-600 dark:text-slate-300">{targetAcademic}</p>}
              </div>
            </div> : <p role="status" className="text-sm text-slate-600 dark:text-slate-300">
              {!hasTarget ? "Open the student's profile and select Report a concern to start a report." :
                isSelf ? "You cannot report your own account. Your earlier reports remain available below." :
                !validTargetId || lookup.kind === "invalid" ? "This report link does not identify a student you can report. Start again from the student's profile." :
                student?.role !== "USER" ? "Only signed-in students can file a report." :
                lookup.kind === "unavailable" ? "We couldn't load this student's profile." : "Loading student profile…"}
            </p>}
            {lookup.kind === "unavailable" && (
              <Button type="button" variant="outline" size="sm" onClick={() => {
                setLookup({ kind: "loading" });
                setLookupAttempt(attempt => attempt + 1);
              }}>Retry profile lookup</Button>
            )}
          </section>

          <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Reason
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white p-2.5 text-sm font-normal text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="NO_SHOW">No-show</option>
              <option value="HARASSMENT">Harassment</option>
              <option value="PROFILE_PICTURE">Inappropriate profile picture</option>
              <option value="MISREPRESENTATION">Misrepresentation</option>
              <option value="OTHER">Other</option>
            </select>
          </label>

          <div className="block">
            <label
              htmlFor="report-description"
              className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300"
            >
              Description
            </label>
            <textarea
              id="report-description"
              required
              maxLength={4000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1.5 min-h-32 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          {evidence.available ? (
            <ReportImageInput selection={evidence} disabled={busy} />
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {evidence.capability === "checking" ? "Checking whether you can attach a photo."
                : evidence.capability === "disabled" ? "Photo attachments are turned off."
                : "We could not check whether you can attach a photo."} You can still submit a text-only report.
            </p>
          )}

          <Button
            disabled={busy || !target || evidence.checking || !!evidence.error}
            className="bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-xs"
          >
            {busy ? "Saving..." : "Submit Report"}
          </Button>
        </form>

        <section className="space-y-3">
          <h2 className="text-lg font-bold">Your reports</h2>
          {!reports.length && (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No reports filed.
            </p>
          )}
          {reports.map((r) => (
            <article
              key={r.id}
              className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900 space-y-1"
            >
              <p className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                {r.target.name} · {r.reason.replaceAll("_", " ")} · {r.status}
              </p>
              <p className="whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-200">
                {r.description}
              </p>
              {r.resolution && (
                <p className="mt-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                  Resolution: {r.resolution}
                </p>
              )}
            </article>
          ))}
        </section>
      </div>
    </main>
  );
}
