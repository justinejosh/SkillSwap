import { leaderboardEligibility, matchScoreFactors, matchScoreMeaning, partnerAveraging, unrankedExplanation } from "@/app/lib/studentCopy";
import { Info, ChevronDown } from "lucide-react";

export function MetricPolicyNotice({ leaderboard = false, matching = false }: { leaderboard?: boolean; matching?: boolean }) {
  return <details className="group text-sm leading-relaxed text-slate-600 dark:text-slate-300">
    <summary className="flex w-fit max-w-full cursor-pointer list-none items-center gap-2 rounded-lg py-2 font-medium text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:text-blue-300 [&::-webkit-details-marker]:hidden">
      <Info className="size-4 shrink-0" aria-hidden="true" />{matching ? "How matching works" : "About ratings and exchanges"}<ChevronDown className="size-4 shrink-0 group-open:rotate-180" aria-hidden="true" />
    </summary>
    <div className="mt-2 space-y-2">
      {matching && <p>Compatible students offer a skill you want to learn and want a skill you can teach. Compatible students can request a swap even without a recommendation score.</p>}
      <p>{partnerAveraging} Repeat exchanges can change that partner’s average. Giving each partner equal weight reduces the effect of repeated swaps on rankings.</p>
      {matching && <><p>{matchScoreFactors} {matchScoreMeaning} Assessment badges do not affect scores.</p><p>{unrankedExplanation}</p></>}
      {leaderboard && <p>{leaderboardEligibility} You can swap even if you do not qualify for a leaderboard.</p>}
    </div>
  </details>;
}
