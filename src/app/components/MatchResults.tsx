import { MatchCard, type PeerMatch, peerIsReciprocal } from "./MatchCard";
import { MatchCardColumns } from "./MatchCardColumns";

export function MatchResults({
  matches,
  onRequest,
  idPrefix,
  mode = "matches",
  skillFilter = null,
}: {
  matches: PeerMatch[];
  onRequest: (peer: PeerMatch) => void;
  idPrefix: string;
  mode?: "matches" | "hub";
  skillFilter?: string | null;
}) {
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
        />
      ))}
    </MatchCardColumns>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-slate-200 pb-3 dark:border-slate-800">
        <h3 className="font-semibold text-slate-900 dark:text-slate-100">
          {isHub ? "Active student profiles" : "Compatible Students"}
        </h3>
        <p role="status" className="text-sm text-slate-600 dark:text-slate-300">
          {isHub
            ? `${matches.length} ${matches.length === 1 ? "student found" : "students found"}`
            : `${matches.length} ${matches.length === 1 ? "match" : "matches"} found`}
        </p>
      </div>
      {awaitingEvidence.length > 0 && (
        <section aria-labelledby={`${idPrefix}-awaiting`} className="space-y-3">
          <h3 id={`${idPrefix}-awaiting`} className="text-sm font-semibold">
            New &amp; Unranked Students ({awaitingEvidence.length})
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            These students are not ranked yet — you can still request a skill swap.
          </p>
          {renderCards(awaitingEvidence)}
        </section>
      )}
      {scored.length > 0 && (
        <section aria-labelledby={`${idPrefix}-scored`} className="space-y-3">
          <h3 id={`${idPrefix}-scored`} className={awaitingEvidence.length ? "text-sm font-semibold" : "sr-only"}>
            Ranked Student Matches ({scored.length})
          </h3>
          {renderCards(scored)}
        </section>
      )}
      {listings.length > 0 && (
        <section aria-label={`Student Skills (${listings.length})`} className="space-y-3">
          <h3 className="text-sm font-semibold">Student Skills</h3>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            These profiles do not currently form a reciprocal skill match. No compatibility score is calculated.
          </p>
          {renderCards(listings, "hub")}
        </section>
      )}
    </div>
  );
}
