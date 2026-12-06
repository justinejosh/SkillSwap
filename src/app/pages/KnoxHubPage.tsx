import { SwapRequestDialog } from "@/app/components/SwapRequestDialog";
import { KnoxiteLogo } from "@/app/components/KnoxiteLogo";
import { HelpGuideDialog } from "@/app/components/HelpGuideDialog";
import { LoadingContent } from "@/app/components/PageSkeleton";
import { authenticatedFetch } from "@/app/lib/api";
import { peerIsReciprocal } from "@/app/components/MatchCard";
import { studentMessage } from "@/app/lib/studentCopy";
import { MatchResults } from "@/app/components/MatchResults";
import {
  KnoxHubSupplyDemand,
  SkillTrendItem,
} from "@/app/components/KnoxHubSupplyDemand";
import { useState, useEffect, useMemo, useCallback } from "react";
import { Link, useNavigate } from "react-router";
import { Button } from "@/app/components/ui/button";
import { Badge } from "@/app/components/ui/badge";
import { ArrowLeft } from "lucide-react";
import { API_BASE_URL } from "@/config";

interface RawSkillTrend {
  key?: string;
  id?: string;
  name?: string;
  category?: string | null;
  offered?: number;
  wanted?: number;
  supply?: number;
  demand?: number;
  total?: number;
}

function normalizeSkillTrends(rawTrends: unknown): SkillTrendItem[] {
  if (!Array.isArray(rawTrends)) return [];

  return rawTrends
    .map((entry: RawSkillTrend, index: number): SkillTrendItem | null => {
      const name = typeof entry?.name === "string" ? entry.name.trim() : "";
      if (!name) return null;

      const offered =
        typeof entry.offered === "number"
          ? entry.offered
          : typeof entry.supply === "number"
            ? entry.supply
            : 0;
      const wanted =
        typeof entry.wanted === "number"
          ? entry.wanted
          : typeof entry.demand === "number"
            ? entry.demand
            : 0;
      const total =
        typeof entry.total === "number" ? entry.total : offered + wanted;

      return {
        key: entry.key || entry.id || `${name.toLowerCase()}-${index}`,
        name,
        category:
          typeof entry.category === "string" && entry.category.trim()
            ? entry.category.trim().toLowerCase()
            : "other",
        offered,
        wanted,
        total,
      };
    })
    .filter((item): item is SkillTrendItem => item !== null);
}

