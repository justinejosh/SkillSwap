import { MatchCard, PeerMatch, peerIsReciprocal } from "./MatchCard";
import { MetricPolicyNotice } from "./MetricPolicyNotice";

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

  return (
    <div className="space-y-6">
      <MetricPolicyNotice matching={!isHub} />
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-slate-200 pb-3 dark:border-slate-800">
        <h3 className="font-semibold text-slate-900 dark:text-slate-100">
          {isHub ? "Active student profiles" : "Compatible peers"}
        </h3>
        <p role="status" className="text-sm text-slate-600 dark:text-slate-300">
          {isHub
            ? `${matches.length} ${matches.length === 1 ? "student found" : "students found"}`
            : `${matches.length} ${matches.length === 1 ? "match" : "matches"} found`}
        </p>
      </div>
      {awaitingEvidence.length > 0 && (
        <section aria-labelledby={`${idPrefix}-awaiting`} className="space-y-3">
          <h3
            id={`${idPrefix}-awaiting`}
            className={
              scored.length && awaitingEvidence.length
                ? "text-sm font-semibold"
                : "sr-only"
            }
          >
            {`Matches awaiting enough evidence (${awaitingEvidence.length})`}
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Students who haven't completed a rated swap yet—still open for
            requests.
          </p>
          <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
            {awaitingEvidence.map((peer) => (
              <MatchCard
                key={peer.id}
                peer={peer}
                onRequest={() => onRequest(peer)}
                skillFilter={skillFilter}
                mode={mode}
              />
            ))}
          </div>
        </section>
      )}
      {scored.length > 0 && (
        <section aria-labelledby={`${idPrefix}-scored`} className="space-y-3">
          <h3
            id={`${idPrefix}-scored`}
            className={
              scored.length && awaitingEvidence.length
                ? "text-sm font-semibold"
                : "sr-only"
            }
          >
            Peers with match scores ({scored.length})
          </h3>
          <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
            {scored.map((peer) => (
              <MatchCard
                key={peer.id}
                peer={peer}
                onRequest={() => onRequest(peer)}
                skillFilter={skillFilter}
                mode={mode}
              />
            ))}
          </div>
        </section>
      )}
      {listings.length > 0 && <section aria-label={`Marketplace student profiles (${listings.length})`} className="space-y-3"><h3 className="text-sm font-semibold">General skill listings</h3><p className="text-xs text-slate-600 dark:text-slate-300">These profiles do not currently form a reciprocal skill match. No compatibility score is calculated.</p><div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">{listings.map(peer => <MatchCard key={peer.id} peer={peer} onRequest={() => onRequest(peer)} mode="hub" skillFilter={skillFilter} />)}</div></section>}
    </div>
  );
}