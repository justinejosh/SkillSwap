import { Link } from "react-router";
import { useId, useState } from "react";
import { CheckCircle2, ChevronDown } from "lucide-react";
import { Button } from "@/app/components/ui/button";
import { AssessmentTier } from "./AssessmentBadge";
import { useVerifiedUser } from "./AuthGuard";
export interface PeerMatch {
  id: string;
  name: string;
  avatarUrl: string | null;
  matchScore: number | null;
  isReciprocal?: boolean;
  hasActiveSwap?: boolean;
  offeredSkills: { id: string; name: string; tier: AssessmentTier }[];
  wantedSkills: { id: string; name: string }[];
  matchingOfferedSkills?: { id: string; name: string }[];
  matchingWantedSkills?: { id: string; name: string }[];
  matchDetails: {
    averageRating: number | null;
    ratingCount: number;
    uniqueRatingPartners?: number;
    completionRate: number | null;
    proximity: { value: number | null; reason: string };
    missing: string[];
  } | null;
}
export function peerIsReciprocal(peer: PeerMatch) {
  return peer.isReciprocal ?? Boolean(peer.matchingOfferedSkills?.length && peer.matchingWantedSkills?.length);
}
function getSkillPills(
  peer: PeerMatch,
  rawQuery: string | null | undefined,
  mode: "matches" | "hub",
) {
  const query = (rawQuery ?? "").trim().toLowerCase();

  if (query) {
    const offeredSource =
      mode === "matches"
        ? (peer.matchingOfferedSkills ?? [])
        : (peer.offeredSkills ?? []);
    const wantedSource =
      mode === "matches"
        ? (peer.matchingWantedSkills ?? [])
        : (peer.wantedSkills ?? []);

    const offeredMatches = offeredSource.filter((s) =>
      s.name?.toLowerCase().includes(query),
    );
    const wantedMatches = wantedSource.filter((s) =>
      s.name?.toLowerCase().includes(query),
    );

    const totalMatches = offeredMatches.length + wantedMatches.length;
    if (totalMatches === 0) return [];

    if (offeredMatches.length > 0) {
      return [
        {
          prefix: "Teaches",
          skillName: offeredMatches[0].name,
          extraCount: totalMatches - 1,
          className:
            "bg-blue-50/90 text-blue-700 border-blue-200/80 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800/50",
        },
      ];
    }

    return [
      {
        prefix: "Wants",
        skillName: wantedMatches[0].name,
        extraCount: totalMatches - 1,
        className:
          "bg-emerald-50/90 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/50",
      },
    ];
  }

  // When Compatible Matches is toggled with no skill filter active, surface the mutual skills directly
  {
    const pills: {
      prefix: string;
      skillName: string;
      extraCount: number;
      className: string;
    }[] = [];

    const mutualOffered = (mode === "matches" ? peer.matchingOfferedSkills : peer.offeredSkills) ?? [];
    const mutualWanted = (mode === "matches" ? peer.matchingWantedSkills : peer.wantedSkills) ?? [];

    if (mutualOffered.length > 0) {
      pills.push({
        prefix: "Teaches",
        skillName: mutualOffered[0].name,
        extraCount: mutualOffered.length - 1,
        className:
          "bg-blue-50/90 text-blue-700 border-blue-200/80 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800/50",
      });
    }

    if (mutualWanted.length > 0) {
      pills.push({
        prefix: "Wants",
        skillName: mutualWanted[0].name,
        extraCount: mutualWanted.length - 1,
        className:
          "bg-emerald-50/90 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/50",
      });
    }

    return pills;
  }

}

export function MatchCard({
  peer,
  onRequest,
  onViewProfile,
  initiallyExpanded = false,
  mode = "matches",
  skillFilter = null,
}: {
  peer: PeerMatch;
  onRequest: () => void;
  onViewProfile?: () => void;
  initiallyExpanded?: boolean;
  mode?: "matches" | "hub";
  skillFilter?: string | null;
}) {
  const isReciprocal = peerIsReciprocal(peer);
  const viewer = useVerifiedUser();
  const skillPills = getSkillPills(peer, skillFilter, mode);
  const [expanded, setExpanded] = useState(initiallyExpanded);
  const profileStyle = "rounded-lg border border-blue-200 px-3 py-2 text-sm font-semibold text-blue-600 transition hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-blue-900 dark:text-blue-300 dark:hover:bg-blue-950/50";
  const listId = useId();
  return (
    <article
      aria-label={`${peer.name} ${isReciprocal ? "compatible match" : "student profile"}`}
      className="@container rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 shadow-sm transition hover:border-blue-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-blue-500/60"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {peer.avatarUrl ? (
            <img src={peer.avatarUrl} referrerPolicy="no-referrer" className="size-11 shrink-0 rounded-xl object-cover" alt="" />
          ) : (
            <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-blue-100 font-semibold text-blue-900 dark:bg-blue-950 dark:text-blue-200">{peer.name[0] || "?"}</span>
          )}
          <div className="min-w-0">
            <h3 className="break-words text-base font-semibold text-slate-900 dark:text-white">{peer.name}</h3>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              {isReciprocal && <span className="inline-flex max-w-full rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-800 dark:bg-blue-950 dark:text-blue-200">
                {peer.matchScore === null ? "Unranked" : `${peer.matchScore.toFixed(1)}% Match Score`}
              </span>}
              {skillPills.map(pill => (
                <span key={`${pill.prefix}-${pill.skillName}`} title={`${pill.prefix}: ${pill.skillName}`} className={`inline-flex max-w-full items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold sm:max-w-[220px] ${pill.className}`}>
                  <span className="shrink-0 opacity-80">{pill.prefix}:</span>
                  <span className="min-w-0 truncate">{pill.skillName}</span>
                  {pill.extraCount > 0 && <span className="shrink-0 opacity-75">+{pill.extraCount}</span>}
                </span>
              ))}
            </div>
          </div>
        </div>
        <button type="button" aria-expanded={expanded} aria-controls={listId} onClick={() => setExpanded(value => !value)} className="flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-lg px-1.5 text-xs font-medium text-slate-600 hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:text-slate-300 dark:hover:text-blue-300">
          <span className="sr-only sm:not-sr-only">{expanded ? "Hide" : "Show"}</span>
          <ChevronDown aria-hidden="true" className={`size-4 transition-transform duration-200 ${expanded ? "rotate-180" : ""}`} />
        </button>
      </div>
      <div id={listId} hidden={!expanded} className="mt-3 space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800">
        {isReciprocal && <div className="flex gap-2 text-sm">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
          <div>
            <p className="font-semibold text-emerald-800 dark:text-emerald-300">Compatible match</p>
            <p className="text-slate-600 dark:text-slate-300">You each teach what the other wants to learn.</p>
          </div>
        </div>}
        <div className="flex flex-wrap items-center gap-2">
          {onViewProfile ? <button type="button" onClick={onViewProfile} className={profileStyle}>View Profile to See Skills</button> :
            <Link to={`/students/${peer.id}`} state={isReciprocal && viewer ? {
            matchViewer: viewer.id,
            matchEvidence: { id: peer.id, matchScore: peer.matchScore, matchDetails: peer.matchDetails, matchingOfferedSkills: peer.matchingOfferedSkills, matchingWantedSkills: peer.matchingWantedSkills },
          } : undefined} className={profileStyle}>View Profile to See Skills</Link>}
          {isReciprocal && <Button className="bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500" onClick={onRequest} disabled={peer.hasActiveSwap}>{peer.hasActiveSwap ? "Active / Pending Swap" : "Request Swap"}</Button>}
        </div>
      </div>
    </article>
  );
}
