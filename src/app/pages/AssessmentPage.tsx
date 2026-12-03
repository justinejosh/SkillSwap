import { ArrowLeft } from "lucide-react";
import { LoadingContent } from "@/app/components/PageSkeleton";
import { FormEvent, useContext, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { api, ApiError } from "@/app/lib/api";
import { Button } from "@/app/components/ui/button";
import {
  AssessmentBadge,
  AssessmentTier,
} from "@/app/components/AssessmentBadge";
import {
  restoreAssessmentDraft,
  saveAssessmentDraft,
} from "@/app/lib/assessmentDraft";
import { SessionTimeoutContext } from "@/app/components/SessionGuardian";

type Level = "BASIC" | "ADVANCED";

interface Availability {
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

const primaryButtonClass =
  "bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500";

const secondaryButtonClass =
  "border-blue-200 bg-blue-50/80 text-blue-700 hover:bg-blue-100 hover:text-blue-800 dark:border-blue-800/80 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60 dark:hover:text-blue-200";

export default function AssessmentPage() {
  const sessionPolicyActive = useContext(SessionTimeoutContext);
  const { offeringId, attemptId } = useParams();
  const navigate = useNavigate();
  const [availability, setAvailability] = useState<Availability | null>(null);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(Date.now());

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
      setBusy(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!attempt) return;
    const missing = attempt.questions.length - Object.keys(answers).length;
    if (
      !window.confirm(
        missing
          ? `${missing} unanswered question(s) will receive zero points. Submit this attempt?`
          : "Submit your assessment for final grading?",
      )
    )
      return;
    setBusy(true);
    setError("");
    try {
      const result = await api<Attempt>(
        `/assessments/attempts/${attempt.id}/submit`,
        {
          method: "POST",
          body: JSON.stringify({
            answers: Object.entries(answers).map(([questionId, optionId]) => ({
              questionId,
              optionId,
            })),
          }),
        },
      );
      setAttempt(result);
      saveAssessmentDraft(result, {});
      const info = await api<Availability>(
        `/assessments/offerings/${result.offeringId}`,
      );
      setAvailability(info);
    } catch (e) {
      showError(e);
    } finally {
      setBusy(false);
    }
  }

  const remaining = attempt
    ? Math.max(
        0,
        Math.ceil((new Date(attempt.expiresAt).getTime() - now) / 1000),
      )
    : 0;

  const basicLevels =
    availability?.levels.filter((level) => level.level === "BASIC") || [];
  const basicAttempts =
    availability?.attempts.filter((a) => a.level === "BASIC") || [];

  return (
    <main className="min-h-screen knoxite-surface p-4 text-slate-900 dark:text-slate-100">
      <div className="mx-auto max-w-3xl space-y-5">
        <Button
          asChild
          variant="outline"
          size="sm"
          className={`rounded-lg ${secondaryButtonClass}`}
        >
          <Link to="/my-skills">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to My Skills
          </Link>
        </Button>

        <div className="space-y-6 rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-8 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-2xl font-bold capitalize">
              {attempt?.skillName ||
                availability?.skillName ||
                "Skill assessment"}
            </h1>
            {(attempt || availability) && (
              <AssessmentBadge tier={attempt?.tier || availability!.tier} />
            )}
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-red-300 bg-red-50/70 p-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
            >
              {error}
            </p>
          )}

          {loading && (
            <LoadingContent layout="form" label="Loading assessment..." />
          )}

          {(attempt?.offeringActive === false ||
            availability?.isActive === false) && (
            <p
              role="status"
              className="rounded-xl border border-amber-300 bg-amber-50/70 p-3 text-sm text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200"
            >
              This teaching skill was removed. Your history and earned tier are
              retained. Restore the skill in My Skills before continuing an
              assessment.
            </p>
          )}

          {attempt?.learningOutcomes && (
            <p className="whitespace-pre-wrap text-sm text-slate-600 dark:text-slate-300">
              <strong className="text-slate-900 dark:text-white">
                Learning outcomes for version {attempt.assessmentVersion}:
              </strong>{" "}
              {attempt.learningOutcomes}
            </p>
          )}

          {attempt ? (
            attempt.status === "IN_PROGRESS" ? (
              <form onSubmit={submit} className="space-y-7">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/80 px-4 py-3 text-sm dark:border-slate-800 dark:bg-slate-800/50">
                  <p className="flex flex-wrap items-center gap-y-1 text-slate-600 dark:text-slate-300">
                    <span>Basic knowledge assessment</span>
                    <span
                      aria-hidden="true"
                      className="mx-2 text-slate-300 dark:text-slate-700"
                    >
                      |
                    </span>
                    <span>Version {attempt.assessmentVersion}</span>
                    <span
                      aria-hidden="true"
                      className="mx-2 text-slate-300 dark:text-slate-700"
                    >
                      |
                    </span>
                    <span>Passing threshold {attempt.passingPercent}%</span>
                  </p>
                  <p
                    role="timer"
                    aria-label="Time remaining"
                    className="font-mono font-bold text-blue-600 dark:text-blue-400"
                  >
                    {Math.floor(remaining / 60)}:
                    {String(remaining % 60).padStart(2, "0")}
                  </p>
                </div>

                {!remaining && (
                  <p
                    role="alert"
                    className="text-sm font-medium text-red-700 dark:text-red-300"
                  >
                    This attempt has expired. Refresh to view your retake
                    eligibility.
                  </p>
                )}

                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Starting an attempt counts toward the retake limit. Refreshing
                  keeps the same questions and deadline; unsent answer
                  selections{" "}
                  {sessionPolicyActive
                    ? "are saved in this tab until the attempt expires or you log out."
                    : "may need to be selected again."}
                </p>

                {attempt.questions.map((q, index) => (
                  <fieldset
                    key={q.id}
                    disabled={
                      busy || !remaining || attempt.offeringActive === false
                    }
                    className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700"
                  >
                    <legend className="max-w-full whitespace-pre-wrap break-words px-1 font-semibold">
                      {index + 1}. {q.prompt}
                    </legend>
                    {q.options.map((option) => (
                      <label
                        key={option.id}
                        className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 p-3 hover:bg-slate-50/70 focus-within:ring-2 focus-within:ring-blue-600 dark:border-slate-700 dark:hover:bg-slate-800/50"
                      >
                        <input
                          className="mt-1"
                          type="radio"
                          name={q.id}
                          value={option.id}
                          checked={answers[q.id] === option.id}
                          onChange={() =>
                            setAnswers((a) => {
                              const next = { ...a, [q.id]: option.id };
                              if (sessionPolicyActive)
                                saveAssessmentDraft(attempt, next);
                              return next;
                            })
                          }
                        />
                        <span className="whitespace-pre-wrap break-words">
                          {option.text}
                        </span>
                      </label>
                    ))}
                  </fieldset>
                ))}

                <Button
                  type="submit"
                  className={primaryButtonClass}
                  disabled={
                    busy || !remaining || attempt.offeringActive === false
                  }
                >
                  {busy ? "Submitting..." : "Submit Assessment"}
                </Button>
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
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    {attempt.earnedPoints}/{attempt.possiblePoints} points (
                    {attempt.score.toFixed(1)}%)
                    <span
                      aria-hidden="true"
                      className="mx-2 text-slate-300 dark:text-slate-700"
                    >
                      |
                    </span>
                    Passing threshold: {attempt.passingPercent}%
                  </p>
                )}
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Your current skill tier is{" "}
                  <strong className="text-slate-900 dark:text-white">
                    {attempt.tier === "NOT_ASSESSED"
                      ? "Not Assessed"
                      : "Amateur"}
                  </strong>
                  . Previously earned tiers are preserved.
                </p>
                <Button
                  variant="outline"
                  className={secondaryButtonClass}
                  onClick={() =>
                    navigate(`/assessments/offerings/${attempt.offeringId}`)
                  }
                >
                  View assessment eligibility and history
                </Button>
              </div>
            )
          ) : (
            availability && (
              <>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Up to three starts per skill in seven days. Failed or expired
                  attempts have a 24-hour cooldown. Removing a skill does not
                  reset attempts.
                </p>

                <div className="space-y-4">
                  {basicLevels.map((level) => (
                    <section
                      key={level.level}
                      className="space-y-3 rounded-xl border border-slate-200/90 bg-slate-50/60 p-5 dark:border-slate-800 dark:bg-slate-800/40"
                    >
                      <h2 className="font-bold text-slate-900 dark:text-white">
                        Basic → Amateur
                      </h2>
                      <p className="text-sm text-slate-600 dark:text-slate-300">
                        {level.reason}
                      </p>
                      {level.learningOutcomes && (
                        <p className="whitespace-pre-wrap text-sm text-slate-600 dark:text-slate-300">
                          <strong className="text-slate-900 dark:text-white">
                            Learning outcomes:
                          </strong>{" "}
                          {level.learningOutcomes}
                        </p>
                      )}
                      {level.passingPercent !== null && (
                        <p className="text-sm text-slate-600 dark:text-slate-300">
                          Passing threshold: {level.passingPercent}%
                          <span
                            aria-hidden="true"
                            className="mx-2 text-slate-300 dark:text-slate-700"
                          >
                            |
                          </span>
                          {level.questionCount} items
                        </p>
                      )}
                      {level.nextEligibleAt && (
                        <p className="text-sm text-slate-600 dark:text-slate-300">
                          Next eligible:{" "}
                          {new Date(level.nextEligibleAt).toLocaleString()}
                        </p>
                      )}
                      <Button
                        className={primaryButtonClass}
                        disabled={!level.eligible || busy}
                        onClick={() => void start(level.level)}
                      >
                        {level.activeAttemptId
                          ? "Resume Assessment"
                          : "Take Basic Assessment"}
                      </Button>
                    </section>
                  ))}
                </div>

                <section className="border-t border-slate-100 pt-5 dark:border-slate-800">
                  <h2 className="mb-3 text-lg font-bold">
                    Your assessment history
                  </h2>
                  {!basicAttempts.length ? (
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      No attempts yet.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {basicAttempts.map((a) => (
                        <li
                          key={a.id}
                          className="flex flex-wrap items-center gap-y-1 text-sm"
                        >
                          <Link
                            className="font-medium text-blue-600 underline hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                            to={`/assessments/${a.id}`}
                          >
                            Attempt {a.attemptNumber}:{" "}
                            {a.status.replaceAll("_", " ")}
                          </Link>
                          <span
                            aria-hidden="true"
                            className="mx-2 text-slate-300 dark:text-slate-700"
                          >
                            |
                          </span>
                          <span className="text-slate-500 dark:text-slate-400">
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
        </div>
      </div>
    </main>
  );
}