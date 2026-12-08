import { useMemo, type RefObject } from "react";
import { peerIsReciprocal, type PeerMatch } from "./MatchCard";
import {
  GraduationCap,
  BookOpen,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

const SKILL_CATEGORIES = [
  "technology",
  "creative",
  "music",
  "language",
  "lifestyle",
  "business",
  "academic",
  "other",
] as const;

type SupplyStatusKey =
  | "needs_mentors"
  | "high_demand"
  | "mentors_available"
  | "balanced";

const CARDS_PER_PAGE = 6;
const filterControl = "h-11 w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-base text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600 sm:h-10 sm:text-sm dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-100";

export interface SkillTrendItem {
  key: string;
  name: string;
  category: string;
  offered: number | null;
  wanted: number | null;
  total: number;
}

interface KnoxHubSupplyDemandProps {
  skillTrends: SkillTrendItem[];
  matches: PeerMatch[];
  activeSkillFilter: string | null;
  onSelectSkill: (skillName: string | null) => void;
  headingRef: RefObject<HTMLHeadingElement>;
  viewMode: "all" | "matches";
  onViewModeChange: (mode: "all" | "matches") => void;
  filters: URLSearchParams;
  onFiltersChange: (values: Record<string, string | null>) => void;
}

const skillKey = (name: string) => name.trim().toLowerCase();
const visibleSkills = (peer: PeerMatch, mutual: boolean) => ({
  offered: (mutual ? peer.matchingOfferedSkills : peer.offeredSkills) ?? [],
  wanted: (mutual ? peer.matchingWantedSkills : peer.wantedSkills) ?? [],
});

function peopleBySkill(peers: PeerMatch[], mutual: boolean) {
  const skills = new Map<string, { offered: Set<string>; wanted: Set<string> }>();
  for (const peer of peers) {
    if (mutual && !peerIsReciprocal(peer)) continue;
    const visible = visibleSkills(peer, mutual);
    for (const direction of ["offered", "wanted"] as const) {
      for (const skill of visible[direction]) {
        const key = skillKey(skill.name);
        const counts = skills.get(key) ?? { offered: new Set<string>(), wanted: new Set<string>() };
        counts[direction].add(peer.id);
        skills.set(key, counts);
      }
    }
  }
  return skills;
}

export function matchesHubSkill(peer: PeerMatch, name: string, mutual: boolean) {
  const key = skillKey(name);
  const { offered, wanted } = visibleSkills(peer, mutual);
  return offered.some(skill => skillKey(skill.name) === key) ||
    wanted.some(skill => skillKey(skill.name) === key);
}

function peopleLabel(count: number | null, noun: "mentor" | "learner") {
  return count === null ? `${noun === "mentor" ? "Mentor" : "Learner"} count unavailable` : `${count} ${noun}${count === 1 ? "" : "s"}`;
}

function getSupplyDemandStatus(offered: number | null, wanted: number | null) {
  if (offered === null || wanted === null) return {
    key: "unavailable", label: "Demand unavailable",
    badgeClassName: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
    cardClassName: "bg-slate-50 border-slate-200 dark:bg-slate-800 dark:border-slate-700",
  };
  if (offered === 0 && wanted > 0) {
    return {
      key: "needs_mentors" as SupplyStatusKey,
      label: "Mentors needed",
      badgeClassName:
        "bg-white/90 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-300/90 dark:border-amber-800/60",
      cardClassName:
        "bg-[#F4D7B8]/40 dark:bg-amber-950/25 border-amber-200/90 dark:border-amber-800/50 hover:bg-[#F4D7B8]/65 dark:hover:bg-amber-950/40",
    };
  }
  if (wanted > offered) {
    return {
      key: "high_demand" as SupplyStatusKey,
      label: "High Demand",
      badgeClassName:
        "bg-white/90 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-[#B7D29A] dark:border-emerald-800/60",
      cardClassName:
        "bg-[#CFE8B6]/45 dark:bg-emerald-950/25 border-[#B7D29A] dark:border-emerald-800/50 hover:bg-[#CFE8B6]/70 dark:hover:bg-emerald-950/40",
    };
  }
  if (offered > wanted) {
    return {
      key: "mentors_available" as SupplyStatusKey,
      label: "Mentors available",
      badgeClassName:
        "bg-white/90 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border-[#BDE0FE] dark:border-blue-800/60",
      cardClassName:
        "bg-[#D1E8FC]/45 dark:bg-blue-950/25 border-[#BDE0FE] dark:border-blue-800/50 hover:bg-[#D1E8FC]/70 dark:hover:bg-blue-950/40",
    };
  }
  return {
    key: "balanced" as SupplyStatusKey,
    label: "Balanced",
    badgeClassName:
      "bg-slate-100/90 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-slate-700",
    cardClassName:
      "bg-slate-50/70 dark:bg-slate-800/50 border-slate-200/70 dark:border-slate-800 hover:bg-white dark:hover:bg-slate-800/80 hover:border-slate-300 dark:hover:border-slate-700",
  };
}

function getVisiblePages(current: number, total: number): (number | "...")[] {
  if (total <= 5) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  if (current <= 3) return [1, 2, 3, 4, "...", total];
  if (current >= total - 2)
    return [1, "...", total - 3, total - 2, total - 1, total];
  return [1, "...", current - 1, current, current + 1, "...", total];
}

export function KnoxHubSupplyDemand({
  skillTrends,
  matches,
  activeSkillFilter,
  onSelectSkill,
  headingRef,
  viewMode,
  onViewModeChange,
  filters,
  onFiltersChange,
}: KnoxHubSupplyDemandProps) {
  const category = filters.get("category") ?? "";
  const statusFilter = filters.get("supply") ?? "";
  const search = filters.get("q") ?? "";
  const currentPage = Math.max(1, Number.parseInt(filters.get("page") ?? "", 10) || 1);
  const updateFilters = (values: Record<string, string>) => onFiltersChange({ ...values, page: null });
  const setCurrentPage = (page: number) => onFiltersChange({ page: page > 1 ? String(page) : null });
  const listedPeople = useMemo(() => peopleBySkill(matches, viewMode === "matches"), [matches, viewMode]);

  const analytics = useMemo(() => {
    const source: SkillTrendItem[] =
      skillTrends.length > 0
        ? skillTrends
        : (() => {
            const counts: Record<string, SkillTrendItem> = {};
            const allPeople = peopleBySkill(matches, false);
            matches.forEach((peer) => {
              peer.offeredSkills?.forEach((s) => {
                const name = s.name.trim();
                const key = s.id || name.toLowerCase();
                if (!counts[key]) {
                  counts[key] = {
                    key,
                    name,
                    category: (s.category || "other").toLowerCase(),
                    offered: 0,
                    wanted: 0,
                    total: 0,
                  };
                }
              });
              peer.wantedSkills?.forEach((s) => {
                const name = s.name.trim();
                const key = s.id || name.toLowerCase();
                if (!counts[key]) {
                  counts[key] = {
                    key,
                    name,
                    category: (s.category || "other").toLowerCase(),
                    offered: 0,
                    wanted: 0,
                    total: 0,
                  };
                }
              });
            });
            return Object.values(counts).map(item => {
              const people = allPeople.get(skillKey(item.name));
              const offered = people?.offered.size ?? 0;
              const wanted = people?.wanted.size ?? 0;
              return { ...item, offered, wanted, total: offered + wanted };
            });
          })();

    const query = search.trim().toLowerCase();

    const filtered = source
      .filter((item) => {
        if (item.offered === 0 && item.wanted === 0) return false;
        if (category && item.category !== category) return false;
        if (statusFilter) {
          const itemStatus = getSupplyDemandStatus(item.offered, item.wanted);
          if (itemStatus.key !== statusFilter) return false;
        }
        if (query && !item.name.toLowerCase().includes(query)) return false;
        return true;
      })
      .sort((a, b) => {
        const byName = a.name.localeCompare(b.name);
        return b.total - a.total || (b.wanted ?? -1) - (a.wanted ?? -1) || byName;
      });

    const totalPages = Math.max(1, Math.ceil(filtered.length / CARDS_PER_PAGE));
    const safePage = Math.min(currentPage, totalPages);
    const startIndex = (safePage - 1) * CARDS_PER_PAGE;
    const visible = filtered.slice(startIndex, startIndex + CARDS_PER_PAGE);

    return {
      skills: visible,
      totalMatching: filtered.length,
      totalPages,
      safePage,
      rangeStart: filtered.length === 0 ? 0 : startIndex + 1,
      rangeEnd: Math.min(startIndex + CARDS_PER_PAGE, filtered.length),
    };
  }, [skillTrends, matches, category, statusFilter, search, currentPage]);

  const visiblePages = useMemo(
    () => getVisiblePages(analytics.safePage, analytics.totalPages),
    [analytics.safePage, analytics.totalPages],
  );

  const hasActiveFilters = Boolean(category || statusFilter || search);

  return (
    <section
      aria-label="Skill Supply and Demand"
      className="space-y-3 rounded-2xl border border-slate-200/90 bg-white p-3 shadow-xs sm:p-4 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 ref={headingRef} tabIndex={-1} className="knoxhub-scroll-target text-lg font-bold text-slate-900 dark:text-white">
            Skill Supply & Demand
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Select a skill to filter the directory. Counts show other students in this view. Demand includes your own eligible skills.
          </p>
        </div>

        {/* Relocated View Mode Toggles */}
        <div role="group" aria-label="Directory view" className="inline-flex max-w-full items-center rounded-xl border border-slate-200 bg-slate-50/80 p-1 dark:border-slate-800 dark:bg-slate-800/70">
          <button
            type="button"
            aria-pressed={viewMode === "all"}
            onClick={() => onViewModeChange("all")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              viewMode === "all"
                ? "bg-blue-600 text-white shadow-xs"
                : "text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            All Active Skills
          </button>
          <button
            type="button"
            aria-pressed={viewMode === "matches"}
            onClick={() => onViewModeChange("matches")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              viewMode === "matches"
                ? "bg-blue-600 text-white shadow-xs"
                : "text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            Compatible Matches
          </button>
        </div>
      </div>

      {/* 3-Column Filter Controls */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <label className="space-y-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
          <span>Category</span>
          <select
            value={category}
            onChange={(e) => updateFilters({ category: e.target.value })}
            className={filterControl}
          >
            <option value="">All Categories</option>
            {SKILL_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c[0].toUpperCase() + c.slice(1)}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
          <span>Supply status</span>
          <select
            value={statusFilter}
            onChange={(e) => updateFilters({ supply: e.target.value })}
            className={filterControl}
          >
            <option value="">All Statuses</option>
            <option value="mentors_available">Mentors available</option>
            <option value="needs_mentors">Mentors needed</option>
            <option value="high_demand">High Demand</option>
            <option value="balanced">Balanced</option>
          </select>
        </label>

        <label className="space-y-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
          <span>Search skills</span>
          <input
            type="search"
            placeholder="e.g. Excel, Japanese..."
            value={search}
            onChange={(e) => updateFilters({ q: e.target.value })}
            className={`${filterControl} placeholder:text-slate-500 dark:placeholder:text-slate-400`}
          />
        </label>
      </div>

      {/* Pagination Bar & Status Line */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          {analytics.totalPages > 1 && (
            <nav
              aria-label="Skill pages"
              className="inline-flex items-center gap-1.5"
            >
              <button
                type="button"
                aria-label="Previous page"
                disabled={analytics.safePage <= 1}
                onClick={() => setCurrentPage(analytics.safePage - 1)}
                className="size-8 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/70 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
              >
                <ChevronLeft className="size-4" />
              </button>

              {visiblePages.map((page, idx) =>
                page === "..." ? (
                  <span
                    key={`ellipsis-${idx}`}
                    className="px-1.5 text-xs font-semibold text-slate-400 select-none"
                  >
                    …
                  </span>
                ) : (
                  <button
                    key={page}
                    type="button"
                    aria-current={
                      analytics.safePage === page ? "page" : undefined
                    }
                    onClick={() => setCurrentPage(page)}
                    className={`size-8 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      analytics.safePage === page
                        ? "bg-blue-600 text-white shadow-xs"
                        : "border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                    }`}
                  >
                    {page}
                  </button>
                ),
              )}

              <button
                type="button"
                aria-label="Next page"
                disabled={analytics.safePage >= analytics.totalPages}
                onClick={() => setCurrentPage(analytics.safePage + 1)}
                className="size-8 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/70 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
              >
                <ChevronRight className="size-4" />
              </button>
            </nav>
          )}

          <p role="status" className="text-xs text-slate-500 dark:text-slate-400">
            {analytics.totalMatching === 0
              ? "Showing 0 active skills"
              : `Showing ${analytics.rangeStart}–${analytics.rangeEnd} of ${analytics.totalMatching} active skills`}
          </p>
        </div>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={() => {
              updateFilters({ category: "", supply: "", q: "" });
            }}
            className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
          >
            Clear filters
          </button>
        )}
      </div>

      {analytics.skills.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
          No active skills match these filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {analytics.skills.map((item) => {
            const isSelected = activeSkillFilter === item.name;
            const status = getSupplyDemandStatus(item.offered, item.wanted);
            const people = listedPeople.get(skillKey(item.name));
            const mentors = item.offered === null ? null : people?.offered.size ?? 0;
            const learners = item.wanted === null ? null : people?.wanted.size ?? 0;

            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectSkill(isSelected ? null : item.name)}
                className={`flex min-w-0 cursor-pointer flex-col items-start justify-between gap-1 rounded-xl border px-3 py-2 text-left sm:gap-1.5 sm:p-2.5 shadow-2xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-300 ${
                  isSelected
                    ? "bg-[#D1E8FC]/80 dark:bg-blue-950/50 border-blue-500 dark:border-blue-400 ring-2 ring-blue-500/25"
                    : status.cardClassName
                }`}
              >
                <span className="text-sm font-bold leading-snug text-slate-900 [overflow-wrap:anywhere] dark:text-white">{item.name}</span>
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-xs font-semibold capitalize text-slate-700 dark:text-slate-300">{item.category}</span>
                    <span
                      className={`rounded-full border px-2 text-xs font-semibold ${status.badgeClassName}`}
                    >
                      {status.label}
                    </span>
                </span>

                <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-semibold ${
                      mentors !== null && mentors > 0
                        ? "text-blue-800 dark:text-blue-300"
                        : "text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    <GraduationCap className="size-3.5 shrink-0" aria-hidden="true" />
                    {peopleLabel(mentors, "mentor")}
                  </span>

                  <span
                    className={`inline-flex items-center gap-1 text-xs font-semibold ${
                      learners !== null && learners > 0
                        ? "text-emerald-800 dark:text-emerald-300"
                        : "text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    <BookOpen className="size-3.5 shrink-0" aria-hidden="true" />
                    {peopleLabel(learners, "learner")}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
