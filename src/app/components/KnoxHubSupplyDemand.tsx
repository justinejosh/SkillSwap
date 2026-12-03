import { useEffect, useMemo, useState } from "react";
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

const CARDS_PER_PAGE = 9;

export interface SkillTrendItem {
  key: string;
  name: string;
  category: string;
  offered: number;
  wanted: number;
  total: number;
}

interface KnoxHubSupplyDemandProps {
  skillTrends: SkillTrendItem[];
  matches: any[];
  activeSkillFilter: string | null;
  onSelectSkill: (skillName: string | null) => void;
  viewMode: "all" | "matches";
  onViewModeChange: (mode: "all" | "matches") => void;
}

function getSupplyDemandStatus(offered: number, wanted: number) {
  if (offered === 0 && wanted > 0) {
    return {
      key: "needs_mentors" as SupplyStatusKey,
      label: "Teaching listings needed",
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
      label: "Teaching listings",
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
  viewMode,
  onViewModeChange,
}: KnoxHubSupplyDemandProps) {
  const [category, setCategory] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | SupplyStatusKey>("");
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);

  // Reset to page 1 whenever filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [category, statusFilter, search]);

  const analytics = useMemo(() => {
    const source: SkillTrendItem[] =
      skillTrends.length > 0
        ? skillTrends
        : (() => {
            const counts: Record<string, SkillTrendItem> = {};
            matches.forEach((peer) => {
              peer.offeredSkills?.forEach((s: any) => {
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
                counts[key].offered += 1;
                counts[key].total += 1;
              });
              peer.wantedSkills?.forEach((s: any) => {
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
                counts[key].wanted += 1;
                counts[key].total += 1;
              });
            });
            return Object.values(counts);
          })();

    const query = search.trim().toLowerCase();

    const filtered = source
      .filter((item) => {
        if (item.offered <= 0 && item.wanted <= 0) return false;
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
        return b.total - a.total || b.wanted - a.wanted || byName;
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
      className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/90 dark:border-slate-800 p-6 sm:p-8 shadow-xs space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
        <div>
          {activeSkillFilter && (
            <div className="mb-1.5">
              <button
                type="button"
                onClick={() => onSelectSkill(null)}
                className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800/60 hover:bg-blue-100 transition-colors cursor-pointer"
              >
                Filtered directory by: {activeSkillFilter} ×
              </button>
            </div>
          )}
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Skill Supply & Demand
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Click any skill card to filter matching student profiles below.
          </p>
        </div>

        {/* Relocated View Mode Toggles */}
        <div className="inline-flex w-fit items-center p-1 rounded-xl border border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-800/70 shrink-0">
          <button
            type="button"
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
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="space-y-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
          <span>Category</span>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/70 px-3 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-2 focus:outline-blue-600"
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
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/70 px-3 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-2 focus:outline-blue-600"
          >
            <option value="">All Statuses</option>
            <option value="mentors_available">Teaching listings</option>
            <option value="needs_mentors">Teaching listings needed</option>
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
            onChange={(e) => setSearch(e.target.value)}
            className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/70 px-3 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-2 focus:outline-blue-600"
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
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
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
                onClick={() =>
                  setCurrentPage((p) => Math.min(analytics.totalPages, p + 1))
                }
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
              setCategory("");
              setStatusFilter("");
              setSearch("");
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
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {analytics.skills.map((item) => {
            const isSelected = activeSkillFilter === item.name;
            const status = getSupplyDemandStatus(item.offered, item.wanted);

            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectSkill(isSelected ? null : item.name)}
                className={`text-left p-4 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between gap-3 shadow-2xs ${
                  isSelected
                    ? "bg-[#D1E8FC]/80 dark:bg-blue-950/50 border-blue-500 dark:border-blue-400 ring-2 ring-blue-500/25"
                    : `${status.cardClassName} hover:-translate-y-0.5`
                }`}
              >
                {/* Header: Skill Name + Category + Status Badge */}
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold text-sm text-slate-900 dark:text-white leading-snug">
                      {item.name}
                    </span>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${status.badgeClassName}`}
                    >
                      {status.label}
                    </span>
                  </div>
                  <span className="inline-block rounded-md bg-white/80 dark:bg-slate-800/80 px-2 py-0.5 text-[10px] font-semibold capitalize text-slate-700 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700/70">
                    {item.category}
                  </span>
                </div>

                {/* Footer: Clean Mentor & Learner Pill Counters */}
                <div className="flex items-center gap-2 pt-2 border-t border-slate-900/10 dark:border-slate-700/60">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                      item.offered > 0
                        ? "bg-white/90 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300"
                        : "bg-white/50 dark:bg-slate-800/70 text-slate-400 dark:text-slate-500"
                    }`}
                  >
                    <GraduationCap className="size-3.5 shrink-0" />
                    {item.offered} {item.offered === 1 ? "teaching listing" : "teaching listings"}
                  </span>

                  <span
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                      item.wanted > 0
                        ? "bg-white/90 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
                        : "bg-white/50 dark:bg-slate-800/70 text-slate-400 dark:text-slate-500"
                    }`}
                  >
                    <BookOpen className="size-3.5 shrink-0" />
                    {item.wanted} {item.wanted === 1 ? "Learner" : "Learners"}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}