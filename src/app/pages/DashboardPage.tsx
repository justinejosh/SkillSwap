import { useChatWorkspace } from "@/app/components/ChatWorkspaceContext";
import { SwapRequestDialog } from "@/app/components/SwapRequestDialog";
import { Progress } from "@/app/components/ui/progress";
import { bilateralApproval, exchangeNoticeClass, ExchangePartner, ExchangeSkills, pendingAgreementMessage } from "@/app/components/ExchangeSummary";
import { KnoxiteLogo } from "@/app/components/KnoxiteLogo";
import { DashboardInbox, type InboxPanel } from "@/app/components/DashboardInbox";
import { useStudentNotices } from "@/app/components/StudentNotifications";
import { ExchangeGuide } from "@/app/components/ExchangeGuide";
import { LoadingContent } from "@/app/components/PageSkeleton";
import { useAccountTheme } from "@/app/lib/theme";
import { api, authenticatedFetch } from "@/app/lib/api";
import { studentMessage } from "@/app/lib/studentCopy";
import { MatchResults } from "@/app/components/MatchResults";
import { HelpGuideDialog, useLaunchPractice } from "@/app/components/HelpGuideDialog";
import { SkillOnboardingDialog } from "@/app/components/SkillOnboardingDialog";
import { useVerifiedUser } from "@/app/components/AuthGuard";
import { SignOutDialog } from "@/app/components/SignOutDialog";
import { useCallback, useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router";
import { Button } from "@/app/components/ui/button";
import { Badge } from "@/app/components/ui/badge";
import { PersonAvatar } from "@/app/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/app/components/ui/dialog";
import { useOnboardingTour } from "../utils/useOnboardingTour";
import {
  ChevronDown,
  Settings,
  Shield,
  LogOut,
  MessageSquare,
  Moon,
  Sun,
} from "lucide-react";
import { API_BASE_URL } from "@/config";

export default function DashboardPage() {
  const navigate = useNavigate();
  const { events } = useStudentNotices();
  const [inbox, setInbox] = useState<InboxPanel>(null);
  const [dashboardError, setDashboardError] = useState("");
  const [swaps, setSwaps] = useState<any[]>([]);
  const [matches, setMatches] = useState<any[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [currentUserName, setCurrentUserName] = useState<string>("");
  const [currentUserEmail, setCurrentUserEmail] = useState<string>("");
  const [currentUserAvatar, setCurrentUserAvatar] = useState<string>("");
  const [isLoading, setIsLoading] = useState(true);
  const [loadErrors, setLoadErrors] = useState({ swaps: false, matches: false });
  const [retrying, setRetrying] = useState(false);
  const dashboardLoad = useRef<AbortController | null>(null);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const profileTriggerRef = useRef<HTMLButtonElement>(null);
  const verified = useVerifiedUser();
  const studentId = verified?.role === "USER" ? verified.id : undefined;
  const invitationKey = studentId ? `knoxite:practice-invitation:v1:${encodeURIComponent(studentId)}` : null;
  const [practiceInvitation, setPracticeInvitation] = useState(false);
  const invitationHelpTrigger = useRef<HTMLButtonElement | null>(null);
  const invitationAccepted = useRef(false);
  const enterPractice = useLaunchPractice();
  const offerPractice = useCallback(() => {
    if (!invitationKey || document.querySelector(".driver-overlay, [role='dialog'][data-state='open']")) return;
    try { if (localStorage.getItem(invitationKey)) return; } catch { /* Onboarding still prevents repeat invitations on this visit. */ }
    invitationHelpTrigger.current = document.querySelector("button[data-knoxite-help-trigger]");
    setPracticeInvitation(true);
  }, [invitationKey]);
  const { startTour } = useOnboardingTour(studentId, offerPractice);

  function closePracticeInvitation(accepted = false) {
    invitationAccepted.current = accepted;
    try { if (invitationKey) localStorage.setItem(invitationKey, accepted ? "accepted" : "dismissed"); } catch { /* The choice still closes the invitation. */ }
    setPracticeInvitation(false);
  }

  const [isDarkMode, toggleDarkMode] = useAccountTheme();

  const [selectedMatch, setSelectedMatch] = useState<any | null>(null);
  const [swapMessage, setSwapMessage] = useState(
    "Hi! I saw we have matching skills. Would you be interested in swapping?",
  );
  const [isRequesting, setIsRequesting] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [showSkillOnboarding, setShowSkillOnboarding] = useState(false);

  const fetchDashboardData = useCallback(async () => {
    dashboardLoad.current?.abort();
    const controller = new AbortController();
    dashboardLoad.current = controller;
    const token = localStorage.getItem("knoxite_token");
    setRetrying(true);
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]);
    const loadRows = async (path: string) => {
      const rows = await api<unknown>(path, { signal });
      if (!Array.isArray(rows)) throw new Error("Unexpected dashboard data");
      return rows;
    };
    const [nextSwaps, nextMatches, nextProfile] = await Promise.allSettled([
      loadRows("/swaps"),
      loadRows("/matches"),
      api<{ id?: string; offeredSkills?: unknown[]; wantedSkills?: unknown[] }>("/profile", { signal }),
    ]);
    if (controller.signal.aborted || token !== localStorage.getItem("knoxite_token")) return;
    if (nextSwaps.status === "fulfilled") setSwaps(nextSwaps.value);
    if (nextMatches.status === "fulfilled") setMatches(nextMatches.value);
    if (nextProfile.status === "fulfilled") {
      const hasOffered = Array.isArray(nextProfile.value.offeredSkills) && nextProfile.value.offeredSkills.length > 0;
      const hasWanted = Array.isArray(nextProfile.value.wantedSkills) && nextProfile.value.wantedSkills.length > 0;
      if (!hasOffered && !hasWanted) {
        let dismissed = false;
        try {
          dismissed =
            localStorage.getItem("knoxite_onboarding_completed") === "true" ||
            (nextProfile.value.id
              ? localStorage.getItem(`knoxite:skill-onboarding:v1:${encodeURIComponent(nextProfile.value.id)}`) === "true"
              : false);
        } catch {
          dismissed = false;
        }
        if (!dismissed) {
          setShowSkillOnboarding(true);
        }
      }
    }
    setLoadErrors({ swaps: nextSwaps.status === "rejected", matches: nextMatches.status === "rejected" });
    dashboardLoad.current = null;
    setRetrying(false);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    if (!verified || verified.role !== "USER") return;
    setCurrentUserId(verified.id);
    let profile = verified;
    try {
      const cached = JSON.parse(localStorage.getItem("knoxite_user") || "null") as typeof verified | null;
      if (cached?.id === verified.id) profile = cached;
    } catch { /* Fall back to the profile returned by the server. */ }
    setCurrentUserName(profile.name || "Student");
    setCurrentUserEmail(profile.email || "");
    setCurrentUserAvatar(profile.avatarUrl || "");
    void fetchDashboardData();
    return () => dashboardLoad.current?.abort();
  }, [verified, fetchDashboardData]);

  useEffect(() => {
    if (!currentUserId || isLoading) return;
    const controller = new AbortController();
    let refreshing = false;
    const refreshSwaps = async () => {
      if (refreshing || dashboardLoad.current || document.visibilityState === "hidden") return;
      refreshing = true;
      try {
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]);
        const res = await authenticatedFetch(`${API_BASE_URL}/swaps`, { signal });
        if (res.ok) {
          const rows = await res.json();
          if (!signal.aborted && !dashboardLoad.current && Array.isArray(rows)) {
            setSwaps(rows);
            setLoadErrors(previous => previous.swaps ? { ...previous, swaps: false } : previous);
          }
        }
      } catch { /* Keep the last verified swap snapshot until the next refresh. */ }
      finally { refreshing = false; }
    };
    const timer = window.setInterval(refreshSwaps, 10000);
    window.addEventListener("focus", refreshSwaps);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshSwaps);
    };
  }, [currentUserId, isLoading]);

  const handleSkillOnboardingComplete = useCallback(() => {
    setShowSkillOnboarding(false);
    void fetchDashboardData();
    navigate("/dashboard", { replace: true });
  }, [fetchDashboardData, navigate]);

  useEffect(() => {
    if (isLoading || showSkillOnboarding) return;
    const timer = setTimeout(() => {
      startTour();
    }, 150);

    return () => clearTimeout(timer);
  }, [isLoading, showSkillOnboarding, startTour]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        profileMenuRef.current &&
        !profileMenuRef.current.contains(event.target as Node)
      ) {
        setIsProfileMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (!isProfileMenuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsProfileMenuOpen(false);
        profileTriggerRef.current?.focus();
      }
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [isProfileMenuOpen]);

  const [confirmSignOut, setConfirmSignOut] = useState(false);

  const handleSubmitSwapRequest = async () => {
    if (!selectedMatch) return;
    setIsRequesting(true);
    try {
      const token = localStorage.getItem("knoxite_token");
      const response = await authenticatedFetch(`${API_BASE_URL}/swaps/request`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          "bypass-tunnel-reminder": "true",
        },
        body: JSON.stringify({
          receiverId: selectedMatch.id,
          offeredSkillId: selectedMatch.matchingWantedSkills?.[0]?.id,
          wantedSkillId: selectedMatch.matchingOfferedSkills?.[0]?.id,
          message: swapMessage,
        }),
      });

      if (response.ok) {
        setSuccessMessage(`Request sent to ${selectedMatch.name}!`);
        setTimeout(() => setSuccessMessage(""), 4000);
        setSelectedMatch(null);
        fetchDashboardData();
      } else {
        const data = await response.json();
        setDashboardError(studentMessage(data.error || "Unable to send this swap request."));
      }
    } catch (error: any) {
      setDashboardError(
        error instanceof Error
          ? error.message
          : "Unable to send this swap request. Please retry.",
      );
    } finally {
      setIsRequesting(false);
    }
  };

  const activeRotations = swaps.filter(
    (s) =>
      s.status === "CONFIRMED" ||
      s.status === "PENDING_AGREEMENT" ||
      s.status === "ACCEPTED",
  );

  return (
    <div data-recommendation-page className="knoxite-surface min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans flex flex-col relative transition-colors duration-200">
      <div className="sticky top-4 z-30 px-4 sm:px-6">
        <header className="knoxite-student-header max-w-7xl mx-auto">
          <Link
            to="/dashboard"
            aria-label="Knoxite dashboard"
            className="flex min-h-11 items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <KnoxiteLogo className="size-9" />
            <div className="flex items-baseline gap-2">
              <span className="hidden min-[400px]:inline text-xl font-black text-slate-900 dark:text-white tracking-tight">
                Knoxite
              </span>
            </div>
          </Link>

          <div className="flex shrink-0 items-center gap-1 sm:gap-2.5">
            <HelpGuideDialog onReplayTour={() => startTour(true)} />

            <DashboardInbox open={inbox} setOpen={panel => { setInbox(panel); if (panel) setIsProfileMenuOpen(false); }} />

            <div
              ref={profileMenuRef}
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                  setIsProfileMenuOpen(false);
                }
              }}
              className="relative pl-1"
            >
              <button
                id="tour-nav-profile"
                ref={profileTriggerRef}
                type="button"
                aria-expanded={isProfileMenuOpen}
                aria-controls={isProfileMenuOpen ? "dashboard-account-actions" : undefined}
                onClick={() => { setInbox(null); setIsProfileMenuOpen(prev => !prev); }}
                className="relative flex items-center justify-center rounded-full motion-safe:transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-300"
                title="Account Menu"
              >
                <PersonAvatar className="size-9 ring-2 ring-slate-200/80 dark:ring-slate-700 hover:ring-blue-500 transition-all" name={currentUserName} src={currentUserAvatar} />
                <span className="absolute -bottom-0.5 -right-0.5 size-4 bg-slate-800 dark:bg-slate-700 text-white rounded-full flex items-center justify-center border-2 border-white dark:border-slate-900">
                  <ChevronDown className="size-2.5 stroke-[3]" />
                </span>
              </button>

              {isProfileMenuOpen && (
                <div
                  id="dashboard-account-actions"
                  className="absolute right-0 mt-3 w-72 max-w-[calc(100vw-2rem)] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-xl p-2.5 space-y-2 z-50 animate-in fade-in-50 zoom-in-95 motion-reduce:animate-none"
                >
                  <Link
                    to="/profile"
                    onClick={() => {
                      setIsProfileMenuOpen(false);
                    }}
                    className="p-3 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer flex items-center gap-3 border-b border-slate-100 dark:border-slate-800"
                  >
                    <PersonAvatar className="size-11 ring-1 ring-slate-200 dark:ring-slate-700 shrink-0" name={currentUserName} src={currentUserAvatar} />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {currentUserName}
                      </p>
                      <p className="text-xs text-slate-400 dark:text-slate-500 truncate">
                        {currentUserEmail}
                      </p>
                    </div>
                  </Link>

                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setIsProfileMenuOpen(false);
                        navigate("/profile");
                      }}
                      className="w-full flex items-center gap-3 px-3 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors text-left group"
                    >
                      <div className="size-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 group-hover:bg-transparent group-hover:text-blue-600 flex items-center justify-center transition-colors">
                        <Settings className="size-4" />
                      </div>
                      <span>Account Settings</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsProfileMenuOpen(false);
                        navigate("/security", { state: { fromDashboard: true } });
                      }}
                      className="w-full flex items-center gap-3 px-3 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors text-left group"
                    >
                      <div className="size-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 group-hover:bg-transparent group-hover:text-blue-600 flex items-center justify-center transition-colors">
                        <Shield className="size-4" aria-hidden="true" />
                      </div>
                      <span>Account Security</span>
                    </button>

                    <button
                      type="button"
                      onClick={toggleDarkMode}
                      aria-pressed={isDarkMode}
                      className="w-full flex items-center justify-between px-3 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors text-left group"
                    >
                      <div className="flex shrink-0 items-center gap-1 sm:gap-3">
                        <div className="size-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 group-hover:bg-transparent group-hover:text-blue-600 flex items-center justify-center transition-colors">
                          {isDarkMode ? (
                            <Sun className="size-4 text-amber-500" />
                          ) : (
                            <Moon className="size-4 text-slate-400" />
                          )}
                        </div>
                        <span>Dark Mode</span>
                      </div>
                      <div
                        className={`w-9 h-5 flex items-center rounded-full p-0.5 transition-colors ${
                          isDarkMode
                            ? "bg-blue-600"
                            : "bg-slate-200 dark:bg-slate-700"
                        }`}
                      >
                        <div
                          className={`bg-white size-4 rounded-full shadow-md transform transition-transform ${
                            isDarkMode ? "translate-x-4" : "translate-x-0"
                          }`}
                        />
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsProfileMenuOpen(false);
                        setConfirmSignOut(true);
                      }}
                      className="w-full flex items-center gap-3 px-3 py-2.5 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-red-500/25 rounded-xl transition-colors text-left border-t border-slate-100/80 dark:border-slate-800 pt-2.5 group"
                    >
                      <div className="size-7 rounded-lg bg-rose-50 dark:bg-red-500/10 text-rose-600 dark:text-rose-400 group-hover:bg-transparent flex items-center justify-center shrink-0 transition-colors">
                        <LogOut className="size-4" />
                      </div>
                      <span>Log Out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>
      </div>

      <div className="relative z-10 mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 gap-4 px-4 pt-5 pb-16 sm:px-6 lg:grid-cols-12 lg:gap-8 lg:pt-8">
        <aside className="min-w-0 lg:col-span-3">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-2 shadow-xs lg:rounded-3xl lg:p-5 dark:border-slate-800 dark:bg-slate-900">
            <nav aria-label="Student navigation" className="grid grid-cols-2 gap-1 md:grid-cols-4 lg:grid-cols-1">
              <div>
                <button
                  id="tour-knoxhub"
                  onClick={() => navigate("/knox-hub")}
                  className="w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-bold text-slate-700 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-slate-800/70 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                >
                  KnoxHub
                </button>
              </div>

              <div>
                <button
                  id="tour-my-skills"
                  onClick={() => navigate("/my-skills")}
                  className="w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-bold text-slate-700 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-slate-800/70 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                >
                  My Skills
                </button>
              </div>

              <div>
                <button
                  id="tour-community-forum"
                  onClick={() => navigate("/community-forum")}
                  className="w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-bold text-slate-700 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-slate-800/70 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                >
                  Community Forum
                </button>
              </div>

              <div>
                <button
                  id="tour-leaderboard"
                  onClick={() => navigate("/leaderboard")}
                  className="w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-bold text-slate-700 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-slate-800/70 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                >
                  Leaderboard
                </button>
              </div>
            </nav>
          </div>
        </aside>

        <main className="min-w-0 space-y-6 lg:col-span-9 lg:space-y-10">
          {successMessage && <p role="status" className="rounded-lg bg-emerald-50 px-4 py-2 font-medium text-emerald-800 [overflow-wrap:anywhere] dark:bg-emerald-950 dark:text-emerald-200">{successMessage}</p>}
          <ExchangeGuide userId={currentUserId} candidates={events.filter(event =>
            event.kind === "accepted" && swaps.some(swap => swap.id === event.swapId && swap.status === "PENDING_AGREEMENT")
          ).map(event => ({ id: event.id, text: "Your partner accepted your request. You can now review your skill swap agreement.", href: event.href, action: "View Agreement" }))} />
          {isLoading ? (
            <LoadingContent layout="dashboard" label="Loading dashboard..." />
          ) : (
            <>
              <section className="space-y-4">
                <div className="dashboard-section-heading flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                      Active Swaps
                    </h2>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigate("/notification")}
                    className="rounded-xl text-xs font-bold border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    View Pending Requests
                  </Button>
                </div>

                {loadErrors.swaps && <DashboardLoadError section="active swaps" retry={fetchDashboardData} retrying={retrying} />}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {activeRotations.length === 0 && !loadErrors.swaps ? (
                    <div className="col-span-full p-10 text-center rounded-3xl border border-dashed border-slate-300 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 space-y-2">
                      <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                        You don't have any active swaps yet
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                        Connect with a matched student or explore KnoxHub to find someone to learn with.
                      </p>
                    </div>
                  ) : (
                    activeRotations.map((swap) => (
                      <ActiveSwapCard
                        key={swap.id}
                        swap={swap}
                        currentUserId={currentUserId}

                      />
                    ))
                  )}
                </div>
              </section>

              <section className="space-y-4">
                <div className="dashboard-section-heading flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                      Recommended Skill Partners
                    </h2>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => navigate("/knox-hub")}
                    className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-800 rounded-xl"
                  >
                    Browse All on KnoxHub
                  </Button>
                </div>

                {dashboardError && (
                  <p role="alert" className="text-red-700 dark:text-red-300">
                    {dashboardError}
                  </p>
                )}
                {loadErrors.matches && <DashboardLoadError section="recommendations" retry={fetchDashboardData} retrying={retrying} />}
                {matches.length === 0 && !loadErrors.matches ? (
                  <div className="p-10 text-center rounded-3xl border border-dashed border-slate-300 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 space-y-3">
                    <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                      No direct matches found right now
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                      Update your offered and wanted skills inside your "My Skills"
                      tab so Knoxite can pair you with compatible users.
                    </p>
                    <Button
                      size="sm"
                      onClick={() => navigate("/my-skills")}
                      className="bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs"
                    >
                      Update My Skills
                    </Button>
                  </div>
                ) : matches.length > 0 && (
                  <MatchResults
                    matches={matches}
                    onRequest={setSelectedMatch}
                    idPrefix="dashboard-matches"
                  />
                )}
              </section>
            </>
          )}
        </main>
      </div>

      <SignOutDialog open={confirmSignOut} onOpenChange={setConfirmSignOut} onSignedOut={() => navigate("/login", { replace: true })}
        restoreFocus={() => profileTriggerRef.current?.focus({ preventScroll: true })} />

      <Dialog open={practiceInvitation} onOpenChange={open => { if (!open) closePracticeInvitation(); }}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto rounded-3xl border-slate-200 bg-white pr-10 dark:border-slate-800 dark:bg-slate-900"
          onCloseAutoFocus={event => {
            event.preventDefault();
            const accepted = invitationAccepted.current;
            invitationAccepted.current = false;
            if (!invitationHelpTrigger.current?.isConnected) return;
            if (accepted) enterPractice();
            else invitationHelpTrigger.current.focus();
          }}>
          <DialogHeader>
            <DialogTitle>Ready for your first skill swap?</DialogTitle>
            <DialogDescription>Now that you know your way around Knoxite, learn how to complete a skill exchange from finding a partner to submitting a peer evaluation.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1 text-sm text-muted-foreground">
            <p>Fictional exchange. No real data is created.</p>
            <p>You can always access practice through Help.</p>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => closePracticeInvitation()}>Maybe later</Button>
            <Button type="button" className="rounded-lg bg-blue-600 text-white hover:bg-blue-700"
              onClick={() => closePracticeInvitation(true)}>Practice a skill swap</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <SwapRequestDialog
        open={!!selectedMatch}
        recipient={selectedMatch?.name}
        teach={selectedMatch?.matchingWantedSkills?.[0]?.name}
        learn={selectedMatch?.matchingOfferedSkills?.[0]?.name}
        note={swapMessage}
        onNoteChange={setSwapMessage}
        onCancel={() => setSelectedMatch(null)}
        onSend={handleSubmitSwapRequest}
        busy={isRequesting}
        error={dashboardError}
      />

      <SkillOnboardingDialog
        open={showSkillOnboarding}
        userId={currentUserId}
        userName={currentUserName}
        onComplete={handleSkillOnboardingComplete}
      />
    </div>
  );
}

