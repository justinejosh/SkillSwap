import { PersonalName } from "@/app/components/PersonalName";
import { Link } from "react-router";
import { useId, useState } from "react";
import { CheckCircle2, ChevronDown, GraduationCap, Star } from "lucide-react";
import { Button } from "@/app/components/ui/button";
import { PersonAvatar } from "@/app/components/ui/avatar";
import { AssessmentTier } from "./AssessmentBadge";
import { studentMessage, unrankedExplanation } from "@/app/lib/studentCopy";
import { useVerifiedUser } from "./AuthGuard";

export interface PeerMatch {
  id: string;
  name: string;
  avatarUrl: string | null;
  matchScore: number | null;
  isReciprocal?: boolean;
  hasActiveSwap?: boolean;
  offeredSkills: { id: string; name: string; tier: AssessmentTier; category?: string }[];
  wantedSkills: { id: string; name: string; category?: string }[];
  matchingOfferedSkills?: { id: string; name: string }[];
  matchingWantedSkills?: { id: string; name: string }[];
  matchDetails: {
    averageRating: number | null;
    ratingCount: number;
    uniqueRatingPartners?: number;
    completionRate: number | null;
    proximity: { value: number | null; reason: string };
    contributions?: { rating: number | null; completion: number | null; proximity: number | null };
    missing: string[];
  } | null;
}

export function peerIsReciprocal(peer: PeerMatch) {
  return peer.isReciprocal ?? Boolean(peer.matchingOfferedSkills?.length && peer.matchingWantedSkills?.length);
}

function getSkillLines(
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
        },
      ];
    }

    return [
      {
        prefix: "Wants to learn",
        skillName: wantedMatches[0].name,
        extraCount: totalMatches - 1,
      },
    ];
  }

  // When Compatible Matches is toggled with no skill filter active, surface the mutual skills directly
  {
    const lines: {
      prefix: string;
      skillName: string;
      extraCount: number;
    }[] = [];

    const mutualOffered = (mode === "matches" ? peer.matchingOfferedSkills : peer.offeredSkills) ?? [];
    const mutualWanted = (mode === "matches" ? peer.matchingWantedSkills : peer.wantedSkills) ?? [];

    if (mutualOffered.length > 0) {
      lines.push({
        prefix: "Teaches",
        skillName: mutualOffered[0].name,
        extraCount: mutualOffered.length - 1,
      });
    }

    if (mutualWanted.length > 0) {
      lines.push({
        prefix: "Wants to learn",
        skillName: mutualWanted[0].name,
        extraCount: mutualWanted.length - 1,
      });
    }

    return lines;
  }
}

function getSkillTextClass(prefix: string) {
  const isLearning = prefix === "You learn" || prefix === "Wants to learn";
  return isLearning
    ? "text-emerald-800 dark:text-emerald-300"
    : "text-blue-700 dark:text-blue-300";
}

const formatPoints = new Intl.NumberFormat("en", { maximumFractionDigits: 1 }).format;

