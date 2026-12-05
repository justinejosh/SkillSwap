import { KnoxiteLogo } from "@/app/components/KnoxiteLogo";
import { LoadingContent } from "@/app/components/PageSkeleton";
import { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router";
import { Button } from "@/app/components/ui/button";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from "@/app/components/ui/alert-dialog";
import { Label } from "@/app/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/app/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/app/components/ui/select";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/app/components/ui/tabs";
import { ArrowLeft, Trash2, History } from "lucide-react";
import { api } from "@/app/lib/api";
import { AssessmentBadge, AssessmentLegend, assessmentAvailabilityNote } from "@/app/components/AssessmentBadge";
import { AssessmentPrompt } from "@/app/components/AssessmentPrompt";
import { SkillPresetInput } from "@/app/components/SkillPresetInput";

const secondaryButtonClass =
  "border-blue-200/90 bg-blue-50/70 text-blue-700 hover:bg-blue-100/80 hover:text-blue-800 dark:border-blue-800/80 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60 dark:hover:text-blue-200";

export default function MySkillsPage() {
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [prompt, setPrompt] = useState<{ offeringId: string } | null>(null);
  const [isAddSkillOpen, setIsAddSkillOpen] = useState(false);
  const [skillType, setSkillType] = useState<"offer" | "want">("offer");
  const [offeredSkills, setOfferedSkills] = useState<any[]>([]);
  const [wantedSkills, setWantedSkills] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [newSkillName, setNewSkillName] = useState("");
  const [newSkillCategory, setNewSkillCategory] = useState("technology");
  const [selectedPresetKey, setSelectedPresetKey] = useState<string>();
  const [activeTab, setActiveTab] = useState<"offered" | "wanted">("offered");
  const [removal, setRemoval] = useState<{
    id: string;
    type: "offer" | "want";
    name: string;
  } | null>(null);
  const [removing, setRemoving] = useState(false);
  const [removalError, setRemovalError] = useState("");
  const removalTriggerRef = useRef<HTMLElement | null>(null);
  const skillsTitleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    fetchMySkills();
  }, []);

  useEffect(() => {
    if (isAddSkillOpen) {
      setSelectedPresetKey(undefined);
      setNewSkillName("");
      setError("");
    }
  }, [isAddSkillOpen]);

  const fetchMySkills = async () => {
    try {
      const data = await api("/profile");
      setOfferedSkills(data.offeredSkills);
      setWantedSkills(data.wantedSkills);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setIsLoading(false);
    }
  };

  const normalizedSelected = newSkillName.trim().toLowerCase();
  const matchesSkill = (skill: any) =>
    (selectedPresetKey && skill.presetKey === selectedPresetKey) ||
    (normalizedSelected &&
      skill.name?.trim().toLowerCase() === normalizedSelected);

  const alreadyInOffered = Boolean(
    normalizedSelected && offeredSkills.some(matchesSkill),
  );
  const alreadyInWanted = Boolean(
    normalizedSelected && wantedSkills.some(matchesSkill),
  );

  const duplicateConflictMessage =
    skillType === "offer" && alreadyInOffered
      ? "This skill is already in your Can Teach list."
      : skillType === "want" && alreadyInWanted
        ? "This skill is already in your Want to Learn list."
        : skillType === "offer" && alreadyInWanted
          ? "Already listed under Want to Learn — remove it there first before adding it to Can Teach."
          : skillType === "want" && alreadyInOffered
            ? "Already listed under Can Teach — remove it there first before adding it to Want to Learn."
            : "";

  const handleAddSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!selectedPresetKey) {
      setError("Choose a predefined skill before saving.");
      return;
    }
    if (duplicateConflictMessage) {
      setError(duplicateConflictMessage);
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const saved = await api(`/profile/skills/${skillType}`, {
        method: "POST",
        body: JSON.stringify({ presetKey: selectedPresetKey }),
      });
      setIsAddSkillOpen(false);
      setNewSkillName("");
      setSelectedPresetKey(undefined);
      await fetchMySkills();
      if (
        skillType === "offer" &&
        saved.offering?.tier === "NOT_ASSESSED" &&
        saved.offering.basicAvailable &&
        !saved.offering.basicPromptDismissed
      ) {
        setPrompt({ offeringId: saved.offering.id });
      } else if (skillType === "offer" && saved.offering?.basicAvailable === false) {
        setNotice(
          "Teaching skill saved. Assessment is unavailable for this skill. You can still teach and participate in swaps.",
        );
      } else {
        setNotice("Skill saved.");
      }
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSkill = async () => {
    if (!removal || removing) return;
    setRemoving(true);
    setRemovalError("");
    try {
      await api(`/profile/skills/${removal.type}/${removal.id}`, {
        method: "DELETE",
      });
      await fetchMySkills();
      setRemoval(null);
      setNotice(
        "Skill removed. Earned tiers and assessment history are retained.",
      );
    } catch (e: any) {
      setRemovalError(
        e.message || "Unable to remove this skill. Please try again.",
      );
    } finally {
      setRemoving(false);
    }
  };

  const categories = [
    { value: "technology", label: "Technology" },
    { value: "creative", label: "Creative" },
    { value: "music", label: "Music" },
    { value: "language", label: "Language" },
    { value: "lifestyle", label: "Lifestyle" },
    { value: "business", label: "Business" },
    { value: "academic", label: "Academic" },
    { value: "other", label: "Other" },
  ];

  const renderEmptyState = (
    message: string,
    defaultType: "offer" | "want",
  ) => (
    <div className="col-span-full py-14 px-6 text-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 space-y-2.5">
      <p className="text-base font-bold text-slate-900 dark:text-white">
        {message}
      </p>
      <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
        Add skills to your profile so KnoxHub can find compatible students.
      </p>
      <Button
        onClick={() => {
          setSkillType(defaultType);
          setIsAddSkillOpen(true);
        }}
        variant="outline"
        size="sm"
        className={`mt-2 rounded-lg text-xs font-semibold ${secondaryButtonClass}`}
      >
        Add Your First Skill
      </Button>
    </div>
  );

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
                <span className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                  My Skills
                </span>
              </div>
            </Link>
          </div>

          <Dialog open={isAddSkillOpen} onOpenChange={setIsAddSkillOpen}>
            <DialogContent className="max-w-[95vw] sm:max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl p-6 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
              <DialogHeader className="space-y-1">
                <DialogTitle className="text-xl font-bold text-slate-900 dark:text-white">
                  Add New Skill
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-500 dark:text-slate-400">
                  Add a skill you can teach or want to learn.
                </DialogDescription>
              </DialogHeader>

              <form className="space-y-4 mt-2" onSubmit={handleAddSkill}>
                <div className="space-y-1.5">
                  <Label
                    htmlFor="skill-direction"
                    className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300"
                  >
                    Exchange Direction
                  </Label>
                  <Select
                    value={skillType}
                    onValueChange={(val: any) => {
                      setSkillType(val);
                      setError("");
                    }}
                  >
                    <SelectTrigger
                      id="skill-direction"
                      className="border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 h-10 rounded-lg text-sm"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100">
                      <SelectItem value="offer">
                        Can Teach (Offer a skill)
                      </SelectItem>
                      <SelectItem value="want">
                        Want to Learn (Request a skill)
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label
                    htmlFor="skill-category"
                    className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300"
                  >
                    Domain Category
                  </Label>
                  <Select
                    value={newSkillCategory}
                    onValueChange={(category) => {
                      setNewSkillCategory(category);
                      if (selectedPresetKey) setNewSkillName("");
                      setSelectedPresetKey(undefined);
                      setError("");
                    }}
                  >
                    <SelectTrigger
                      id="skill-category"
                      className="border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 h-10 rounded-lg text-sm"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100">
                      {categories.map((cat) => (
                        <SelectItem key={cat.value} value={cat.value}>
                          {cat.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <SkillPresetInput
                  value={newSkillName}
                  category={newSkillCategory}
                  onChange={(name, category, key) => {
                    setNewSkillName(name);
                    setNewSkillCategory(category);
                    setSelectedPresetKey(key);
                    setError("");
                  }}
                />

                {(duplicateConflictMessage || error) && (
                  <p
                    role="alert"
                    className="text-xs font-medium text-red-700 dark:text-red-300"
                  >
                    {duplicateConflictMessage || error}
                  </p>
                )}

                <Button
                  disabled={
                    saving ||
                    !selectedPresetKey ||
                    Boolean(duplicateConflictMessage)
                  }
                  type="submit"
                  className="w-full bg-blue-600 hover:bg-blue-700 h-10 font-semibold text-xs text-white rounded-lg mt-2"
                >
                  {saving ? "Saving..." : "Save Skill"}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </header>
      </div>

      {prompt && (
        <AssessmentPrompt
          offeringId={prompt.offeringId}
          level="BASIC"
          onClose={() => {
            setPrompt(null);
            void fetchMySkills();
          }}
        />
      )}

      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 pt-7 pb-20 space-y-5 relative z-10">
        {isLoading ? (
          <LoadingContent layout="cards" label="Loading your skills..." />
        ) : (
          <>
            <h1
              ref={skillsTitleRef}
              tabIndex={-1}
              className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight"
            >
              Set up your skill profile
            </h1>

            <Tabs
              value={activeTab}
              onValueChange={(val: any) => setActiveTab(val)}
              className="space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <TabsList className="inline-flex h-11 w-fit max-w-full items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
                  <TabsTrigger
                    value="offered"
                    className={`h-full flex-none rounded-lg border-0 px-3.5 text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-blue-600 ${
                      activeTab === "offered"
                        ? "!bg-blue-600 !text-white hover:!bg-blue-700"
                        : "bg-transparent text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                    }`}
                  >
                    Can Teach ({offeredSkills.length})
                  </TabsTrigger>

                  <TabsTrigger
                    value="wanted"
                    className={`h-full flex-none rounded-lg border-0 px-3.5 text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                      activeTab === "wanted"
                        ? "!bg-emerald-600 !text-white hover:!bg-emerald-700"
                        : "bg-transparent text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                    }`}
                  >
                    Want to Learn ({wantedSkills.length})
                  </TabsTrigger>
                </TabsList>

                <Button
                  onClick={() => setIsAddSkillOpen(true)}
                  className="h-10 shrink-0 rounded-lg bg-blue-600 px-4 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-blue-700"
                >
                  + Add Skill
                </Button>
              </div>

              {error && !isAddSkillOpen && (
                <p role="alert" className="text-red-700 dark:text-red-300">
                  {error}
                </p>
              )}
              {notice && (
                <p
                  role="status"
                  className="rounded-xl border border-slate-200/90 bg-white px-4 py-3 text-sm font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
                >
                  {notice}
                </p>
              )}

              <details className="w-fit max-w-2xl text-sm">
                <summary className="cursor-pointer font-medium text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
                  About skill badges
                </summary>
                <div className="mt-2"><AssessmentLegend showAvailability={false} /></div>
              </details>

              <div className="max-w-2xl space-y-1 text-sm text-slate-600 dark:text-slate-300">
                <p>{assessmentAvailabilityNote}</p>
                <AssessmentAvailabilityDialog />
              </div>

              <TabsContent value="offered" className="mt-0">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {offeredSkills.length === 0
                    ? renderEmptyState(
                        "You haven't added any skills to teach yet.",
                        "offer",
                      )
                    : offeredSkills.map((skill) => (
                        <SkillCard
                          key={skill.id}
                          skill={skill}
                          variant="blue"
                          onDelete={() => {
                            removalTriggerRef.current =
                              document.activeElement as HTMLElement;
                            setRemovalError("");
                            setRemoval({
                              id: skill.id,
                              type: "offer",
                              name: skill.name,
                            });
                          }}
                        />
                      ))}
                </div>
              </TabsContent>

              <TabsContent value="wanted" className="mt-0">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {wantedSkills.length === 0
                    ? renderEmptyState(
                        "What skill would you like to learn next?",
                        "want",
                      )
                    : wantedSkills.map((skill) => (
                        <SkillCard
                          key={skill.id}
                          skill={skill}
                          variant="emerald"
                          onDelete={() => {
                            removalTriggerRef.current =
                              document.activeElement as HTMLElement;
                            setRemovalError("");
                            setRemoval({
                              id: skill.id,
                              type: "want",
                              name: skill.name,
                            });
                          }}
                        />
                      ))}
                </div>
              </TabsContent>
            </Tabs>
          </>
        )}
      </main>

      <AlertDialog
        open={!!removal}
        onOpenChange={(open) => {
          if (!open && !removing) setRemoval(null);
        }}
      >
        <AlertDialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            (removalTriggerRef.current?.isConnected
              ? removalTriggerRef.current
              : skillsTitleRef.current
            )?.focus();
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this skill?</AlertDialogTitle>
            <AlertDialogDescription>
              <span className="break-words font-semibold">{removal?.name}</span>{" "}
              will be removed from your portfolio. Earned tiers and assessment
              history will be retained.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {removalError && (
            <p role="alert" className="text-sm text-red-700 dark:text-red-300">
              {removalError}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={removing}>Keep Skill</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 text-white hover:bg-red-700"
              disabled={removing}
              onClick={(event) => {
                event.preventDefault();
                void handleDeleteSkill();
              }}
            >
              {removing ? "Removing..." : "Remove Skill"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function AssessmentAvailabilityDialog() {
  type AvailableSkill = { id: string; name: string; category: string };
  const [open, setOpen] = useState(false);
  const [skills, setSkills] = useState<AvailableSkill[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    api<{ skills: AvailableSkill[] }>("/assessments/availability", { signal: controller.signal })
      .then(result => {
        if (!controller.signal.aborted) {
          if (Array.isArray(result.skills)) setSkills(result.skills);
          else setFailed(true);
        }
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [open, attempt]);

  return <Dialog open={open} onOpenChange={next => {
    if (next) { setSkills(null); setFailed(false); }
    setOpen(next);
  }}>
    <DialogTrigger asChild>
      <Button type="button" variant="outline" size="sm" className={secondaryButtonClass}>View available assessments</Button>
    </DialogTrigger>
    <DialogContent className="max-h-[85dvh] overflow-y-auto rounded-3xl pr-10">
      <DialogHeader>
        <DialogTitle>Available Basic assessments</DialogTitle>
        <DialogDescription>{assessmentAvailabilityNote}</DialogDescription>
      </DialogHeader>
      {failed ? <div className="space-y-2 text-sm">
        <p role="alert">Assessment availability could not be loaded.</p>
        <Button type="button" variant="outline" size="sm" onClick={() => { setFailed(false); setAttempt(attempt + 1); }}>Retry</Button>
      </div> : skills === null ? <p role="status" className="text-sm">Loading assessment availability…</p> :
        <div className="space-y-2 text-sm">
          <p role="status" className="font-semibold">{skills.length} available {skills.length === 1 ? "assessment" : "assessments"}</p>
          {skills.length === 0 ? <p>No Basic assessments are currently published.</p> :
            <ul aria-label="Available Basic assessments" className="divide-y rounded-xl border">
              {skills.map(skill => <li key={skill.id} className="break-words px-3 py-2">
                <span className="font-medium">{skill.name}</span>
                <span className="block text-xs capitalize text-muted-foreground">{skill.category}</span>
              </li>)}
            </ul>}
        </div>}
    </DialogContent>
  </Dialog>;
}

function SkillCard({
  skill,
  onDelete,
  variant = "blue",
}: {
  skill: any;
  onDelete: () => void;
  variant?: "blue" | "emerald";
}) {
  const isBlue = variant === "blue";
  const navigate = useNavigate();
  const earned = skill.tier === "AMATEUR" || skill.tier === "VERIFIED";
  const hasHistory = skill.hasAssessmentHistory === true;
  const canTakeBasic = !earned && (skill.activeBasicAttemptId || skill.basicAvailable === true);

  return (
    <div
      className={`rounded-2xl border p-4 shadow-2xs transition-colors flex flex-col justify-between gap-4 ${
        isBlue
          ? "border-[#BDE0FE] bg-[#D1E8FC]/55 hover:bg-[#D1E8FC]/80 dark:border-blue-800/60 dark:bg-blue-950/35 dark:hover:bg-blue-950/55"
          : "border-[#B7D29A] bg-[#CFE8B6]/55 hover:bg-[#CFE8B6]/80 dark:border-emerald-800/60 dark:bg-emerald-950/35 dark:hover:bg-emerald-950/55"
      }`}
    >
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider bg-white/90 dark:bg-slate-900/80 ${
              isBlue
                ? "border-[#BDE0FE] text-blue-800 dark:border-blue-800/60 dark:text-blue-200"
                : "border-[#B7D29A] text-emerald-800 dark:border-emerald-800/60 dark:text-emerald-200"
            }`}
          >
            {skill.category}
          </span>

          <div className="flex items-center gap-1">
            {isBlue && (earned || hasHistory || canTakeBasic) && <AssessmentBadge tier={skill.tier} />}
            <Button
              variant="ghost"
              size="icon"
              onClick={onDelete}
              className="size-8 text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-300 hover:bg-white/70 dark:hover:bg-rose-950/30 transition-colors rounded-lg shrink-0"
              title="Remove Skill"
              aria-label={`Remove ${skill.name}`}
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
        </div>

        <h3 className="text-base font-bold text-slate-900 dark:text-white capitalize break-words">
          {skill.name}
        </h3>
      </div>

      {isBlue && (canTakeBasic || hasHistory || !earned) && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-blue-900/10 dark:border-slate-800/80">
          {canTakeBasic ? (
            <Button
              size="sm"
              variant="outline"
              className={`rounded-lg bg-white/85 hover:bg-white ${secondaryButtonClass}`}
              onClick={() =>
                navigate(
                  skill.activeBasicAttemptId
                    ? `/assessments/${skill.activeBasicAttemptId}`
                    : `/assessments/offerings/${skill.offeringId}`,
                )
              }
            >
              {skill.activeBasicAttemptId
                ? "Resume Assessment"
                : "Take Assessment"}
            </Button>
          ) : (
            !earned && (
              <span className="text-xs text-slate-600 dark:text-slate-400">
                {skill.basicAvailable === false ? "Assessment not yet available." : "Assessment availability could not be checked."}
              </span>
            )
          )}
          {hasHistory && <Button
            type="button"
            size="sm"
            variant="outline"
            className={`rounded-lg bg-white/85 hover:bg-white ${secondaryButtonClass}`}
            onClick={() =>
              navigate(`/assessments/offerings/${skill.offeringId}`)
            }
          >
            <History className="size-4" aria-hidden="true" />
            Assessment History
          </Button>}
        </div>
      )}
    </div>
  );
}
