import { useRef, type RefObject } from "react";
import { X } from "lucide-react";
import { MatchCard, type PeerMatch, type RecommendationDisclosures, peerIsReciprocal } from "./MatchCard";
import { MatchCardColumns } from "./MatchCardColumns";

export function MatchResults({
  matches,
  onRequest,
  idPrefix,
  mode = "matches",
  skillFilter = null,
  onClearSkillFilter,
  disclosures,
  headingRef,
  onChangeSkill,
}: {
  matches: PeerMatch[];
  onRequest: (peer: PeerMatch) => void;
  idPrefix: string;
  mode?: "matches" | "hub";
  skillFilter?: string | null;
  onClearSkillFilter?: () => void;
  disclosures?: Map<string, RecommendationDisclosures>;
  headingRef?: RefObject<HTMLHeadingElement>;
  onChangeSkill?: () => void;
}) {
  const fallbackHeading = useRef<HTMLHeadingElement>(null);
  const heading = headingRef ?? fallbackHeading;
  const awaitingEvidence = matches.filter((peer) => peerIsReciprocal(peer) && peer.matchScore === null);
  const scored = matches.filter((peer) => peerIsReciprocal(peer) && peer.matchScore !== null);
  const isHub = mode === "hub";
  const listings = matches.filter(peer => !peerIsReciprocal(peer));

  const renderCards = (peers: PeerMatch[], cardMode = mode) => (
    <MatchCardColumns preserveVisualOrder={peers === scored}>
      {peers.map(peer => (
        <MatchCard
          key={peer.id}
          peer={peer}
          onRequest={() => onRequest(peer)}
          skillFilter={skillFilter}
          mode={cardMode}
          initiallyExpanded={disclosures?.get(peer.id)?.details}
          initiallyShowCalculation={disclosures?.get(peer.id)?.calculation}
          onDisclosureChange={disclosures && (state => {
            disclosures.set(peer.id, { ...disclosures.get(peer.id), ...state });
          })}
        />
      ))}
    </MatchCardColumns>
  );

  return (
    <section aria-labelledby={`${idPrefix}-results`} className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-slate-200 pb-3 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3 id={`${idPrefix}-results`} ref={heading} tabIndex={onClearSkillFilter ? -1 : undefined} className="knoxhub-scroll-target font-semibold text-slate-900 dark:text-slate-100">
            {isHub ? "Active student profiles" : onClearSkillFilter ? "Recommended Skill Partners" : "Compatible Students"}
          </h3>
          {onChangeSkill && skillFilter && <button type="button" onClick={onChangeSkill} className="min-h-11 rounded-lg px-2 text-sm font-semibold text-blue-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 dark:text-blue-300">Change skill</button>}
        </div>
        <p role="status" className="text-sm text-slate-600 dark:text-slate-300">
          {isHub
            ? `${matches.length} ${matches.length === 1 ? "student found" : "students found"}`
            : `${matches.length} ${matches.length === 1 ? "match" : "matches"} found`}
        </p>
      </div>
      {skillFilter && onClearSkillFilter && (
        <button type="button" aria-label="Clear student skill filter" onClick={() => {
          heading.current?.focus({ preventScroll: true });
          onClearSkillFilter();
        }} className="inline-flex min-h-9 max-w-full items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1 text-left text-xs font-semibold text-blue-800 hover:bg-blue-100 focus-visible:outline-2 focus-visible:outline-offset-2 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-200 dark:hover:bg-blue-900">
          <span className="min-w-0 [overflow-wrap:anywhere]">Student skill filter: {skillFilter}</span>
          <X className="size-3.5 shrink-0" aria-hidden="true" />
        </button>
      )}
      {matches.length === 0 && onClearSkillFilter && (
        <div className="space-y-1 rounded-2xl border border-dashed border-slate-300 bg-white p-5 text-center dark:border-slate-800 dark:bg-slate-900">
          <h4 className="font-semibold">{skillFilter ? "No hub listings match your filter" : isHub ? "No active student profiles" : "No compatible students yet"}</h4>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {skillFilter ? "Clear the student skill filter to see other results in this view." : isHub ? "Student profiles appear when eligible students add teaching or learning skills." : "Try All Active Skills or add more skills to your profile."}
          </p>
        </div>
      )}
      {awaitingEvidence.length > 0 && (
        <section aria-labelledby={`${idPrefix}-awaiting`} className="space-y-3">
          <h3 id={`${idPrefix}-awaiting`} className="text-sm font-semibold">
            Skill Partners Not Yet Ranked ({awaitingEvidence.length})
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            These students are not ranked yet — you can still request a skill swap.
          </p>
          {renderCards(awaitingEvidence)}
        </section>
      )}
      {scored.length > 0 && (
        <section aria-labelledby={`${idPrefix}-scored`} className="space-y-3">
          <h3 id={`${idPrefix}-scored`} className="text-sm font-semibold">
            Ranked Skill Partners ({scored.length})
          </h3>
          {renderCards(scored)}
        </section>
      )}
      {listings.length > 0 && (
        <section aria-label={`Student Skills (${listings.length})`} className="space-y-3">
          <h3 className="text-sm font-semibold">Student Skills</h3>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            You can browse these profiles. Recommendation scores are only calculated for compatible students.
          </p>
          {renderCards(listings, "hub")}
        </section>
      )}
    </section>
  );
}
