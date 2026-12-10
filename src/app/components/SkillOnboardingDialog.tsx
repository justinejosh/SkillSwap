import { useEffect, useMemo, useState } from "react";
import { Check, Loader2, Search } from "lucide-react";
import { api } from "@/app/lib/api";
import { type SkillPreset } from "@/app/components/SkillPresetInput";
import { Button } from "@/app/components/ui/button";
import { Input } from "@/app/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/app/components/ui/dialog";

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

const CATEGORY_LABELS: Record<(typeof SKILL_CATEGORIES)[number], string> = {
  technology: "Technology",
  creative: "Creative",
  music: "Music",
  language: "Language",
  lifestyle: "Lifestyle",
  business: "Business",
  academic: "Academic",
  other: "Other",
};

const STEPS = [
  { id: 1, label: "Welcome" },
  { id: 2, label: "Teach" },
  { id: 3, label: "Learn" },
  { id: 4, label: "Confirm" },
] as const;

type StepNumber = 1 | 2 | 3 | 4;

interface SkillOnboardingDialogProps {
  open: boolean;
  userId?: string | null;
  userName?: string;
  onComplete: () => void;
}

export function SkillOnboardingDialog({
  open,
  userId,
  userName,
  onComplete,
}: SkillOnboardingDialogProps) {
  const [step, setStep] = useState<StepNumber>(1);
  const [presets, setPresets] = useState<SkillPreset[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState("");

  const [teachCategory, setTeachCategory] = useState<string>("all");
  const [teachSearch, setTeachSearch] = useState("");
  const [selectedTeachKeys, setSelectedTeachKeys] = useState<string[]>([]);

  const [learnCategory, setLearnCategory] = useState<string>("all");
  const [learnSearch, setLearnSearch] = useState("");
  const [selectedLearnKeys, setSelectedLearnKeys] = useState<string[]>([]);

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const firstName = useMemo(() => {
    const trimmed = (userName || "").trim();
    if (!trimmed) return "Student";
    return trimmed.split(/\s+/)[0] || "Student";
  }, [userName]);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setCatalogLoading(true);
    setCatalogError("");
    api<{ presets: SkillPreset[] }>("/profile/skill-catalog", {
      signal: controller.signal,
    })
      .then((data) => {
        if (!Array.isArray(data.presets)) {
          throw new Error("Skill catalog is unavailable.");
        }
        setPresets(data.presets);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setCatalogError(
          err instanceof Error
            ? err.message
            : "Unable to load predefined skills.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setCatalogLoading(false);
        }
      });

    return () => controller.abort();
  }, [open]);

  const presetByKey = useMemo(() => {
    const map = new Map<string, SkillPreset>();
    for (const preset of presets) {
      map.set(preset.key, preset);
    }
    return map;
  }, [presets]);

  const selectedTeachSet = useMemo(
    () => new Set(selectedTeachKeys),
    [selectedTeachKeys],
  );
  const selectedLearnSet = useMemo(
    () => new Set(selectedLearnKeys),
    [selectedLearnKeys],
  );

  const selectedTeachSkills = useMemo(
    () =>
      selectedTeachKeys
        .map((key) => presetByKey.get(key))
        .filter((p): p is SkillPreset => Boolean(p)),
    [selectedTeachKeys, presetByKey],
  );

  const selectedLearnSkills = useMemo(
    () =>
      selectedLearnKeys
        .map((key) => presetByKey.get(key))
        .filter((p): p is SkillPreset => Boolean(p)),
    [selectedLearnKeys, presetByKey],
  );

  const toggleTeachSkill = (key: string) => {
    setSelectedTeachKeys((prev) => {
      if (prev.includes(key)) {
        return prev.filter((item) => item !== key);
      }
      return [...prev, key];
    });
    // Keep teach and learn mutually exclusive if the user goes back and adds a skill to Teach.
    setSelectedLearnKeys((prev) => prev.filter((item) => item !== key));
  };

  const toggleLearnSkill = (key: string) => {
    if (selectedTeachSet.has(key)) return;
    setSelectedLearnKeys((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
  };

  const handleConfirm = async () => {
    if (saving || selectedTeachKeys.length === 0 || selectedLearnKeys.length === 0) {
      return;
    }
    setSaving(true);
    setSaveError("");
    try {
      for (const presetKey of selectedTeachKeys) {
        await api("/profile/skills/offer", {
          method: "POST",
          body: JSON.stringify({ presetKey }),
        });
      }
      for (const presetKey of selectedLearnKeys) {
        await api("/profile/skills/want", {
          method: "POST",
          body: JSON.stringify({ presetKey }),
        });
      }
      if (userId) {
        try {
          localStorage.setItem(
            `knoxite:skill-onboarding:v1:${encodeURIComponent(userId)}`,
            "true",
          );
        } catch {
          // Ignore storage restrictions; profile now has saved skills.
        }
      }
      onComplete();
    } catch (err: unknown) {
      setSaveError(
        err instanceof Error
          ? err.message
          : "Unable to save your skills right now. Please try again.",
      );
    } finally {
      setSaving(false);
    }
  };

  const renderSkillTray = (mode: "teach" | "learn") => {
    const activeCategory = mode === "teach" ? teachCategory : learnCategory;
    const setActiveCategory = mode === "teach" ? setTeachCategory : setLearnCategory;
    const searchQuery = mode === "teach" ? teachSearch : learnSearch;
    const setSearchQuery = mode === "teach" ? setTeachSearch : setLearnSearch;
    const normalizedSearch = searchQuery.trim().toLowerCase();

    const matchesSearch = (preset: SkillPreset) =>
      !normalizedSearch || preset.name.toLowerCase().includes(normalizedSearch);

    const categoriesToShow =
      activeCategory === "all"
        ? SKILL_CATEGORIES
        : SKILL_CATEGORIES.filter((cat) => cat === activeCategory);

    const grouped = categoriesToShow
      .map((cat) => ({
        category: cat,
        label: CATEGORY_LABELS[cat],
        skills: presets.filter((p) => p.category === cat && matchesSearch(p)),
      }))
      .filter((group) => group.skills.length > 0);

    const renderPill = (preset: SkillPreset) => {
      const isSelected =
        mode === "teach"
          ? selectedTeachSet.has(preset.key)
          : selectedLearnSet.has(preset.key);
      const isTeachingInLearn = mode === "learn" && selectedTeachSet.has(preset.key);
      const isDisabled = Boolean(preset.conflict) || isTeachingInLearn;

      const selectedClasses =
        mode === "teach"
          ? "bg-[#CFE8B6]/70 border-emerald-600 text-emerald-950 font-semibold dark:bg-emerald-950/70 dark:border-emerald-500 dark:text-emerald-100"
          : "bg-[#D1E8FC]/80 border-blue-600 text-blue-950 font-semibold dark:bg-blue-950/70 dark:border-blue-500 dark:text-blue-100";

      const unselectedClasses =
        "border-[#BDE0FE]/80 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800";

      const disabledClasses =
        "border-slate-200 bg-slate-100 text-slate-400 opacity-60 cursor-not-allowed dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-500";

      return (
        <button
          key={preset.key}
          type="button"
          disabled={isDisabled}
          aria-pressed={isSelected}
          onClick={() =>
            mode === "teach"
              ? toggleTeachSkill(preset.key)
              : toggleLearnSkill(preset.key)
          }
          className={`inline-flex items-center rounded-full border px-3 py-1.5 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 ${
            isDisabled
              ? disabledClasses
              : isSelected
                ? selectedClasses
                : unselectedClasses
          }`}
        >
          <span>{preset.name}</span>
          {isTeachingInLearn && (
            <span className="ml-1 text-[10px] font-normal">(Teaching)</span>
          )}
        </button>
      );
    };

    return (
      <div className="space-y-3">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search predefined skills..."
            aria-label={
              mode === "teach"
                ? "Search skills you can teach"
                : "Search skills you want to learn"
            }
            className="h-10 rounded-xl border-slate-200 bg-white pl-9 text-sm text-slate-900 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>

        <div
          role="tablist"
          aria-label="Skill categories"
          className="flex flex-wrap gap-1.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeCategory === "all"}
            onClick={() => setActiveCategory("all")}
            className={`rounded-full px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 ${
              activeCategory === "all"
                ? "bg-blue-600 text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            }`}
          >
            All
          </button>
          {SKILL_CATEGORIES.map((category) => (
            <button
              key={category}
              type="button"
              role="tab"
              aria-selected={activeCategory === category}
              onClick={() => setActiveCategory(category)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 ${
                activeCategory === category
                  ? "bg-blue-600 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              }`}
            >
              {CATEGORY_LABELS[category]}
            </button>
          ))}
        </div>

        <div className="max-h-[260px] overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/50 p-3 dark:border-slate-800 dark:bg-slate-900/40">
          {catalogLoading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500 dark:text-slate-400">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              <span>Loading skills...</span>
            </div>
          ) : catalogError ? (
            <p role="alert" className="py-6 text-center text-sm text-red-700 dark:text-red-300">
              {catalogError}
            </p>
          ) : grouped.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
              No matching skills found.
            </p>
          ) : activeCategory === "all" ? (
            <div className="space-y-4">
              {grouped.map((group) => (
                <div key={group.category} className="space-y-2">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {group.label}
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {group.skills.map(renderPill)}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {grouped[0].skills.map(renderPill)}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <Dialog open={open}>
      <DialogContent
        onInteractOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
        className="w-full max-w-[calc(100%-2rem)] sm:max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100 [&>[data-slot=dialog-close]]:hidden"
      >
        {/* Top 4-Node Stepper Progress Bar */}
        <nav aria-label="Onboarding progress" className="mb-2">
          <ol className="flex items-center justify-between">
            {STEPS.map((item, idx) => {
              const isCompleted = step > item.id;
              const isActive = step === item.id;
              const isConnectorDone = step > item.id;

              return (
                <li
                  key={item.id}
                  aria-current={isActive ? "step" : undefined}
                  className={`flex items-center ${idx < STEPS.length - 1 ? "flex-1" : ""}`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-colors ${
                        isCompleted
                          ? "bg-emerald-600 text-white"
                          : isActive
                            ? "bg-blue-600 text-white"
                            : "bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                      }`}
                    >
                      {isCompleted ? (
                        <Check className="size-3.5" aria-hidden="true" />
                      ) : (
                        item.id
                      )}
                    </span>
                    <span
                      className={`hidden text-xs font-semibold sm:inline ${
                        isCompleted
                          ? "text-emerald-700 dark:text-emerald-400"
                          : isActive
                            ? "text-blue-600 dark:text-blue-400"
                            : "text-slate-400 dark:text-slate-500"
                      }`}
                    >
                      {item.label}
                    </span>
                  </div>
                  {idx < STEPS.length - 1 && (
                    <div
                      aria-hidden="true"
                      className={`mx-2 h-0.5 flex-1 rounded-full transition-colors ${
                        isConnectorDone
                          ? "bg-emerald-600"
                          : "bg-slate-200 dark:bg-slate-800"
                      }`}
                    />
                  )}
                </li>
              );
            })}
          </ol>
        </nav>

        {step === 1 && (
          <>
            <DialogHeader className="space-y-2 text-left">
              <DialogTitle className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Welcome to KnoxHub, {firstName}!
              </DialogTitle>
              <DialogDescription className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Before entering Knoxite, you’ll pick the skills you can teach and
                the skills you want to learn so we can match you with fellow
                students.
              </DialogDescription>
            </DialogHeader>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-300">
              <ul className="space-y-1.5">
                <li>1. Choose at least one skill you can teach.</li>
                <li>2. Choose at least one skill you want to learn.</li>
                <li>3. Review your selections and hop into your dashboard.</li>
              </ul>
            </div>

            <DialogFooter>
              <Button
                type="button"
                onClick={() => setStep(2)}
                className="h-11 rounded-xl bg-blue-600 px-6 font-semibold text-white hover:bg-blue-700"
              >
                Get Started
              </Button>
            </DialogFooter>
          </>
        )}

        {step === 2 && (
          <>
            <DialogHeader className="space-y-1 text-left">
              <DialogTitle className="text-xl font-bold text-slate-900 dark:text-white">
                What skills can you teach?
              </DialogTitle>
              <DialogDescription className="text-sm text-slate-600 dark:text-slate-300">
                Select at least 1 skill you’re confident sharing with peers.{" "}
                <span className="font-medium text-emerald-700 dark:text-emerald-400">
                  ({selectedTeachKeys.length} selected)
                </span>
              </DialogDescription>
            </DialogHeader>

            {renderSkillTray("teach")}

            <DialogFooter className="flex-row justify-between sm:justify-between">
              <Button
                type="button"
                variant="outline"
                onClick={() => setStep(1)}
                className="h-10 rounded-xl"
              >
                Back
              </Button>
              <Button
                type="button"
                disabled={selectedTeachKeys.length === 0}
                onClick={() => setStep(3)}
                className="h-10 rounded-xl bg-blue-600 px-5 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                Continue
              </Button>
            </DialogFooter>
          </>
        )}

        {step === 3 && (
          <>
            <DialogHeader className="space-y-1 text-left">
              <DialogTitle className="text-xl font-bold text-slate-900 dark:text-white">
                What do you want to learn?
              </DialogTitle>
              <DialogDescription className="text-sm text-slate-600 dark:text-slate-300">
                Select at least 1 skill you’d like to learn from peers.{" "}
                <span className="font-medium text-blue-600 dark:text-blue-400">
                  ({selectedLearnKeys.length} selected)
                </span>
              </DialogDescription>
            </DialogHeader>

            {renderSkillTray("learn")}

            <DialogFooter className="flex-row justify-between sm:justify-between">
              <Button
                type="button"
                variant="outline"
                onClick={() => setStep(2)}
                className="h-10 rounded-xl"
              >
                Back
              </Button>
              <Button
                type="button"
                disabled={selectedLearnKeys.length === 0}
                onClick={() => setStep(4)}
                className="h-10 rounded-xl bg-blue-600 px-5 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                Continue
              </Button>
            </DialogFooter>
          </>
        )}

        {step === 4 && (
          <>
            <DialogHeader className="space-y-1 text-left">
              <DialogTitle className="text-xl font-bold text-slate-900 dark:text-white">
                Confirm your skills
              </DialogTitle>
              <DialogDescription className="text-sm text-slate-600 dark:text-slate-300">
                Review your selections before entering Knoxite.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 dark:border-slate-800 dark:bg-slate-900/40">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  Can Teach ({selectedTeachSkills.length})
                </h3>
                <div className="flex flex-wrap gap-2">
                  {selectedTeachSkills.map((skill) => (
                    <span
                      key={skill.key}
                      className="inline-flex items-center rounded-full border border-emerald-600 bg-[#CFE8B6]/70 px-3 py-1.5 text-xs font-semibold text-emerald-950 dark:border-emerald-500 dark:bg-emerald-950/70 dark:text-emerald-100"
                    >
                      {skill.name}
                    </span>
                  ))}
                </div>
              </div>

              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 dark:border-slate-800 dark:bg-slate-900/40">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                  Wants to Learn ({selectedLearnSkills.length})
                </h3>
                <div className="flex flex-wrap gap-2">
                  {selectedLearnSkills.map((skill) => (
                    <span
                      key={skill.key}
                      className="inline-flex items-center rounded-full border border-blue-600 bg-[#D1E8FC]/80 px-3 py-1.5 text-xs font-semibold text-blue-950 dark:border-blue-500 dark:bg-blue-950/70 dark:text-blue-100"
                    >
                      {skill.name}
                    </span>
                  ))}
                </div>
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400">
                You can edit your selected skills at the My Skills page later.
              </p>

              {saveError && (
                <p
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300"
                >
                  {saveError}
                </p>
              )}
            </div>

            <DialogFooter className="flex-row justify-between sm:justify-between">
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => setStep(3)}
                className="h-10 rounded-xl"
              >
                Back
              </Button>
              <Button
                type="button"
                disabled={saving}
                onClick={handleConfirm}
                className="h-11 rounded-xl bg-blue-600 px-6 font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {saving ? (
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    Saving...
                  </span>
                ) : (
                  "Hop in to Knoxite"
                )}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
