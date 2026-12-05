import { CheckCircle2 } from "lucide-react";
export type AssessmentTier = "NOT_ASSESSED" | "AMATEUR" | "VERIFIED";
export const badgeDescriptions = {
  NOT_ASSESSED:
    "Not Assessed: Basic knowledge assessment not passed yet.",
  AMATEUR: "Amateur: Basic knowledge assessment passed, demonstrating foundational familiarity, not formal certification.",
  VERIFIED:
    "Historical Verified: previously passed a Knoxite Advanced assessment for this skill. This retained result is not formal certification.",
};
export function AssessmentBadge({
  tier = "NOT_ASSESSED",
}: {
  tier?: AssessmentTier;
}) {
  const color =
    tier === "VERIFIED"
      ? "bg-green-100 text-green-800 border-green-300 dark:bg-green-950 dark:text-green-200"
      : tier === "AMATEUR"
        ? "bg-blue-100 text-blue-800 border-blue-300 dark:bg-blue-950 dark:text-blue-200"
        : "bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-200";
  return (
    <span
      title={badgeDescriptions[tier]}
      aria-label={badgeDescriptions[tier]}
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-xs font-semibold ${color}`}
    >
      {tier === "VERIFIED" && (
        <CheckCircle2 aria-hidden="true" className="size-3" />
      )}
      {tier === "NOT_ASSESSED"
        ? "Not Assessed"
        : tier === "AMATEUR"
          ? "Amateur"
          : "Verified"}
    </span>
  );
}
export const assessmentAvailabilityNote = "Basic assessments are optional and available for selected skills. Availability does not reflect skill quality or competence, or affect skill exchange eligibility, WRMR scores, or leaderboard rankings.";

export function AssessmentLegend({ showAvailability = true }: { showAvailability?: boolean } = {}) {
  return (
    <dl className="space-y-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
      <div><dt className="inline font-semibold text-slate-800 dark:text-slate-200">Not Assessed:</dt>{" "}<dd className="inline">Basic knowledge assessment not passed yet.</dd></div>
      <div><dt className="inline font-semibold text-slate-800 dark:text-slate-200">Amateur:</dt>{" "}<dd className="inline">Basic knowledge assessment passed, demonstrating foundational familiarity, not formal certification.</dd></div>
      {showAvailability && <div><dt className="inline font-semibold text-slate-800 dark:text-slate-200">Availability:</dt>{" "}<dd className="inline">{assessmentAvailabilityNote} A skill can be unavailable before any assessment is attempted. Earned badges and attempt history are retained if an assessment is retired.</dd></div>}
    </dl>
  );
}
