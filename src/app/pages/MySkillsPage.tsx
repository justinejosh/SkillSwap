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
import { ArrowLeft, ChevronDown, History, Info, Plus, Trash2 } from "lucide-react";
import { api } from "@/app/lib/api";
import { noPublishedAssessment } from "@/app/lib/studentCopy";
import { AssessmentBadge, AssessmentLegend, assessmentAvailabilityNote, badgeDescriptions, type AssessmentTier } from "@/app/components/AssessmentBadge";
import { AssessmentPrompt } from "@/app/components/AssessmentPrompt";
import { SkillPresetInput } from "@/app/components/SkillPresetInput";

const secondaryButtonClass =
  "border-blue-200/90 bg-blue-50/70 text-blue-700 hover:bg-blue-100/80 hover:text-blue-800 dark:border-blue-800/80 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60 dark:hover:text-blue-200";

const primaryButtonClass =
  "bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500";

const skillTabClass = "h-9 min-w-0 rounded-lg px-2 text-xs font-semibold text-slate-700 dark:text-slate-300 sm:text-sm data-[state=active]:bg-blue-600 data-[state=active]:text-white dark:data-[state=active]:bg-blue-600 dark:data-[state=active]:text-white";

type ProfileSkill = {
  id: string;
  name: string;
  category?: string;
  presetKey?: string;
  offeringId?: string;
  tier?: AssessmentTier;
  basicAvailable?: boolean;
  basicStartEligible?: boolean;
  basicNextEligibleAt?: string | null;
  activeBasicAttemptId?: string | null;
  hasAssessmentHistory?: boolean;
};