export default function KnoxHubPage() {
  const navigate = useNavigate();
  const [matches, setMatches] = useState<any[]>([]);
  const [skillTrends, setSkillTrends] = useState<SkillTrendItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<"all" | "matches">("all");
  const [activeSkillFilter, setActiveSkillFilter] = useState<string | null>(
    null,
  );

  const [selectedMatch, setSelectedMatch] = useState<any | null>(null);
  const [swapMessage, setSwapMessage] = useState(
    "Hi! I saw your listing on KnoxHub. Would you be interested in a skill swap?",
  );
  const [isRequesting, setIsRequesting] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [requestError, setRequestError] = useState("");

  const fetchHubListings = useCallback(async () => {
    setIsLoading(true);
    try {
      const token = localStorage.getItem("knoxite_token");
      if (!token) {
        navigate("/login");
        return;
      }

      const response = await authenticatedFetch(`${API_BASE_URL}/matches/hub?format=discovery-v1`, {
        headers: {
          Authorization: `Bearer ${token}`,
          "bypass-tunnel-reminder": "true",
        },
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to fetch hub listings.");
      }

      if (Array.isArray(data)) {
        setMatches(data);
        setSkillTrends([]);
      } else {
        setMatches(Array.isArray(data?.listings) ? data.listings : []);
        setSkillTrends(normalizeSkillTrends(data?.skillTrends));
      }
      setError(null);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Failed to fetch hub listings.",
      );
    } finally {
      setIsLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    fetchHubListings();
  }, [fetchHubListings]);

  const hasActiveDiscoveryFilter = Boolean(
    activeSkillFilter || viewMode === "matches",
  );

  const filteredMatches = useMemo(() => {
    const q = (activeSkillFilter || "").toLowerCase().trim();

    return matches.filter((peer) => {
      if (viewMode === "matches") {
        if (!peerIsReciprocal(peer)) return false;
        if (!q) return true;

        const mutualOfferedMatch = (peer.matchingOfferedSkills ?? []).some(
          (s: any) => s.name?.toLowerCase().includes(q),
        );
        const mutualWantedMatch = (peer.matchingWantedSkills ?? []).some(
          (s: any) => s.name?.toLowerCase().includes(q),
        );

        return mutualOfferedMatch || mutualWantedMatch;
      }

      if (!q) return true;

      const offeredMatch = (peer.offeredSkills ?? []).some((s: any) =>
        s.name?.toLowerCase().includes(q),
      );
      const wantedMatch = (peer.wantedSkills ?? []).some((s: any) =>
        s.name?.toLowerCase().includes(q),
      );

      return offeredMatch || wantedMatch;
    });
  }, [matches, viewMode, activeSkillFilter]);

  const handleSubmitSwapRequest = async () => {
    if (!selectedMatch) return;
    setIsRequesting(true);
    setRequestError("");

    try {
      const token = localStorage.getItem("knoxite_token");
      const targetWantedSkillId = selectedMatch.matchingWantedSkills?.[0]?.id;
      const targetOfferedSkillId = selectedMatch.matchingOfferedSkills?.[0]?.id;

      const response = await authenticatedFetch(`${API_BASE_URL}/swaps/request`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          "bypass-tunnel-reminder": "true",
        },
        body: JSON.stringify({
          receiverId: selectedMatch.id,
          offeredSkillId: targetWantedSkillId,
          wantedSkillId: targetOfferedSkillId,
          message: swapMessage,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to send request.");
      }

      setSuccessMessage(`Swap request sent to ${selectedMatch.name}!`);
      setTimeout(() => setSuccessMessage(""), 4000);
      setSelectedMatch(null);
      fetchHubListings();
    } catch (error: unknown) {
      setRequestError(
        error instanceof Error
          ? studentMessage(error.message)
          : "Unable to send this swap request. Please retry.",
      );
    } finally {
      setIsRequesting(false);
    }
  };

  return (
    <div className="min-h-screen knoxite-surface text-slate-900 dark:text-slate-100 font-sans flex flex-col relative overflow-x-hidden transition-colors duration-200">
      <div className="sticky top-4 z-30 px-4 sm:px-6">
        <header className="knoxite-student-header max-w-7xl mx-auto">
          <div className="flex items-center gap-2.5">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => navigate("/dashboard")}
              className="knoxite-student-back text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-800 hover:text-blue-700 transition-colors shrink-0"
              title="Back to Dashboard"
            >
              <ArrowLeft className="size-5" />
            </Button>

            <div className="h-5 w-[1px] bg-slate-200 dark:bg-slate-800 mx-0.5 hidden sm:block" />

            <Link
              to="/dashboard"
              aria-label="Knoxite dashboard"
              className="flex min-w-0 items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-300"
            >
              <KnoxiteLogo className="size-9" />
              <div className="flex items-baseline gap-2">
                <span className="text-xl font-black text-slate-900 dark:text-white tracking-tight">
                  KnoxHub
                </span>
              </div>
            </Link>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <HelpGuideDialog />
            {successMessage && (
              <Badge className="bg-emerald-600 text-white font-semibold px-3 py-1 rounded-lg">
                {successMessage}
              </Badge>
            )}
          </div>
        </header>
      </div>

      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 pt-8 pb-20 space-y-7 relative z-10">
        {isLoading ? (
          <KnoxHubSkeleton />
        ) : (
          <>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
              Explore Active Student Skills
            </h1>

            {/* DATA ANALYTICS VISUALIZATION (Primary discovery hub) */}
            {!error && (
              <KnoxHubSupplyDemand
                skillTrends={skillTrends}
                matches={matches}
                activeSkillFilter={activeSkillFilter}
                onSelectSkill={setActiveSkillFilter}
                viewMode={viewMode}
                onViewModeChange={setViewMode}
              />
            )}

            {/* DIRECTORY LISTINGS GRID */}
            {error ? (
              <div className="max-w-lg mx-auto bg-white dark:bg-slate-900 rounded-3xl border border-amber-200 dark:border-amber-900/50 p-8 text-center space-y-4 shadow-xs">
                <span className="text-[11px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 inline-block">
                  Listings unavailable
                </span>
                <h3 className="text-xl font-black text-slate-900 dark:text-white">
                  Unable to load KnoxHub
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {error}
                </p>
                <Button
                  onClick={() => void fetchHubListings()}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs h-11 px-6 shadow-sm shadow-blue-600/20"
                >
                  Retry listings
                </Button>
              </div>
            ) : !hasActiveDiscoveryFilter ? (
              <div className="text-center py-12 px-6 bg-white dark:bg-slate-900 rounded-3xl border border-dashed border-slate-300 dark:border-slate-800 space-y-2">
                <h2 className="text-base font-black text-slate-900 dark:text-white">
                  Select a skill above to view matching students
                </h2>
                <p className="text-slate-500 dark:text-slate-400 text-xs max-w-md mx-auto leading-relaxed">
                  Choose a discovery filter to browse student profiles. Click any
                  skill card in{" "}
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    Skill Supply &amp; Demand
                  </span>{" "}
                  or switch to{" "}
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    Compatible Matches
                  </span>{" "}
                  to view peers.
                </p>
              </div>
            ) : filteredMatches.length === 0 ? (
              <div className="text-center py-16 px-6 bg-white dark:bg-slate-900 rounded-3xl border border-dashed border-slate-300 dark:border-slate-800 space-y-3">
                <h2 className="text-lg font-black text-slate-900 dark:text-white">
                  No hub listings match your filter
                </h2>
                <p className="text-slate-500 dark:text-slate-400 text-xs max-w-sm mx-auto">
                  Try clearing your search filter, switching tabs, or adding more
                  skills to your profile.
                </p>
                {(activeSkillFilter || viewMode !== "all") && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setActiveSkillFilter(null);
                      setViewMode("all");
                    }}
                    className="rounded-xl text-xs font-bold border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Reset Filters
                  </Button>
                )}
              </div>
            ) : (
              <MatchResults
                matches={filteredMatches}
                onRequest={setSelectedMatch}
                idPrefix="hub-matches"
                mode={viewMode === "matches" ? "matches" : "hub"}
                skillFilter={activeSkillFilter || ""}
              />
            )}

            {/* 3. REQUEST SWAP MODAL */}
            <SwapRequestDialog
              open={!!selectedMatch}
              recipient={selectedMatch?.name}
              teach={selectedMatch?.matchingWantedSkills?.[0]?.name}
              learn={selectedMatch?.matchingOfferedSkills?.[0]?.name}
              note={swapMessage}
              onNoteChange={setSwapMessage}
              onCancel={() => { setSelectedMatch(null); setRequestError(""); }}
              onSend={handleSubmitSwapRequest}
              busy={isRequesting}
              error={requestError}
            />
          </>
        )}
      </main>
    </div>
  );
}

function KnoxHubSkeleton() {
  return <LoadingContent layout="cards" twoColumns label="Loading matches..." />;
}
