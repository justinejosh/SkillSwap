import { SwapRequestDialog } from "@/app/components/SwapRequestDialog";
import { KnoxiteLogo } from "@/app/components/KnoxiteLogo";
import { HelpGuideDialog } from "@/app/components/HelpGuideDialog";
import { LoadingContent } from "@/app/components/PageSkeleton";
import { authenticatedFetch } from "@/app/lib/api";
import { peerIsReciprocal, type PeerMatch, type RecommendationDisclosures } from "@/app/components/MatchCard";
import { currentAccountId } from "@/app/lib/theme";
import { studentMessage } from "@/app/lib/studentCopy";
import { MatchResults } from "@/app/components/MatchResults";
import {
  KnoxHubSupplyDemand,
  matchesHubSkill,
  SkillTrendItem,
} from "@/app/components/KnoxHubSupplyDemand";
import { useState, useEffect, useMemo, useCallback, useRef, type ReactNode } from "react";
import { PersonalName } from "@/app/components/PersonalName";
import { Link, useNavigate, useNavigationType, useSearchParams } from "react-router";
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

let previousVisit: { account: string | null; query: string; top: number; cards: Map<string, RecommendationDisclosures> } | undefined;

function scrollToHubHeading(heading: HTMLElement | null, header: HTMLElement | null) {
  if (!heading) return;
  const headerStyle = header?.parentElement && getComputedStyle(header.parentElement);
  const inset = header && headerStyle?.position === "sticky"
    ? header.getBoundingClientRect().height + (Number.parseFloat(headerStyle.top) || 0) + 16
    : 16;
  heading.style.scrollMarginBlockStart = `${inset}px`;
  heading.focus({ preventScroll: true });
  heading.scrollIntoView({
    block: "start",
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
  });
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
            : null;
      const wanted =
        typeof entry.wanted === "number"
          ? entry.wanted
          : typeof entry.demand === "number"
            ? entry.demand
            : null;
      const total =
        typeof entry.total === "number" ? entry.total : (offered ?? 0) + (wanted ?? 0);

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
  const [matches, setMatches] = useState<PeerMatch[]>([]);
  const [skillTrends, setSkillTrends] = useState<SkillTrendItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const selectedSkillScroll = useRef<string | undefined>(undefined);
  const skillHeading = useRef<HTMLHeadingElement>(null);
  const resultsHeading = useRef<HTMLHeadingElement>(null);
  const errorHeading = useRef<HTMLHeadingElement>(null);
  const header = useRef<HTMLElement>(null);
  const [error, setError] = useState<string | null>(null);

  const [urlParams, setUrlParams] = useSearchParams();
  const [params, setParams] = useState(urlParams);
  const currentParams = useRef(params);
  const navigationType = useNavigationType();
  const query = params.toString();
  const visit = navigationType === "POP" && previousVisit?.query === query && previousVisit.account === currentAccountId()
    ? previousVisit : undefined;
  const pendingScroll = useRef(visit?.top);
  const disclosures = useRef(visit?.cards ?? new Map<string, RecommendationDisclosures>());
  const viewMode = params.get("view") === "matches" ? "matches" : "all";
  const activeSkillFilter = params.get("skill");
  const setFilters = (values: Record<string, string | null>, replace = true) => {
    const next = new URLSearchParams(currentParams.current);
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    currentParams.current = next;
    setParams(next);
    setUrlParams(next, { replace, preventScrollReset: true });
  };

  useEffect(() => {
    if (navigationType === "POP") {
      selectedSkillScroll.current = undefined;
      currentParams.current = urlParams;
      setParams(urlParams);
    }
  }, [navigationType, urlParams]);

  useEffect(() => {
    const top = pendingScroll.current;
    if (isLoading || error || top === undefined) return;
    const frame = requestAnimationFrame(() => {
      window.scrollTo({ top, behavior: "instant" });
      pendingScroll.current = undefined;
      previousVisit = undefined;
    });
    return () => cancelAnimationFrame(frame);
  }, [isLoading, error]);

  useEffect(() => {
    const skill = selectedSkillScroll.current;
    if (isLoading || skill === undefined || skill !== activeSkillFilter) return;
    const frame = requestAnimationFrame(() => {
      selectedSkillScroll.current = undefined;
      scrollToHubHeading(error ? errorHeading.current : resultsHeading.current, header.current);
    });
    return () => cancelAnimationFrame(frame);
  }, [activeSkillFilter, error, isLoading]);

  function selectSkill(skill: string | null) {
    pendingScroll.current = undefined;
    selectedSkillScroll.current = skill ?? undefined;
    setFilters({ skill }, false);
  }

  const [selectedMatch, setSelectedMatch] = useState<PeerMatch | null>(null);
  const [swapMessage, setSwapMessage] = useState(
    "Hi! I saw your listing on KnoxHub. Would you be interested in a skill swap?",
  );
  const [isRequesting, setIsRequesting] = useState(false);
  const [successMessage, setSuccessMessage] = useState<ReactNode>("");
  const [requestError, setRequestError] = useState("");

  const fetchHubListings = useCallback(async () => {
    const controller = new AbortController();
    const deadline = window.setTimeout(() => controller.abort(), 15000);
    setIsLoading(true);
    try {
      const token = localStorage.getItem("knoxite_token");
      if (!token) {
        navigate("/login");
        return;
      }

      const response = await authenticatedFetch(`${API_BASE_URL}/matches/hub?format=discovery-v1`, {
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${token}`,
          "bypass-tunnel-reminder": "true",
        },
      });

      const data = await response.json();
      if (localStorage.getItem("knoxite_token") !== token) return;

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
      setHasLoaded(true);
      setError(null);
    } catch (err: unknown) {
      setError(
        controller.signal.aborted ? "Loading listings timed out. Please retry." :
          err instanceof Error ? err.message : "Failed to fetch hub listings.",
      );
    } finally {
      window.clearTimeout(deadline);
      setIsLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    fetchHubListings();
  }, [fetchHubListings]);

  const filteredMatches = useMemo(() => {
    return matches.filter((peer) => {
      if (viewMode === "matches" && !peerIsReciprocal(peer)) return false;
      return !activeSkillFilter || matchesHubSkill(peer, activeSkillFilter, viewMode === "matches");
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

      setSuccessMessage(<>Swap request sent to <PersonalName>{selectedMatch.name}</PersonalName>!</>);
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
    <div data-recommendation-page className="min-h-screen knoxite-surface text-slate-900 dark:text-slate-100 font-sans flex flex-col relative transition-colors duration-200">
      <div className="sticky top-4 z-30 px-4 sm:px-6">
        <header ref={header} className="knoxite-student-header max-w-7xl mx-auto flex-wrap">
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

          <div className="ml-auto flex shrink-0 items-center">
            <HelpGuideDialog />
          </div>
          {successMessage && (
            <Badge role="status" className="max-w-full whitespace-normal rounded-lg bg-emerald-600 px-3 py-1 font-semibold text-white [overflow-wrap:anywhere]">
              {successMessage}
            </Badge>
          )}
        </header>
      </div>

      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 pt-6 pb-20 space-y-5 relative z-10" onClickCapture={event => {
        if (event.target instanceof Element && event.target.closest('a[href^="/students/"]'))
          previousVisit = { account: currentAccountId(), query, top: window.scrollY, cards: new Map(disclosures.current) };
      }}>
        {isLoading && !hasLoaded ? (
          <LoadingContent layout="hub" label="Loading matches..." />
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
                onSelectSkill={selectSkill}
                headingRef={skillHeading}
                viewMode={viewMode}
                onViewModeChange={value => setFilters({ view: value === "all" ? null : value })}
                filters={params}
                onFiltersChange={setFilters}
              />
            )}

            {/* DIRECTORY LISTINGS GRID */}
            {error ? (
              <div role="alert" className="max-w-lg mx-auto bg-white dark:bg-slate-900 rounded-3xl border border-amber-200 dark:border-amber-900/50 p-8 text-center space-y-4 shadow-xs">
                <span className="text-[11px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 inline-block">
                  Listings unavailable
                </span>
                <h3 ref={errorHeading} tabIndex={-1} className="knoxhub-scroll-target text-xl font-black text-slate-900 dark:text-white">
                  Unable to load KnoxHub
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {error}
                </p>
                {activeSkillFilter && <p className="text-sm [overflow-wrap:anywhere]">Student skill filter: {activeSkillFilter}</p>}
                <Button
                  onClick={() => void fetchHubListings()}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs h-11 px-6 shadow-sm shadow-blue-600/20"
                >
                  Retry listings
                </Button>
              </div>
            ) : (
              <MatchResults
                matches={filteredMatches}
                onRequest={setSelectedMatch}
                idPrefix="hub-matches"
                mode={viewMode === "matches" ? "matches" : "hub"}
                skillFilter={activeSkillFilter || ""}
                onClearSkillFilter={() => {
                  selectedSkillScroll.current = undefined;
                  setFilters({ skill: null });
                }}
                headingRef={resultsHeading}
                onChangeSkill={() => scrollToHubHeading(skillHeading.current, header.current)}
                disclosures={disclosures.current}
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