function ActiveSwapCard({ swap, currentUserId }: any) {
  const workspace = useChatWorkspace();
  const requester = swap.requesterId === currentUserId;
  const partner = requester ? swap.receiver : swap.requester;
  const myApproval = requester ? swap.requesterApprovedAt : swap.receiverApprovedAt;
  const partnerApproval = requester ? swap.receiverApprovedAt : swap.requesterApprovedAt;
  const pending = swap.status === "PENDING_AGREEMENT";
  const approved = swap.status === "CONFIRMED" && bilateralApproval(swap);
  const canOpenChat = approved && swap.id && partner?.id && (requester || swap.receiverId === currentUserId);
  const total = swap.sessions;
  const mine = (requester ? swap.requesterSessions : swap.receiverSessions) ?? 0;
  const theirs = (requester ? swap.receiverSessions : swap.requesterSessions) ?? 0;
  const ownReview = swap.reviewSummary?.youSubmitted;
  const theirReview = swap.reviewSummary?.partnerSubmitted;
  const phase = pending
    ? pendingAgreementMessage(myApproval, partnerApproval, partner?.name)
    : !approved ? "Open the agreement to check its current status."
      : total > 0 && mine >= total && theirs >= total
        ? ownReview ? theirReview ? "Both reviews are recorded. Completion is awaiting confirmation."
          : "Your review is saved. Waiting for your partner’s review."
          : theirReview ? "Waiting for you to submit your review."
            : "All sessions confirmed — ready for reviews."
        : total > 0 && mine >= total ? "Waiting for your partner to confirm their sessions."
          : total > 0 && theirs >= total ? "Waiting for you to confirm your sessions."
            : mine || theirs ? "Exchange in progress."
              : "Agreement approved. Ready to coordinate your sessions.";
  const teach = requester ? swap.offeredSkill ?? swap.requesterSkill : swap.wantedSkill ?? swap.receiverSkill;
  const learn = requester ? swap.wantedSkill ?? swap.receiverSkill : swap.offeredSkill ?? swap.requesterSkill;

  return <article aria-label={`Exchange with ${partner?.name || "your partner"}`} className="flex min-w-0 flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
    <ExchangePartner person={partner} />
    <ExchangeSkills teach={teach?.name} learn={learn?.name} />
    <dl className="grid grid-cols-2 gap-2 text-xs">
      <div><dt className="font-semibold">Your approval</dt><dd>{myApproval ? "Approved" : "Pending"}</dd></div>
      <div><dt className="font-semibold">Partner’s approval</dt><dd>{partnerApproval ? "Approved" : "Pending"}</dd></div>
    </dl>
    <p className={`rounded-lg border px-3 py-2 text-xs font-medium ${exchangeNoticeClass[approved ? "green" : "blue"]}`}>{phase}</p>
    {approved && total > 0 && (mine > 0 || theirs > 0) &&
      <div className="space-y-1.5">
        <p className="text-xs text-slate-600 dark:text-slate-300">Your confirmations: {mine} / {total} · Partner: {theirs} / {total}</p>
        <Progress aria-label="Your session confirmations" value={(mine / total) * 100}
          className="h-2 bg-blue-100 dark:bg-slate-700 [&>div]:bg-blue-600 dark:[&>div]:bg-blue-400" />
      </div>}
    <div className="mt-auto flex flex-wrap gap-2">
      <Button asChild className="min-h-11 flex-[2_1_9rem] bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500">
        <Link to={pending ? `/swap-agreement/${swap.id}` : `/swap-details/${swap.id}`}>
          {pending ? partnerApproval && !myApproval ? "Review Agreement" : "View Agreement" : "Track Exchange"}
        </Link>
      </Button>
      {canOpenChat && (
        <Button asChild variant="outline" className="min-h-11 flex-[1_1_8rem] border-blue-200 text-blue-700 hover:bg-blue-50 hover:text-blue-800 dark:border-blue-800 dark:text-blue-300 dark:hover:bg-blue-950 dark:hover:text-blue-200">
          <Link to={`/chat?partnerId=${encodeURIComponent(partner.id)}&swapId=${encodeURIComponent(swap.id)}`}
            onClick={event => {
              if (!workspace || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              workspace.openChat({ swapId: swap.id, partner });
            }}>
            <MessageSquare className="size-4" aria-hidden="true" /> Open Chat
          </Link>
        </Button>
      )}
    </div>
  </article>;
}

function DashboardLoadError({ section, retry, retrying }: { section: string; retry: () => Promise<void>; retrying: boolean }) {
  return <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
    <p role="alert" className="text-sm text-red-700 dark:text-red-300">Couldn’t load {section}.</p>
    <Button variant="outline" size="sm" disabled={retrying} onClick={() => void retry()} aria-label={`Retry loading ${section}`}>
      {retrying ? "Retrying…" : "Retry"}
    </Button>
  </div>;
}
