import { Link } from "react-router";
import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { ReciprocalExchange } from "./ReciprocalExchange";
import { Button } from "@/app/components/ui/button";
import { AssessmentBadge, AssessmentTier } from "./AssessmentBadge";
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
  if (mode === "matches") {
    const pills: {
      prefix: string;
      skillName: string;
      extraCount: number;
      className: string;
    }[] = [];

    const mutualOffered = peer.matchingOfferedSkills ?? [];
    const mutualWanted = peer.matchingWantedSkills ?? [];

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

  return [];
}

export function MatchCard({
  peer,
  onRequest,
  mode = "matches",
  skillFilter = null,
}: {
  peer: PeerMatch;
  onRequest: () => void;
  mode?: "matches" | "hub";
  skillFilter?: string | null;
}) {
  const isReciprocal = peerIsReciprocal(peer);
  const detail = isReciprocal ? peer.matchDetails : null;
  const skillPills = getSkillPills(peer, skillFilter, mode);
  const [expanded, setExpanded] = useState(false);
  const listId = useId();
  return (
    <article
      aria-label={`${peer.name} ${isReciprocal ? "reciprocal match" : "student profile"}`}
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
              <span className="inline-flex max-w-full rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-800 dark:bg-blue-950 dark:text-blue-200">
                {!isReciprocal ? "Marketplace listing" : peer.matchScore === null ? "Unranked" : `${peer.matchScore.toFixed(1)}% Match Score`}
              </span>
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
        {isReciprocal && !!peer.matchingOfferedSkills?.length && !!peer.matchingWantedSkills?.length && <ReciprocalExchange learn={peer.matchingOfferedSkills} teach={peer.matchingWantedSkills} />}
        {detail && <div className="space-y-2 text-xs leading-relaxed">
          {detail.uniqueRatingPartners !== undefined && <p>Peer feedback from {detail.uniqueRatingPartners} distinct {detail.uniqueRatingPartners === 1 ? "partner" : "partners"}</p>}
          <p>Peer rating: {detail.averageRating === null ? "No validated ratings" : `${detail.averageRating.toFixed(1)}/5 (${detail.ratingCount} reviews)`}</p>
          <p>Exchange completion: {detail.completionRate === null ? "Insufficient reliable history" : `${(detail.completionRate * 100).toFixed(1)}%`}</p>
          <p>Academic similarity: {detail.proximity.value === null ? "Unavailable" : `${Math.round(detail.proximity.value * 100)}%`}. {detail.proximity.reason}</p>
          {detail.uniqueRatingPartners === 1 && <p>Limited evidence: peer feedback comes from one partner. The score can change as more validated exchanges are recorded.</p>}
          {peer.matchScore === null && <div className="space-y-1"><p>Reciprocal match; ranking awaits: {detail.missing.join("; ")}.</p><p>You can request a swap while this score is unavailable.</p></div>}
        </div>}
        <div className="space-y-3">
          <div><h4 className="mb-2 text-sm font-bold">Teaches</h4><ul aria-label="All teaching skills" className="space-y-2">{peer.offeredSkills.map(skill => <li key={skill.id} className="flex min-w-0 flex-wrap items-center gap-2"><span className="break-words text-sm capitalize [overflow-wrap:anywhere]">{skill.name}</span><AssessmentBadge tier={skill.tier} /></li>)}</ul></div>
          <div><h4 className="mb-2 text-sm font-bold">Wants to learn</h4><p className="break-words text-sm capitalize [overflow-wrap:anywhere]">{peer.wantedSkills.map(skill => skill.name).join(", ") || "No learning skills listed."}</p></div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to={`/students/${peer.id}`} className="rounded-lg border border-blue-200 px-3 py-2 text-sm font-semibold text-blue-600 transition hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-blue-900 dark:text-blue-300 dark:hover:bg-blue-950/50">View Profile</Link>
          <Button className="bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500" onClick={onRequest} disabled={!isReciprocal || peer.hasActiveSwap}>{peer.hasActiveSwap ? "Active / Pending Swap" : isReciprocal ? "Request Swap" : "No Mutual Skill Match"}</Button>
        </div>
      </div>
    </article>
  );
}