export default function MySkillsPage() {
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [prompt, setPrompt] = useState<{ offeringId: string } | null>(null);
  const [isAddSkillOpen, setIsAddSkillOpen] = useState(false);
  const [skillType, setSkillType] = useState<"offer" | "want">("offer");
  const [offeredSkills, setOfferedSkills] = useState<ProfileSkill[]>([]);
  const [wantedSkills, setWantedSkills] = useState<ProfileSkill[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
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
  const addTriggerRef = useRef<HTMLElement | null>(null);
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
    setLoadError("");
    try {
      const data = await api<{ offeredSkills: ProfileSkill[]; wantedSkills: ProfileSkill[] }>("/profile");
      setOfferedSkills(data.offeredSkills);
      setWantedSkills(data.wantedSkills);
    } catch {
      setLoadError("Your skills and assessment availability could not be loaded.");
    } finally {
      setIsLoading(false);
    }
  };

  const normalizedSelected = newSkillName.trim().toLowerCase();
  const matchesSkill = (skill: ProfileSkill) =>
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
          `Teaching skill saved. ${noPublishedAssessment} You can still teach and swap.`,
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

  function openAddSkill(type: "offer" | "want", trigger: HTMLElement) {
    addTriggerRef.current = trigger;
    setSkillType(type);
    setIsAddSkillOpen(true);
  }

  const renderEmptyState = (
    message: string,
    defaultType: "offer" | "want",
  ) => (
    <div className="col-span-full py-7 px-4 text-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 space-y-2.5">
      <p className="text-base font-bold text-slate-900 dark:text-white">
        {message}
      </p>
      <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
        Add a skill to help KnoxHub find compatible students.
      </p>
      <Button
        onClick={event => openAddSkill(defaultType, event.currentTarget)}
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
      <div className="relative z-30 px-4 pt-4 sm:px-6">
        <header className="knoxite-student-header max-w-5xl mx-auto">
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
            <DialogContent onCloseAutoFocus={event => {
              event.preventDefault();
              const trigger = addTriggerRef.current;
              if (trigger?.isConnected) trigger.focus();
              else skillsTitleRef.current?.focus();
            }} className="max-w-[95vw] sm:max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl p-6 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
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

      <main className="relative z-10 mx-auto w-full max-w-5xl flex-1 space-y-4 px-4 pb-16 pt-4 sm:px-6">
        {isLoading ? (
          <LoadingContent layout="skills" label="Loading your skills..." />
        ) : loadError ? (
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p role="alert" className="text-sm text-slate-700 dark:text-slate-200">{loadError}</p>
            <Button variant="outline" onClick={() => { setIsLoading(true); void fetchMySkills(); }}>Retry</Button>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h1 ref={skillsTitleRef} tabIndex={-1} className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  Set up your skill profile
                </h1>
                <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">Manage the skills you can teach and want to learn.</p>
              </div>
              <Button onClick={event => openAddSkill(activeTab === "wanted" ? "want" : "offer", event.currentTarget)} className={primaryButtonClass}>
                <Plus className="size-4" aria-hidden="true" /> Add Skill
              </Button>
            </div>

            <Tabs value={activeTab} onValueChange={value => setActiveTab(value === "wanted" ? "wanted" : "offered")} className="space-y-4">
              <TabsList className="grid h-11 w-full grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
                <TabsTrigger value="offered" className={skillTabClass}>Can Teach ({offeredSkills.length})</TabsTrigger>
                <TabsTrigger value="wanted" className={skillTabClass}>Want to Learn ({wantedSkills.length})</TabsTrigger>
              </TabsList>

              {error && !isAddSkillOpen && <p role="alert" className="text-red-700 dark:text-red-300">{error}</p>}
              {notice && <p role="status" className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm dark:border-slate-800 dark:bg-slate-900">{notice}</p>}

              <details className="group rounded-xl border border-slate-200 bg-white text-sm dark:border-slate-800 dark:bg-slate-900">
                <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-xl px-3 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 [&::-webkit-details-marker]:hidden">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                    <Info className="size-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">About skills</span>
                    <span className="block text-xs text-slate-600 dark:text-slate-300">Skill badges and optional assessments</span>
                  </span>
                  <ChevronDown className="size-4 shrink-0 text-slate-600 group-open:rotate-180 dark:text-slate-300" aria-hidden="true" />
                </summary>
                <div className="space-y-3 border-t border-slate-200 px-4 py-3 text-sm text-slate-600 dark:border-slate-800 dark:text-slate-300">
                  <AssessmentLegend showAvailability={false} />
                  {offeredSkills.some(skill => skill.tier === "VERIFIED") && <p className="text-xs">{badgeDescriptions.VERIFIED}</p>}
                  <p>{assessmentAvailabilityNote}</p>
                  <AssessmentAvailabilityDialog />
                </div>
              </details>

              <TabsContent value="offered" className="mt-0 space-y-3">
                <h2 className="text-base font-semibold">Skills you can teach</h2>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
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

              <TabsContent value="wanted" className="mt-0 space-y-3">
                <h2 className="text-base font-semibold">Skills you want to learn</h2>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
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
  skill, onDelete, variant,
}: {
  skill: ProfileSkill;
  onDelete: () => void;
  variant: "blue" | "emerald";
}) {
  const teaches = variant === "blue";
  const earned = skill.tier === "AMATEUR" || skill.tier === "VERIFIED";
  const available = skill.basicAvailable === true;
  const hasHistory = skill.hasAssessmentHistory === true;
  const attemptId = skill.activeBasicAttemptId;
  const canStart = available && !earned && skill.basicStartEligible === true && !!skill.offeringId;
  const historyPath = skill.offeringId ? `/assessments/offerings/${encodeURIComponent(skill.offeringId)}` : null;
  const showHistory = available && hasHistory && !!historyPath;
  const showBadge = earned || available || hasHistory || !!attemptId;
  const actionPath = attemptId ? `/assessments/${encodeURIComponent(attemptId)}` : canStart ? historyPath : null;
  const availabilityMessage = skill.basicAvailable === false ? noPublishedAssessment
    : !available || (!earned && skill.basicStartEligible !== true && !skill.basicNextEligibleAt)
      ? "Assessment availability could not be checked."
      : skill.basicNextEligibleAt ? `Available again ${new Date(skill.basicNextEligibleAt).toLocaleString()}.` : "";

  return (
    <article aria-label={skill.name} className={`flex min-w-0 flex-col gap-3 rounded-2xl border p-3.5 shadow-2xs sm:p-4 ${
      teaches ? "border-[#BDE0FE] bg-[#D1E8FC]/55 dark:border-blue-800/60 dark:bg-blue-950/35"
        : "border-[#B7D29A] bg-[#CFE8B6]/55 dark:border-emerald-800/60 dark:bg-emerald-950/35"
    }`}>
      <div className="flex min-w-0 items-start justify-between gap-2">
        <span className={`rounded-md bg-white/85 px-2 py-1 text-xs font-semibold capitalize dark:bg-slate-900/80 ${
          teaches ? "text-blue-800 dark:text-blue-200" : "text-emerald-800 dark:text-emerald-200"
        }`}>{skill.category || "Skill"}</span>
        <Button type="button" variant="ghost" size="icon" onClick={onDelete}
          className="size-9 shrink-0 rounded-lg text-slate-600 hover:bg-white/70 hover:text-rose-700 dark:text-slate-300 dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
          title="Remove Skill" aria-label={`Remove ${skill.name}`}>
          <Trash2 className="size-4" aria-hidden="true" />
        </Button>
      </div>
      <h3 className="break-words text-base font-bold text-slate-900 dark:text-white">{skill.name}</h3>
      {teaches && showBadge && <div><AssessmentBadge tier={skill.tier} /></div>}
      {teaches && (actionPath || showHistory || availabilityMessage) &&
        <div className="mt-auto grid gap-2 border-t border-blue-900/10 pt-3 dark:border-slate-700">
          {actionPath ? <Button asChild className={primaryButtonClass}>
            <Link to={actionPath}>{attemptId ? "Resume Assessment" : "Take Assessment"}</Link>
          </Button> : availabilityMessage && <p className="text-sm text-slate-600 dark:text-slate-300">{availabilityMessage}</p>}
          {showHistory && <Button asChild variant="outline" className="border-blue-200 text-blue-800 dark:border-blue-800 dark:text-blue-200">
            <Link to={historyPath!}><History className="size-4" aria-hidden="true" /> Assessment History</Link>
          </Button>}
        </div>}
    </article>
  );
}
