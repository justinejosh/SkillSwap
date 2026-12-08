import { KnoxiteLogo } from "@/app/components/KnoxiteLogo";
import { ArrowLeft, Clock3, Info } from "lucide-react";
import { LoadingContent } from "@/app/components/PageSkeleton";
import { AdvancedAssessmentScope } from "@/app/components/AdvancedAssessmentScope";
import { FormEvent, useContext, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { api, ApiError } from "@/app/lib/api";
import { Button } from "@/app/components/ui/button";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/app/components/ui/alert-dialog";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/app/components/ui/dialog";
import {
  AssessmentBadge,
  AssessmentLegend,
  AssessmentTier,
} from "@/app/components/AssessmentBadge";
import { restoreAssessmentDraft, saveAssessmentDraft } from "@/app/lib/assessmentDraft";
import { SessionTimeoutContext } from "@/app/components/SessionGuardian";
import { formatAssessmentQuestionText, syntheticAssessmentPrefix } from "@/app/lib/assessmentQuestionText";
import { assessmentStudyTopics } from "@/app/lib/assessmentOverview";
type Level = "BASIC" | "ADVANCED";
interface Availability {
  advancedAssessmentsEnabled?: boolean;
  offeringId: string;
  isActive?: boolean;
  skillName: string;
  tier: AssessmentTier;
  levels: {
    level: Level;
    supported: boolean;
    eligible: boolean;
    reason: string;
    activeAttemptId: string | null;
    nextEligibleAt: string | null;
    passingPercent: number | null;
    questionCount: number | null;
    durationMinutes?: number | null;
    learningOutcomes: string | null;
    attemptCount: number;
  }[];
  attempts: {
    id: string;
    level: Level;
    status: string;
    attemptNumber: number;
    earnedPoints: number | null;
    possiblePoints: number | null;
    startedAt: string;
  }[];
}
interface Attempt {
  assessmentRestricted?: boolean;
  restrictionReason?: string | null;
  id: string;
  offeringActive?: boolean;
  offeringId: string;
  skillName: string;
  level: Level;
  tier: AssessmentTier;
  status: string;
  assessmentVersion: number;
  learningOutcomes: string;
  passingPercent: number;
  expiresAt: string;
  earnedPoints: number | null;
  possiblePoints: number | null;
  score: number | null;
  advancedPromptDismissed: boolean;
  questions: {
    id: string;
    prompt: string;
    points: number;
    kind: string;
    options: { id: string; text: string }[];
  }[];
}
const primaryButtonClass = "bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500";
const secondaryButtonClass = "border-blue-200 bg-blue-50/80 text-blue-700 hover:bg-blue-100 hover:text-blue-800 dark:border-blue-800/80 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60 dark:hover:text-blue-200";

export default function AssessmentPage() {
  const sessionPolicyActive = useContext(SessionTimeoutContext);
  const { offeringId, attemptId } = useParams();
  const navigate = useNavigate();
  const { hash } = useLocation();
  const [availability, setAvailability] = useState<Availability | null>(null);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(Date.now());
  const [submitOpen, setSubmitOpen] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [checkRequired, setCheckRequired] = useState(false);
  const actionPending = useRef(false);
  const currentRoute = useRef("");
  const submitTrigger = useRef<HTMLButtonElement>(null);
  const badgesTrigger = useRef<HTMLButtonElement>(null);
  const history = useRef<HTMLElement>(null);
  currentRoute.current = attemptId || offeringId || "";
  useEffect(() => {
    if (hash === "#attempt-history" && !loading && history.current) {
      history.current.focus({ preventScroll: true });
      history.current.scrollIntoView({ block: "start" });
    }
  }, [hash, loading]);
  useEffect(() => {
    if (sessionPolicyActive && attempt) saveAssessmentDraft(attempt, answers);
  }, [sessionPolicyActive, attempt, answers]);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    let live = true;
    setLoading(true);
    setError("");
    setAttempt(null);
    setAvailability(null);
    setAnswers({});
    setSubmitOpen(false);
    setSubmitError("");
    setCheckRequired(false);
    const load = async () => {
      if (attemptId) {
        const a = await api<Attempt>(`/assessments/attempts/${attemptId}`);
        if (!live) return;
        setAttempt(a);
        setAnswers(restoreAssessmentDraft(a));
        const info = await api<Availability>(
          `/assessments/offerings/${a.offeringId}`,
        );
        if (!live) return;
        setAvailability(info);
      } else if (offeringId) {
        const info = await api<Availability>(
          `/assessments/offerings/${offeringId}`,
        );
        if (live) setAvailability(info);
      }
    };
    void load()
      .catch((e) => {
        if (live) setError(e.message);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [offeringId, attemptId]);
  function showError(e: any) {
    setError(
      e.message +
        (e instanceof ApiError && e.details?.nextEligibleAt
          ? ` Next eligible: ${new Date(e.details.nextEligibleAt).toLocaleString()}.`
          : ""),
    );
  }
  async function start(level: Level) {
    if (actionPending.current) return;
    actionPending.current = true;
    setBusy(true);
    setError("");
    try {
      const a = await api<Attempt>(
        `/assessments/offerings/${offeringId || attempt?.offeringId}/attempts`,
        { method: "POST", body: JSON.stringify({ level }) },
      );
      navigate(`/assessments/${a.id}`);
    } catch (e) {
      showError(e);
    } finally {
      actionPending.current = false;
      setBusy(false);
    }
  }
  function requestSubmit(event: FormEvent) {
    event.preventDefault();
    if (!canSubmit || actionPending.current) return;
    setSubmitError("");
    setSubmitOpen(true);
  }
  async function submit(checkOnly = false) {
    if (!attempt || actionPending.current || (!checkOnly &&
        (!canSubmit || checkRequired || Date.parse(attempt.expiresAt) <= Date.now()))) return;
    const id = attempt.id;
    const token = localStorage.getItem("knoxite_token");
    const isCurrent = () => currentRoute.current === id && localStorage.getItem("knoxite_token") === token;
    const path = `/assessments/attempts/${id}`;
    actionPending.current = true;
    setBusy(true);
    setSubmitError("");
    const reconcile = async () => {
      try {
        const current = await api<Attempt>(path, { signal: AbortSignal.timeout(10000) });
        if (!isCurrent() || current.id !== id) throw new Error("Could not verify this attempt.");
        setCheckRequired(false);
        if (current.status === "IN_PROGRESS") {
          setSubmitError("The server still shows this attempt in progress. Your answers are ready to submit again.");
          return;
        }
        setAttempt(current);
        saveAssessmentDraft(current, {});
        setSubmitOpen(false);
      } catch {
        if (isCurrent()) {
          setCheckRequired(true);
          setSubmitError("Submission could not be confirmed. Check the attempt status before trying to submit again.");
        }
      }
    };
    try {
      if (checkOnly) { await reconcile(); return; }
      const result = await api<Attempt>(
        `${path}/submit`,
        {
          method: "POST",
          signal: AbortSignal.timeout(15000),
          body: JSON.stringify({
            answers: attempt.questions.flatMap(question => question.options.some(option => option.id === answers[question.id])
              ? [{ questionId: question.id, optionId: answers[question.id] }] : []),
          }),
        },
      );
      if (!isCurrent()) return;
      if (result.id !== id || result.status === "IN_PROGRESS" || !result.status) { await reconcile(); return; }
      setAttempt(result);
      saveAssessmentDraft(result, {});
      setSubmitOpen(false);
    } catch (e) {
      if (isCurrent()) {
        if (!(e instanceof ApiError) || e.status >= 500 || e.status === 409) await reconcile();
        else setSubmitError(e.message);
      }
    } finally {
      actionPending.current = false;
      setBusy(false);
    }
  }
  const remaining = attempt
    ? Math.max(
        0,
        Math.ceil((new Date(attempt.expiresAt).getTime() - now) / 1000),
      )
    : 0;
  const answered = attempt?.questions.filter(q => q.options.some(o => o.id === answers[q.id])).length ?? 0;
  const unanswered = (attempt?.questions.length ?? 0) - answered;
  const canSubmit = attempt?.status === "IN_PROGRESS" && !attempt.assessmentRestricted && attempt.offeringActive !== false && remaining > 0;
  const synthetic = !!attempt && (attempt.learningOutcomes?.includes(syntheticAssessmentPrefix) || attempt.questions.some(q => q.prompt.startsWith(syntheticAssessmentPrefix)));
  const studyTopics = availability ? assessmentStudyTopics(availability.skillName) : [];
  return (
    <main className="knoxite-surface min-h-screen p-4 text-slate-900 dark:text-slate-100">
      <div className="mx-auto max-w-3xl space-y-5">
        <header className="knoxite-student-header">
          <div className="flex min-w-0 items-center gap-2">
            <Button asChild variant="ghost" size="icon" className="knoxite-student-back">
              <Link to="/my-skills" aria-label="Back to My Skills"><ArrowLeft className="size-5" aria-hidden="true" /></Link>
            </Button>
            <KnoxiteLogo className="size-9" />
            <span className="min-w-0 text-xl font-black tracking-tight">Skill Assessment</span>
          </div>
        </header>
        <div className="space-y-6 rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-8 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold capitalize">
            {attempt?.skillName ||
              availability?.skillName ||
              "Skill assessment"}
          </h1>
          {(!attempt || attempt.status === "IN_PROGRESS") && (attempt || availability) && <AssessmentBadge tier={attempt?.tier || availability!.tier} />}
          </div>
          {error && (
            <p
              role="alert"
              className="rounded-xl border border-red-300 bg-red-50/70 p-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
            >
              {error}
            </p>
          )}
          {loading && <LoadingContent layout={attemptId ? "questions" : "assessment"} label="Loading assessment..." />}
          {(attempt?.offeringActive === false || availability?.isActive === false) && (
            <p role="status">This teaching skill was removed. Your history and earned tier are retained. Restore the skill in My Skills before continuing an assessment.</p>
          )}
          {attempt?.level === "ADVANCED" && attempt.status === "IN_PROGRESS" && !attempt.assessmentRestricted && <AdvancedAssessmentScope />}
          {attempt ? (
            attempt.status === "IN_PROGRESS" ? (
              attempt.assessmentRestricted ? <p role="status" aria-label="Assessment access restriction" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">{attempt.restrictionReason} Your saved attempt is retained. No questions or grading are available while access is restricted.</p> :
              <form onSubmit={requestSubmit} className="space-y-7">
                <div className="sticky top-0 z-10 -mx-2 space-y-3 border-b border-slate-200 bg-white px-2 py-3 dark:border-slate-700 dark:bg-slate-900" aria-label="Assessment progress">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      <p className="font-medium text-slate-900 dark:text-slate-100">{attempt.level === "BASIC" ? "Basic knowledge assessment" : "Advanced applied assessment"}</p>
                      <p>Version {attempt.assessmentVersion} · {attempt.questions.length} questions · Pass at {attempt.passingPercent}%</p>
                    </div>
                    <div role="timer" aria-label="Time remaining" className={`flex shrink-0 items-center gap-2 rounded-lg border px-3 py-2 ${remaining <= 60 ? "border-red-300 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200" : remaining <= 300 ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200" : "border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-200"}`}>
                      <Clock3 className="size-4" aria-hidden="true" />
                      <div><p className="text-xs font-medium">Time Remaining</p><p className="text-xl font-semibold tabular-nums">{String(Math.floor(remaining / 60)).padStart(2, "0")}:{String(remaining % 60).padStart(2, "0")}</p></div>
                    </div>
                  </div>
                  <div>
                    <p className="mb-1.5 text-sm text-slate-600 dark:text-slate-300" aria-live="polite">{answered} of {attempt.questions.length} questions answered</p>
                    <div role="progressbar" aria-label="Answered questions" aria-valuemin={0} aria-valuemax={attempt.questions.length} aria-valuenow={answered} className="h-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                      <div className="h-full bg-blue-600 dark:bg-blue-400" style={{ width: `${attempt.questions.length ? answered / attempt.questions.length * 100 : 0}%` }} />
                    </div>
                  </div>
                </div>
                {synthetic && <p role="note" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">Sandbox assessment · Test content has not been subject-reviewed.</p>}
                {!remaining && <p role="alert">This attempt has expired. Refresh to view your retake eligibility.</p>}
                <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  Select one answer per question. Submission is final. Refreshing keeps the same deadline; unsent selections {sessionPolicyActive ? "are saved in this tab until expiry or logout." : "may need to be selected again."}
                </p>
                {attempt.questions.map((q, index) => (
                  <fieldset
                    key={q.id}
                    disabled={busy || !remaining || attempt.offeringActive === false}
                    className="min-w-0 space-y-3 rounded-xl border border-slate-200 p-4 sm:p-5 dark:border-slate-700"
                  >
                    <legend className="max-w-full whitespace-pre-wrap px-1 text-base leading-relaxed font-semibold [overflow-wrap:anywhere]">
                      <span className="mb-1 block text-sm font-medium text-slate-600 dark:text-slate-300">Question {index + 1}</span>
                      {formatAssessmentQuestionText(q.prompt)}
                    </legend>
                    {q.options.map((option) => (
                      <label
                        key={option.id}
                        className={`flex min-h-12 items-start gap-3 rounded-lg border p-3 text-sm leading-relaxed focus-within:ring-2 focus-within:ring-blue-600 focus-within:ring-offset-2 dark:focus-within:ring-blue-400 dark:focus-within:ring-offset-slate-900 ${busy || !remaining || attempt.offeringActive === false ? "cursor-default opacity-70" : "cursor-pointer"} ${answers[q.id] === option.id ? "border-blue-500 bg-blue-50 dark:border-blue-400 dark:bg-blue-950" : "border-slate-200 hover:border-slate-400 hover:bg-slate-50 dark:border-slate-700 dark:hover:border-slate-500 dark:hover:bg-slate-800"}`}
                      >
                        <input
                          className="mt-1 size-4 shrink-0 accent-blue-600 dark:accent-blue-400"
                          type="radio"
                          name={q.id}
                          value={option.id}
                          checked={answers[q.id] === option.id}
                          onChange={() => setAnswers((a) => {
                            const next = { ...a, [q.id]: option.id };
                            if (sessionPolicyActive) saveAssessmentDraft(attempt, next);
                            return next;
                          })}
                        />
                        <span className="min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere]">
                          {option.text}
                        </span>
                      </label>
                    ))}
                  </fieldset>
                ))}
                <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-5 dark:border-slate-700">
                  <div className="text-sm"><p className="font-medium">{answered} of {attempt.questions.length} answered</p><p className="mt-1 text-slate-600 dark:text-slate-300">Review your answers before submitting.</p></div>
                  <Button ref={submitTrigger} type="submit" className={`w-full rounded-lg sm:w-auto ${primaryButtonClass}`} disabled={busy || !canSubmit}>
                    {busy ? "Submitting..." : "Submit Assessment"}
                  </Button>
                </footer>
              </form>
            ) : (
              <div className="space-y-4" role="status">
                <h2 className="text-xl font-semibold">
                  {attempt.status === "PASSED"
                    ? "Assessment Passed"
                    : attempt.status === "EXPIRED"
                      ? "Attempt expired"
                      : "Passing threshold not reached"}
                </h2>
                {attempt.score !== null && (
                  <p>
                    {attempt.earnedPoints}/{attempt.possiblePoints} points (
                    {attempt.score.toFixed(1)}%). Passing score{" "}
                    {attempt.passingPercent}%.
                  </p>
                )}
                {attempt.tier !== "NOT_ASSESSED" && <p className="flex flex-wrap items-center gap-2 text-sm">
                  {attempt.status === "PASSED" && !(attempt.level === "BASIC" && attempt.tier === "VERIFIED") ? "Badge earned" : "Current badge"} <AssessmentBadge tier={attempt.tier} />
                </p>}
                <div className="flex flex-wrap gap-2">
                <Button className={primaryButtonClass} onClick={() => navigate("/my-skills")}>Back to My Skills</Button>
                <Button
                  variant="outline"
                  className={secondaryButtonClass}
                  onClick={() =>
                    navigate(`/assessments/offerings/${attempt.offeringId}#attempt-history`)
                  }
                >
                  View attempt history
                </Button>
                </div>
              </div>
            )
          ) : (
            availability && (
              <>
                  {availability.levels.filter(level => level.level === "BASIC").map((level) => (
                    <section
                      key={level.level}
                      className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40"
                    >
                      <h2 className="font-bold">
                        Basic → Amateur
                      </h2>
                      {level.supported && <>
                        <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                          Check your understanding of the fundamentals for this skill.
                        </p>
                        {level.learningOutcomes?.includes(syntheticAssessmentPrefix) && (
                          <p role="note" className="text-sm text-amber-800 dark:text-amber-200">
                            Sandbox assessment · Test content has not been subject-reviewed.
                          </p>
                        )}
                        {studyTopics.length > 0 && <div className="space-y-1.5">
                          <h3 className="text-sm font-semibold">Topics to review</h3>
                          <ul className="flex flex-wrap gap-1.5">
                            {studyTopics.map(topic => <li key={topic} className="rounded-md bg-blue-50 px-2 py-1 text-xs font-medium text-blue-800 dark:bg-blue-950/60 dark:text-blue-200">{topic}</li>)}
                          </ul>
                        </div>}
                        <dl role="group" aria-label="Assessment format" className="grid grid-cols-2 gap-3 border-t border-slate-200 pt-3 text-sm sm:grid-cols-4 dark:border-slate-700">
                          {level.questionCount != null && <div><dt className="text-slate-600 dark:text-slate-300">Questions</dt><dd className="font-semibold">{level.questionCount}</dd></div>}
                          {level.passingPercent != null && <div><dt className="text-slate-600 dark:text-slate-300">Passing score</dt><dd className="font-semibold">{level.passingPercent}%</dd></div>}
                          <div><dt className="text-slate-600 dark:text-slate-300">Level</dt><dd className="font-semibold">Basic</dd></div>
                          {level.durationMinutes != null && <div><dt className="text-slate-600 dark:text-slate-300">Duration</dt><dd className="font-semibold">{level.durationMinutes} min</dd></div>}
                        </dl>
                      </>}
                      <p className="text-sm text-slate-700 dark:text-slate-200">{level.reason}</p>
                      {level.nextEligibleAt && (
                        <p className="text-sm">
                          Next eligible:{" "}
                          {new Date(level.nextEligibleAt).toLocaleString()}
                        </p>
                      )}
                      {level.supported && <Button
                        className={`w-full ${primaryButtonClass}`}
                        disabled={!level.eligible || busy}
                        onClick={() => level.activeAttemptId ? navigate(`/assessments/${level.activeAttemptId}`) : void start("BASIC")}
                      >
                        {level.activeAttemptId
                          ? "Resume assessment"
                          : "Start assessment"}
                      </Button>}
                    </section>
                  ))}
                {availability.levels.some(level => level.level === "BASIC" && level.supported) && (
                  <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    Up to three starts per skill and level in seven days. Failed or expired attempts have a 24-hour cooldown.
                    Removing a skill does not reset attempts.
                  </p>
                )}
                <section ref={history} id="attempt-history" tabIndex={-1} className="border-t border-slate-100 pt-5 dark:border-slate-800">
                  <h2 className="mb-3 text-lg font-bold">
                    Your assessment history
                  </h2>
                  {!availability.attempts.length ? (
                    <p>No attempts yet.</p>
                  ) : (
                    <ul className="space-y-2">
                      {availability.attempts.map((a) => (
                        <li key={a.id}>
                          <Link
                            className="text-blue-700 underline dark:text-blue-300"
                            to={`/assessments/${a.id}`}
                          >
                            {a.level} attempt {a.attemptNumber}:{" "}
                            {a.status.replaceAll("_", " ")}
                          </Link>
                          <span className="ml-2 text-sm">
                            {new Date(a.startedAt).toLocaleDateString()}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </>
            )
          )}
          {attempt?.status !== "IN_PROGRESS" && <Dialog>
            <DialogTrigger asChild><Button ref={badgesTrigger} type="button" variant="outline" className={secondaryButtonClass}><Info aria-hidden="true" />About badges</Button></DialogTrigger>
            <DialogContent onCloseAutoFocus={event => { event.preventDefault(); badgesTrigger.current?.focus({ preventScroll: true }); }}>
              <DialogHeader><DialogTitle>About badges</DialogTitle><DialogDescription>Assessment badges mark progress for a teaching skill.</DialogDescription></DialogHeader>
              <AssessmentLegend />
              <DialogFooter><DialogClose asChild><Button className={primaryButtonClass}>Done</Button></DialogClose></DialogFooter>
            </DialogContent>
          </Dialog>}
        </div>
      </div>
      <AlertDialog open={submitOpen} onOpenChange={open => { if (!actionPending.current) setSubmitOpen(open); }}>
        <AlertDialogContent onCloseAutoFocus={event => { event.preventDefault(); submitTrigger.current?.focus({ preventScroll: true }); }}>
          <AlertDialogHeader>
            <AlertDialogTitle>Submit assessment?</AlertDialogTitle>
            <AlertDialogDescription>
              You have answered {answered} of {attempt?.questions.length ?? 0} questions. Review your answers before submitting.
              {unanswered > 0 && ` ${unanswered} unanswered ${unanswered === 1 ? "question will" : "questions will"} receive zero points.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {!remaining && <p role="status">This attempt has expired.</p>}
          {submitError && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{submitError}</p>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Review answers</AlertDialogCancel>
            <Button type="button" className={primaryButtonClass} disabled={busy || (!checkRequired && !canSubmit)} onClick={() => void submit(checkRequired)}>
              {busy ? checkRequired ? "Checking status…" : "Submitting…" : checkRequired ? "Check submission status" : "Submit assessment"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}
