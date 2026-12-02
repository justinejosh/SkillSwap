import { authenticatedFetch } from "@/app/lib/api";
import { MatchResults } from "@/app/components/MatchResults";
import { useState, useEffect, useMemo } from "react";
import { Link, useNavigate } from "react-router";
import { Button } from "@/app/components/ui/button";
import { Badge } from "@/app/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/app/components/ui/dialog";
import { Input } from "@/app/components/ui/input";
import { Label } from "@/app/components/ui/label";
import { ArrowLeft, Repeat, BarChart3 } from "lucide-react";
import { API_BASE_URL } from "@/config";

export default function KnoxHubPage() {
  const navigate = useNavigate();
  const [matches, setMatches] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Marketplace mode: "all" active student skills vs "matches" reciprocal only
  const [viewMode, setViewMode] = useState<"all" | "matches">("all");

  // Search & Filter State for the Hub
  const [searchQuery, setSearchQuery] = useState("");
  const [activeSkillFilter, setActiveSkillFilter] = useState<string | null>(
    null,
  );
  const [showAnalytics, setShowAnalytics] = useState(true);

  // Modal State
  const [selectedMatch, setSelectedMatch] = useState<any | null>(null);
  const [swapMessage, setSwapMessage] = useState(
    "Hi! I saw your listing on KnoxHub. Would you be interested in a bilateral skill swap?",
  );
  const [isRequesting, setIsRequesting] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [requestError, setRequestError] = useState("");

  useEffect(() => {
    fetchHubListings();
  }, []);

  const fetchHubListings = async () => {
    try {
      const token = localStorage.getItem("knoxite_token");
      if (!token) {
        navigate("/login");
        return;
      }

      const response = await authenticatedFetch(`${API_BASE_URL}/matches/hub`, {
        headers: {
          Authorization: `Bearer ${token}`,
          "bypass-tunnel-reminder": "true",
        },
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to fetch hub listings.");
      }

      setMatches(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  // DATA ANALYTICS ENGINE: Aggregates Supply (Teaches) vs Demand (Wants) across all active profiles
  const skillAnalytics = useMemo(() => {
    const counts: Record<
      string,
      { name: string; offered: number; wanted: number; total: number }
    > = {};

    matches.forEach((peer) => {
      peer.offeredSkills?.forEach((s: any) => {
        const key = s.name.trim();
        if (!counts[key])
          counts[key] = { name: key, offered: 0, wanted: 0, total: 0 };
        counts[key].offered += 1;
        counts[key].total += 1;
      });

      peer.wantedSkills?.forEach((s: any) => {
        const key = s.name.trim();
        if (!counts[key])
          counts[key] = { name: key, offered: 0, wanted: 0, total: 0 };
        counts[key].wanted += 1;
        counts[key].total += 1;
      });
    });

    const realSkills = Object.values(counts)
      .sort((a, b) => b.total - a.total)
      .slice(0, 6);

    const maxCount = Math.max(
      ...realSkills.map((s) => Math.max(s.offered, s.wanted)),
      1,
    );

    return { skills: realSkills, maxCount };
  }, [matches]);

  const reciprocalCount = useMemo(
    () => matches.filter((peer) => peer.isReciprocal).length,
    [matches],
  );

  // Filter hub cards by view mode, search query, or clicked analytics bar
  const filteredMatches = useMemo(() => {
    return matches.filter((peer) => {
      if (viewMode === "matches" && !peer.isReciprocal) return false;

      const q = (activeSkillFilter || searchQuery).toLowerCase().trim();
      if (!q) return true;

      const nameMatch = peer.name?.toLowerCase().includes(q);
      const offeredMatch = peer.offeredSkills?.some((s: any) =>
        s.name.toLowerCase().includes(q),
      );
      const wantedMatch = peer.wantedSkills?.some((s: any) =>
        s.name.toLowerCase().includes(q),
      );

      return nameMatch || offeredMatch || wantedMatch;
    });
  }, [matches, viewMode, searchQuery, activeSkillFilter]);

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
    } catch (error: any) {
      setRequestError(
        error instanceof Error
          ? error.message
          : "Unable to send this swap request. Please retry.",
      );
    } finally {
      setIsRequesting(false);
    }
  };

  return (
    <div className="min-h-screen knoxite-surface text-slate-900 dark:text-slate-100 font-sans flex flex-col relative overflow-x-hidden transition-colors duration-200">
      {/* 1. FLOATING GLASS HEADER */}
      <div className="sticky top-4 z-30 px-4 sm:px-6">
        <header className="max-w-7xl mx-auto flex items-center justify-between px-4 sm:px-5 py-3.5 rounded-2xl bg-white/85 dark:bg-slate-900/85 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="flex items-center gap-2.5">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => navigate("/dashboard")}
              className="size-9 rounded-xl text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-800 hover:text-blue-700 transition-colors shrink-0"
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
              <div className="size-9 bg-blue-600 rounded-xl flex items-center justify-center text-white font-black text-lg shadow-md shadow-blue-600/25">
                K
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-xl font-black text-slate-900 dark:text-white tracking-tight">
                  KnoxHub
                </span>
              </div>
            </Link>
          </div>

          <div className="flex items-center gap-2.5">
            {successMessage && (
              <Badge className="bg-emerald-600 text-white font-semibold px-3 py-1 rounded-lg">
                {successMessage}
              </Badge>
            )}
          </div>
        </header>
      </div>

      {/* 2. MAIN HUB CONTENT */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 pt-8 pb-20 space-y-8 relative z-10">
        {isLoading ? (
          <KnoxHubSkeleton showAnalytics={showAnalytics} />
        ) : (
          <>
            {/* TOP INTRO & SEARCH / FILTER TOOLBAR */}
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
              <div className="space-y-2.5">
                <h1 className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight">
                  Explore Active Student Skills
                </h1>
                <p className="text-sm text-slate-500 dark:text-slate-400 max-w-2xl">
                  Browse skills shared across KnoxHub, filter to compatible
                  reciprocal matches, or click a bar in the supply & demand
                  chart to filter by skill.
                </p>

                {/* Marketplace View Toggle */}
                <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80">
                  <button
                    type="button"
                    onClick={() => setViewMode("all")}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      viewMode === "all"
                        ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                    }`}
                  >
                    All Active Skills ({matches.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("matches")}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      viewMode === "matches"
                        ? "bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-2xs"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                    }`}
                  >
                    Compatible Matches ({reciprocalCount})
                  </button>
                </div>
              </div>

              {/* Unified Action Controls */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full lg:w-auto">
                <div className="relative flex-1 sm:w-72">
                  <Input
                    placeholder="Filter by skill or student name..."
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setActiveSkillFilter(null);
                    }}
                    className="h-11 rounded-xl bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 text-sm shadow-2xs focus-visible:ring-blue-600"
                  />
                  {(searchQuery || activeSkillFilter) && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setSearchQuery("");
                        setActiveSkillFilter(null);
                      }}
                      className="absolute right-1 top-1 text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 px-2 h-9 rounded-lg"
                    >
                      Reset
                    </Button>
                  )}
                </div>

                <Button
                  variant="outline"
                  onClick={() => setShowAnalytics(!showAnalytics)}
                  className="h-11 px-4 gap-2 rounded-xl bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 hover:-translate-y-0.5 active:scale-[0.98] transition-all text-xs font-bold shrink-0 shadow-2xs"
                >
                  <BarChart3 className="size-4 text-blue-600 dark:text-blue-400" />
                  {showAnalytics ? "Hide Supply & Demand" : "Show Supply & Demand"}
                </Button>
              </div>
            </div>

            {/* DATA ANALYTICS VISUALIZATION */}
            {showAnalytics && !error && (
              <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/90 dark:border-slate-800 p-6 sm:p-8 shadow-xs space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      {activeSkillFilter && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800/60">
                          Filtered by: {activeSkillFilter}
                        </span>
                      )}
                    </div>
                    <h2 className="text-lg font-black text-slate-900 dark:text-white mt-1.5">
                      Skill Supply & Demand Across Active Profiles
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {`Comparison of skills being taught versus skills requested across ${matches.length} active student ${matches.length === 1 ? "profile" : "profiles"}.`}
                    </p>
                  </div>

                  <div className="flex items-center gap-5 text-xs font-bold shrink-0">
                    <div className="flex items-center gap-2">
                      <span className="size-3 rounded-xs bg-blue-600 inline-block" />
                      <span className="text-slate-700 dark:text-slate-300">
                        Teaches (Supply)
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="size-3 rounded-xs bg-emerald-500 inline-block" />
                      <span className="text-slate-700 dark:text-slate-300">
                        Wants to Learn (Demand)
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-5">
                  {skillAnalytics.skills.map((item) => {
                    const offeredWidth = Math.max(
                      Math.round((item.offered / skillAnalytics.maxCount) * 100),
                      item.offered > 0 ? 8 : 0,
                    );
                    const wantedWidth = Math.max(
                      Math.round((item.wanted / skillAnalytics.maxCount) * 100),
                      item.wanted > 0 ? 8 : 0,
                    );
                    const isSelected = activeSkillFilter === item.name;

                    return (
                      <div
                        key={item.name}
                        onClick={() =>
                          setActiveSkillFilter(isSelected ? null : item.name)
                        }
                        className={`p-3.5 rounded-2xl border transition-all cursor-pointer ${
                          isSelected
                            ? "bg-blue-50/50 dark:bg-blue-950/40 border-blue-300 dark:border-blue-500/50 shadow-2xs"
                            : "bg-slate-50/70 dark:bg-slate-800/60 border-slate-200/60 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs mb-2">
                          <span className="font-bold text-slate-900 dark:text-white capitalize">
                            {item.name}
                          </span>
                          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            {item.offered} Mentors • {item.wanted} Learners
                          </span>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center gap-2">
                            <span className="w-12 text-[10px] font-bold uppercase text-blue-600 dark:text-blue-400 text-right shrink-0">
                              Teaches
                            </span>
                            <div className="flex-1 h-2.5 bg-slate-200/80 dark:bg-slate-700 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-blue-600 rounded-full transition-all duration-700"
                                style={{ width: `${offeredWidth}%` }}
                              />
                            </div>
                            <span className="w-5 text-[11px] font-bold text-slate-700 dark:text-slate-300 text-right">
                              {item.offered}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <span className="w-12 text-[10px] font-bold uppercase text-emerald-600 dark:text-emerald-400 text-right shrink-0">
                              Wants
                            </span>
                            <div className="flex-1 h-2.5 bg-slate-200/80 dark:bg-slate-700 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-emerald-500 rounded-full transition-all duration-700"
                                style={{ width: `${wantedWidth}%` }}
                              />
                            </div>
                            <span className="w-5 text-[11px] font-bold text-slate-700 dark:text-slate-300 text-right">
                              {item.wanted}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* DIRECTORY LISTINGS GRID */}
            {error ? (
              <div className="max-w-lg mx-auto bg-white dark:bg-slate-900 rounded-3xl border border-amber-200 dark:border-amber-900/50 p-8 text-center space-y-4 shadow-xs">
                <span className="text-[11px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 inline-block">
                  Profile Action Required
                </span>
                <h3 className="text-xl font-black text-slate-900 dark:text-white">
                  Complete Your Skill Profile First
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {error}
                </p>
                <Button
                  onClick={() => navigate("/my-skills")}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs h-11 px-6 shadow-sm shadow-blue-600/20"
                >
                  Configure My Skills
                </Button>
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
                {(searchQuery || activeSkillFilter || viewMode !== "all") && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSearchQuery("");
                      setActiveSkillFilter(null);
                      setViewMode("all");
                    }}
                    className="rounded-xl text-xs font-bold border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Show All Active Skills
                  </Button>
                )}
              </div>
            ) : (
              <MatchResults
                matches={filteredMatches}
                onRequest={setSelectedMatch}
                idPrefix="hub-matches"
                mode={viewMode === "all" ? "hub" : "matches"}
              />
            )}

            {/* 3. REQUEST SWAP MODAL */}
            <Dialog
              open={!!selectedMatch}
              onOpenChange={(open) => {
                if (!open) {
                  setSelectedMatch(null);
                  setRequestError("");
                }
              }}
            >
              <DialogContent className="max-w-[90vw] md:max-w-md rounded-3xl p-6 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
                <DialogHeader className="space-y-1">
                  <DialogTitle className="text-xl font-black text-slate-900 dark:text-white">
                    Send a Swap Request
                  </DialogTitle>
                  <DialogDescription className="text-xs text-slate-500 dark:text-slate-400">
                    Sending a skill exchange request to{" "}
                    <span className="font-bold text-slate-800 dark:text-slate-200">
                      {selectedMatch?.name}
                    </span>
                    .
                  </DialogDescription>
                </DialogHeader>
                {requestError && (
                  <p
                    role="alert"
                    className="text-sm text-red-700 dark:text-red-300"
                  >
                    {requestError}
                  </p>
                )}

                {selectedMatch && (
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between text-xs my-1">
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 dark:text-slate-400 block">
                        They Teach
                      </span>
                      <span className="font-bold text-blue-600 dark:text-blue-400 capitalize">
                        {selectedMatch.matchingOfferedSkills?.[0]?.name ||
                          "Listed Skill"}
                      </span>
                    </div>
                    <div className="bg-blue-600 text-white p-1.5 rounded-lg">
                      <Repeat className="size-3.5" />
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] font-bold uppercase text-slate-400 dark:text-slate-400 block">
                        They Want
                      </span>
                      <span className="font-bold text-emerald-700 dark:text-emerald-400 capitalize">
                        {selectedMatch.matchingWantedSkills?.[0]?.name ||
                          "Peer Skill"}
                      </span>
                    </div>
                  </div>
                )}

                <div className="space-y-2 py-1">
                  <Label
                    htmlFor="message"
                    className="text-[11px] text-slate-600 dark:text-slate-300 uppercase font-bold tracking-wider"
                  >
                    Introductory Message
                  </Label>
                  <Input
                    id="message"
                    value={swapMessage}
                    onChange={(e) => setSwapMessage(e.target.value)}
                    className="text-sm h-11 rounded-xl border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus-visible:ring-blue-600"
                  />
                </div>

                <DialogFooter className="flex-row gap-2.5 pt-2">
                  <Button
                    variant="outline"
                    onClick={() => setSelectedMatch(null)}
                    className="flex-1 text-xs font-semibold rounded-xl h-11 border-slate-200 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    Cancel
                  </Button>
                  <Button
                    onClick={handleSubmitSwapRequest}
                    disabled={isRequesting}
                    className="flex-[2] bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl h-11 shadow-md shadow-blue-600/20 hover:-translate-y-0.5 active:scale-[0.98] transition-all"
                  >
                    {isRequesting ? "Sending Request..." : "Send Swap Request"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </>
        )}
      </main>
    </div>
  );
}

function KnoxHubSkeleton({ showAnalytics }: { showAnalytics: boolean }) {
  return (
    <div aria-busy="true" aria-label="Loading matches..." className="space-y-8 animate-pulse">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
        <div className="space-y-2">
          <div className="h-9 w-72 sm:w-80 rounded-xl bg-slate-200/80 dark:bg-slate-800" />
          <div className="h-4 w-full max-w-xl rounded-lg bg-slate-200/60 dark:bg-slate-800/70" />
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full lg:w-auto">
          <div className="h-11 w-full sm:w-72 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800" />
          <div className="h-11 w-full sm:w-44 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800" />
        </div>
      </div>

      {showAnalytics && (
        <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/90 dark:border-slate-800 p-6 sm:p-8 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div className="space-y-2">
              <div className="h-4 w-36 rounded bg-slate-200/70 dark:bg-slate-800" />
              <div className="h-5 w-64 rounded-lg bg-slate-200/80 dark:bg-slate-800" />
              <div className="h-3.5 w-80 max-w-full rounded bg-slate-200/60 dark:bg-slate-800/70" />
            </div>
            <div className="flex items-center gap-5">
              <div className="h-3.5 w-28 rounded bg-slate-200/70 dark:bg-slate-800" />
              <div className="h-3.5 w-32 rounded bg-slate-200/70 dark:bg-slate-800" />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-5">
            {Array.from({ length: 6 }).map((_, index) => (
              <div
                key={index}
                className="p-3.5 rounded-2xl bg-slate-50/70 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-800 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="h-3.5 w-28 rounded bg-slate-200/80 dark:bg-slate-700" />
                  <div className="h-3 w-32 rounded bg-slate-200/60 dark:bg-slate-700/70" />
                </div>
                <div className="space-y-2">
                  <div className="h-2.5 w-full rounded-full bg-slate-200/70 dark:bg-slate-700" />
                  <div className="h-2.5 w-4/5 rounded-full bg-slate-200/70 dark:bg-slate-700" />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {Array.from({ length: 6 }).map((_, index) => (
          <div
            key={index}
            className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/90 dark:border-slate-800 p-5 shadow-xs space-y-4"
          >
            <div className="flex items-center gap-3">
              <div className="size-11 rounded-full bg-slate-200/80 dark:bg-slate-800 shrink-0" />
              <div className="space-y-1.5 flex-1">
                <div className="h-4 w-32 rounded bg-slate-200/80 dark:bg-slate-800" />
                <div className="h-3 w-20 rounded bg-slate-200/60 dark:bg-slate-800/70" />
              </div>
            </div>
            <div className="space-y-2">
              <div className="h-3 w-24 rounded bg-slate-200/70 dark:bg-slate-800" />
              <div className="flex gap-1.5">
                <div className="h-6 w-20 rounded-full bg-slate-200/60 dark:bg-slate-800/80" />
                <div className="h-6 w-24 rounded-full bg-slate-200/60 dark:bg-slate-800/80" />
              </div>
            </div>
            <div className="pt-2">
              <div className="h-10 w-full rounded-xl bg-slate-200/70 dark:bg-slate-800" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}