export function RecommendationFactors({ peer, initiallyOpen = false, onOpenChange }: {
  peer: Pick<PeerMatch, "matchScore" | "matchDetails">;
  initiallyOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [showCalculation, setShowCalculation] = useState(initiallyOpen);
  const calculationId = useId();
  const details = peer.matchDetails;
  let feedback = "No validated ratings yet.";
  if (details?.averageRating != null) {
    const { uniqueRatingPartners: partners, ratingCount: reviews } = details;
    const reviewCount = `${reviews} ${reviews === 1 ? "review" : "reviews"}`;
    const rating = `Rated ${formatPoints(details.averageRating)} out of 5`;
    feedback = partners == null
      ? `${rating} across ${reviewCount}.`
      : `${rating} by ${partners} exchange ${partners === 1 ? "partner" : "partners"}${reviews === partners ? "" : ` (${reviewCount})`}.`;
  }
  const factors = [
    {
      label: "Peer ratings", summary: "Peer feedback", icon: Star,
      iconColor: "text-blue-700 dark:text-blue-300", color: "bg-blue-700",
      weight: 50, points: details?.contributions?.rating, evidence: feedback,
      description: "Feedback from previous exchange partners.",
    },
    {
      label: "Exchange completion", summary: "Exchange completion", icon: CheckCircle2,
      iconColor: "text-emerald-700 dark:text-emerald-400", color: "bg-emerald-700",
      weight: 30, points: details?.contributions?.completion,
      evidence: details?.completionRate == null ? "Not enough completion evidence." : `${formatPoints(details.completionRate * 100)}% completion rate across eligible exchanges.`,
      description: "Completion history across eligible exchanges.",
    },
    {
      label: "Academic similarity", summary: "Academic similarity", icon: GraduationCap,
      iconColor: "text-violet-700 dark:text-violet-300", color: "bg-violet-700",
      weight: 20, points: details?.contributions?.proximity,
      evidence: details?.proximity.reason || "Academic information unavailable.",
      description: "Department and year-level relationship.",
    },
  ];
  return <div className="space-y-2.5 text-xs">
    <p className="text-sm font-semibold">Recommendation factors</p>
    <dl className="space-y-2">
      {factors.map(({ label, summary, icon: Icon, iconColor, evidence }) => (
        <div key={label} className="rounded-lg border border-slate-100 px-2.5 py-2 dark:border-slate-800">
          <dt className="flex items-center gap-2 font-semibold">
            <Icon aria-hidden="true" className={`size-3.5 shrink-0 ${iconColor}`} />{summary}
          </dt>
          <dd className="mt-0.5 pl-5.5 leading-relaxed text-slate-600 dark:text-slate-300">{evidence}</dd>
        </div>
      ))}
    </dl>
    {details?.uniqueRatingPartners === 1 && <p className="text-slate-600 dark:text-slate-300">Peer feedback comes from one swap partner so far. The score can change as more verified exchanges are recorded.</p>}
    {peer.matchScore === null && <div className="space-y-1 rounded-md bg-blue-50 p-2 leading-relaxed text-blue-900 dark:bg-blue-950 dark:text-blue-200">
      <p>{unrankedExplanation}</p>
      {!!details?.missing.length && <ul className="list-disc pl-4">{details.missing.map(reason => <li key={reason}>{studentMessage(reason)}</li>)}</ul>}
    </div>}
    <button type="button" aria-expanded={showCalculation} aria-controls={calculationId}
      onClick={() => {
        setShowCalculation(!showCalculation);
        onOpenChange?.(!showCalculation);
      }}
      className="flex min-h-10 w-full items-center justify-between gap-2 rounded-lg text-left text-xs font-semibold text-blue-700 hover:text-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:text-blue-300 dark:hover:text-blue-200">
      <span>{showCalculation ? "Hide score calculation" : "How is the score calculated?"}</span>
      <ChevronDown aria-hidden="true" className={`size-4 shrink-0 motion-safe:transition-transform ${showCalculation ? "rotate-180" : ""}`} />
    </button>
    <section id={calculationId} aria-labelledby={`${calculationId}-title`} hidden={!showCalculation}
      className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/65">
      <div className="space-y-1">
        <h4 id={`${calculationId}-title`} className="text-sm font-semibold">Score calculation</h4>
        <p className="leading-relaxed text-slate-600 dark:text-slate-300">Knoxite combines three weighted factors to calculate your recommendation score.</p>
      </div>
      <div role="img" aria-label={`Fixed factor weights: ${factors.map(({ label, weight }) => `${label} ${weight}%`).join(", ")}`}
        className="grid overflow-hidden rounded-md text-center font-semibold text-white"
        style={{ gridTemplateColumns: factors.map(({ weight }) => `minmax(0, ${weight}fr)`).join(" ") }}>
        {factors.map(({ label, weight, color }) => (
          <span aria-hidden="true" key={label} className={`py-1 ${color}`}>{weight}%</span>
        ))}
      </div>
      <dl className="space-y-2">
        {factors.map(({ label, description, weight, color, points }) => (
          <div key={label} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 gap-y-0.5">
            <dt className="flex items-center gap-1.5 font-semibold">
              <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${color}`} />{label}
            </dt>
            <dd className="text-right font-semibold tabular-nums">{points == null ? "Unavailable" : `${formatPoints(points)}/${weight} pts`}</dd>
            <dd className="col-span-2 leading-relaxed text-slate-600 dark:text-slate-300">{description}</dd>
          </div>
        ))}
      </dl>
      {peer.matchScore !== null && (
        <div className="space-y-1.5 border-t border-slate-200 pt-2 dark:border-slate-800">
          <p className="flex flex-wrap justify-between gap-x-2 font-semibold">
            <span>Total recommendation score</span>
            <span className="text-blue-700 tabular-nums dark:text-blue-300">{formatPoints(peer.matchScore)}/100</span>
          </p>
          <p className="leading-relaxed text-slate-600 dark:text-slate-300">This score reflects available evidence. It is not a probability of exchange success.</p>
        </div>
      )}
    </section>
  </div>;
}

export type RecommendationDisclosures = { details?: boolean; calculation?: boolean };

export function MatchCard({
  peer,
  onRequest,
  onViewProfile,
  initiallyExpanded = false,
  initiallyShowCalculation,
  onDisclosureChange,
  mode = "matches",
  skillFilter = null,
}: {
  peer: PeerMatch;
  onRequest: () => void;
  onViewProfile?: () => void;
  initiallyExpanded?: boolean;
  initiallyShowCalculation?: boolean;
  onDisclosureChange?: (state: RecommendationDisclosures) => void;
  mode?: "matches" | "hub";
  skillFilter?: string | null;
}) {
  const isReciprocal = peerIsReciprocal(peer);
  const viewer = useVerifiedUser();
  const skillLines = isReciprocal
    ? [
      { prefix: "You learn", skills: peer.matchingOfferedSkills },
      { prefix: "You teach", skills: peer.matchingWantedSkills },
    ].flatMap(({ prefix, skills }) => {
      if (!skills?.length) return [];
      const query = skillFilter?.trim().toLowerCase();
      const first = (query && skills.find(skill => skill.name.toLowerCase().includes(query))) || skills[0];
      return [{ prefix, skillName: first.name, extraCount: skills.length - 1 }];
    })
    : getSkillLines(peer, skillFilter, mode);
  const [expanded, setExpanded] = useState(initiallyExpanded);
  const profileStyle =
    "inline-flex min-h-11 items-center rounded-lg border border-blue-200 bg-white/85 px-3 py-2 text-sm font-semibold text-blue-600 transition hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-blue-900 dark:bg-slate-900/80 dark:text-blue-300 dark:hover:bg-slate-900";
  const listId = useId();
  const disclosure = isReciprocal
    ? expanded ? "Hide recommendation details" : "Why this recommendation?"
    : expanded ? "Hide details" : "View Details";
  const actions = (
    <div className="flex w-max max-w-full shrink-0 flex-wrap items-center gap-2">
      {onViewProfile ? (
        <button type="button" onClick={onViewProfile} className={profileStyle}>View Profile</button>
      ) : (
        <Link to={`/students/${peer.id}`} state={isReciprocal && viewer ? {
          matchViewer: viewer.id,
          matchEvidence: { id: peer.id, matchScore: peer.matchScore, matchDetails: peer.matchDetails, matchingOfferedSkills: peer.matchingOfferedSkills, matchingWantedSkills: peer.matchingWantedSkills },
        } : undefined} className={profileStyle}>View Profile</Link>
      )}
      {isReciprocal && <Button className="min-h-11 bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500"
        onClick={onRequest} disabled={peer.hasActiveSwap}>
        {peer.hasActiveSwap ? "Active / Pending Swap" : "Request Swap"}
      </Button>}
    </div>
  );
  return (
    <article
      aria-label={`${peer.name} ${isReciprocal ? "compatible match" : "student profile"}`}
      className="@container rounded-2xl border border-[#BDE0FE]/80 bg-[#D1E8FC]/25 p-4 text-slate-900 shadow-2xs transition hover:border-blue-400/70 hover:bg-[#D1E8FC]/40 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-blue-500/60"
    >
      <div className="flex min-w-0 items-start gap-3">
        <PersonAvatar name={peer.name} src={peer.avatarUrl} className="size-11 shrink-0 text-sm" />
        <div className="min-w-0 flex-1">
          <h3 className="[overflow-wrap:anywhere] text-base font-semibold text-slate-900 dark:text-white sm:min-h-[var(--match-name-height,0px)]"><span data-match-name={isReciprocal || undefined} className="block"><PersonalName>{peer.name}</PersonalName></span></h3>
          {isReciprocal && (
            <p className="mt-0.5 text-xs font-medium text-slate-600 dark:text-slate-400">
              {peer.matchScore === null ? "Not yet ranked" : <>
                Recommendation Score: <span className="font-semibold text-blue-800 dark:text-blue-300">{formatPoints(peer.matchScore)}/100</span>
              </>}
            </p>
          )}
          {(skillLines.length > 0 || isReciprocal) && (
            <div className="mt-1.5 sm:min-h-[var(--match-skills-height,0px)]">
              <div data-match-skills={isReciprocal || undefined} className="space-y-1 text-xs">
                {skillLines.map((line) => (
                  <p
                    key={`${line.prefix}-${line.skillName}`}
                    title={`${line.prefix}: ${line.skillName}`}
                    className={`min-w-0 [overflow-wrap:anywhere] ${getSkillTextClass(line.prefix)}`}
                  >
                    <span className="font-semibold">{line.prefix}: </span>
                    <span className="font-medium">{line.skillName}</span>
                    {line.extraCount > 0 && (
                      <span className="ml-1">+{line.extraCount}</span>
                    )}
                  </p>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
      <div className={isReciprocal
        ? "mt-3 flex flex-wrap items-center gap-x-2 gap-y-1"
        : "mt-1"}>
        {isReciprocal && actions}
        <div className={isReciprocal ? "flex min-w-0 grow basis-[min(9rem,100%)] justify-end" : undefined}>
          <button type="button" aria-expanded={expanded} aria-controls={listId} onClick={() => {
            setExpanded(!expanded);
            onDisclosureChange?.({ details: !expanded });
          }} className={`flex min-h-10 w-fit max-w-full items-center gap-2 rounded-lg text-xs font-semibold text-blue-700 hover:text-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:text-blue-300 dark:hover:text-blue-200 ${isReciprocal ? "text-right" : "text-left"}`}>
            <span>{disclosure}</span>
            <ChevronDown aria-hidden="true" className={`size-4 shrink-0 motion-safe:transition-transform motion-safe:duration-200 ${expanded ? "rotate-180" : ""}`} />
          </button>
        </div>
      </div>
      <div id={listId} hidden={!expanded} className="mt-3 space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800">
        {isReciprocal && <div className="flex gap-2 text-sm">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
          <div>
            <p className="font-semibold text-emerald-800 dark:text-emerald-300">Mutual skill match</p>
            <p className="text-slate-600 dark:text-slate-300">You each teach what the other wants to learn.</p>
          </div>
        </div>}
        {isReciprocal && !onViewProfile && <RecommendationFactors peer={peer} initiallyOpen={initiallyShowCalculation}
          onOpenChange={calculation => onDisclosureChange?.({ calculation })} />}
        {!isReciprocal && actions}
      </div>
    </article>
  );
}
