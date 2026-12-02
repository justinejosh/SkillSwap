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
import { AssessmentBadge } from "@/app/components/AssessmentBadge";
import { AssessmentPrompt } from "@/app/components/AssessmentPrompt";
import { SkillPresetInput } from "@/app/components/SkillPresetInput";

const secondaryButtonClass =
  "border-blue-200 bg-blue-50/80 text-blue-700 hover:bg-blue-100 hover:text-blue-800 dark:border-blue-800/80 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60 dark:hover:text-blue-200";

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
      ? "This skill is already in your Teaches list."
      : skillType === "want" && alreadyInWanted
        ? "This skill is already in your Wants to Learn list."
        : skillType === "offer" && alreadyInWanted
          ? "Already listed under Wants to Learn — remove it there first before adding it to Teaches."
          : skillType === "want" && alreadyInOffered
            ? "Already listed under Teaches — remove it there first before adding it to Wants to Learn."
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
      } else if (skillType === "offer" && !saved.offering?.basicAvailable) {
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
    <div className="col-span-full py-16 px-6 text-center rounded-3xl border border-dashed border-slate-300 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 space-y-3">
      <p className="text-base font-black text-slate-900 dark:text-white">
        {message}
      </p>
      <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
        Add skills to your matrix so KnoxHub can pair you with compatible peers.
      </p>
      <Button
        onClick={() => {
          setSkillType(defaultType);
          setIsAddSkillOpen(true);
        }}
        variant="outline"
        size="sm"
        className={`mt-2 rounded-xl text-xs font-bold ${secondaryButtonClass}`}
      >
        Add Your First Skill
      </Button>
    </div>
  );

  return (
    <div className="min-h-screen knoxite-surface text-slate-900 dark:text-slate-100 font-sans flex flex-col relative overflow-x-hidden transition-colors duration-200">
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
                  My Skills
                </span>
              </div>
            </Link>
          </div>

          <Dialog open={isAddSkillOpen} onOpenChange={setIsAddSkillOpen}>
            <DialogContent className="max-w-[95vw] sm:max-w-md max-h-[90dvh] overflow-y-auto rounded-3xl p-6 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
              <DialogHeader className="space-y-1">
                <DialogTitle className="text-xl font-black text-slate-900 dark:text-white">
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
                      className="border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 h-11 rounded-xl text-sm"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100">
                      <SelectItem value="offer">
                        Teaches (Offer a skill)
                      </SelectItem>
                      <SelectItem value="want">
                        Wants to Learn (Request a skill)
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
                      className="border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 h-11 rounded-xl text-sm"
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
                  className="w-full bg-blue-600 hover:bg-blue-700 h-11 font-bold text-xs text-white rounded-xl shadow-md shadow-blue-600/20 mt-2"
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

      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 pt-8 pb-20 space-y-6 relative z-10">
        {isLoading ? (
          <LoadingContent layout="cards" label="Loading your skills..." />
        ) : (
          <>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="space-y-1">
                <h1
                  ref={skillsTitleRef}
                  tabIndex={-1}
                  className="text-3xl font-black text-slate-900 dark:text-white tracking-tight"
                >
                  My Skills
                </h1>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Manage the topics you can mentor others in and the subjects you
                  want to learn in return.
                </p>
              </div>

              <Button
                onClick={() => setIsAddSkillOpen(true)}
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs h-10 px-5 self-start sm:self-auto shrink-0 shadow-md shadow-blue-600/20 transition-all duration-200 ease-out hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-600/30 active:translate-y-0 active:scale-95"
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
                className="rounded-xl border border-slate-200/90 bg-white p-4 text-sm font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
              >
                {notice}
              </p>
            )}

            <details className="rounded-2xl border border-slate-200 bg-white p-4 text-sm dark:border-slate-800 dark:bg-slate-900">
              <summary className="cursor-pointer font-semibold text-slate-700 dark:text-slate-200 focus-visible:outline-2 focus-visible:outline-blue-600">
                About skill badges
              </summary>
              <ul className="mt-3 space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                <li>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    Not Assessed:
                  </span>{" "}
                  Basic knowledge assessment not passed yet.
                </li>
                <li>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    Amateur:
                  </span>{" "}
                  Basic multiple-choice assessment passed (demonstrates
                  foundational familiarity, not formal certification).
                </li>
              </ul>
            </details>

            <Tabs
              value={activeTab}
              onValueChange={(val: any) => setActiveTab(val)}
              className="space-y-6"
            >
              <TabsList className="grid w-full max-w-md grid-cols-2 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 h-12 p-1 rounded-2xl shadow-xs">
                <TabsTrigger
                  value="offered"
                  style={{
                    backgroundColor:
                      activeTab === "offered" ? "#2563EB" : "transparent",
                    color: activeTab === "offered" ? "#ffffff" : undefined,
                  }}
                  className={`rounded-xl font-bold text-xs sm:text-sm transition-all border-0 ring-0 outline-none ${
                    activeTab === "offered"
                      ? "text-white"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  Teaches ({offeredSkills.length})
                </TabsTrigger>

                <TabsTrigger
                  value="wanted"
                  style={{
                    backgroundColor:
                      activeTab === "wanted" ? "#059669" : "transparent",
                    color: activeTab === "wanted" ? "#ffffff" : undefined,
                  }}
                  className={`rounded-xl font-bold text-xs sm:text-sm transition-all border-0 ring-0 outline-none ${
                    activeTab === "wanted"
                      ? "text-white"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  Wants to Learn ({wantedSkills.length})
                </TabsTrigger>
              </TabsList>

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

  return (
    <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/90 dark:border-slate-800 overflow-hidden shadow-xs hover:shadow-md hover:border-slate-300 dark:hover:border-slate-700 transition-all flex flex-col justify-between">
      <div>
        <div
          className={`px-5 py-2 flex items-center justify-between gap-2 ${
            isBlue
              ? "bg-blue-600 text-white"
              : "bg-emerald-600 text-white"
          }`}
        >
          <span className="text-[11px] font-extrabold uppercase tracking-widest">
            {skill.category}
          </span>
          {isBlue && <AssessmentBadge tier={skill.tier} />}
        </div>

        <div className="px-5 py-4 flex items-center justify-between gap-3">
          <h3 className="text-lg font-black text-slate-900 dark:text-white capitalize break-words">
            {skill.name}
          </h3>

          <Button
            variant="ghost"
            size="icon"
            onClick={onDelete}
            className="text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors rounded-xl shrink-0"
            title="Remove Skill"
            aria-label={`Remove ${skill.name}`}
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
      </div>

      {isBlue && (
        <div className="px-5 pb-4 flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800/80">
          {skill.tier === "NOT_ASSESSED" &&
          (skill.activeBasicAttemptId || skill.basicAvailable) ? (
            <Button
              size="sm"
              variant="outline"
              className={`rounded-lg ${secondaryButtonClass}`}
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
            skill.tier === "NOT_ASSESSED" && (
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Assessment Unavailable
              </span>
            )
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            className={`rounded-lg ${secondaryButtonClass}`}
            onClick={() =>
              navigate(`/assessments/offerings/${skill.offeringId}`)
            }
          >
            <History className="size-4" aria-hidden="true" />
            Assessment History
          </Button>
        </div>
      )}
    </div>
  );
}