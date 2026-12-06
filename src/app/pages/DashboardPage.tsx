import { KnoxiteLogo } from "@/app/components/KnoxiteLogo";
import { DashboardInbox, type InboxPanel } from "@/app/components/DashboardInbox";
import { useStudentNotices } from "@/app/components/StudentNotifications";
import { ExchangeGuide } from "@/app/components/ExchangeGuide";
import { LoadingContent } from "@/app/components/PageSkeleton";
import { useAccountTheme } from "@/app/lib/theme";
import { authenticatedFetch } from "@/app/lib/api";
import { MatchResults } from "@/app/components/MatchResults";
import { HelpGuideDialog, useLaunchPractice } from "@/app/components/HelpGuideDialog";
import { useVerifiedUser } from "@/app/components/AuthGuard";
import { logoutSession } from "@/app/lib/api";
import { useCallback, useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router";
import { Button } from "@/app/components/ui/button";
import { Badge } from "@/app/components/ui/badge";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/app/components/ui/avatar";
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
import { useOnboardingTour } from "../utils/useOnboardingTour";
import {
  Repeat,
  ChevronDown,
  Settings,
  Shield,
  LogOut,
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

  useEffect(() => {
    const user = JSON.parse(localStorage.getItem("knoxite_user") || "{}");

    if (user.role === "ADMIN") {
      navigate("/admin-dashboard", { replace: true });
      return;
    }

    setCurrentUserId(user.id);
    setCurrentUserName(user.name || "Student");
    setCurrentUserEmail(user.email || "");
    setCurrentUserAvatar(
      user.avatarUrl ||
        `https://api.dicebear.com/7.x/avataaars/svg?seed=${user.name || "User"}`,
    );
    fetchDashboardData();
  }, [navigate]);

  useEffect(() => {
    if (isLoading) return;
    const timer = setTimeout(() => {
      startTour();
    }, 150);

    return () => clearTimeout(timer);
  }, [isLoading, startTour]);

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

  const fetchDashboardData = async () => {
    setDashboardError("");
    try {
      const token = localStorage.getItem("knoxite_token");
      const headers = {
        Authorization: `Bearer ${token}`,
        "bypass-tunnel-reminder": "true",
      };

      const [sRes, mRes] = await Promise.all([
        authenticatedFetch(`${API_BASE_URL}/swaps`, { headers }),
        authenticatedFetch(`${API_BASE_URL}/matches`, { headers }),
      ]);

      if (sRes.ok) setSwaps(await sRes.json());
      if (mRes.ok) {
        setMatches(await mRes.json());
      } else {
        const data = await mRes.json();
        throw new Error(data.error || "Unable to load matches.");
      }


    } catch (error) {
      setDashboardError(
        error instanceof Error
          ? error.message
          : "Unable to load dashboard data.",
      );
      console.error("Dashboard Sync Error:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignOut = async () => {
    if (confirm("Are you sure you want to sign out?")) {
      try {
        await logoutSession();
      } catch (error) {
        setDashboardError(
          error instanceof Error
            ? error.message
            : "Sign out was not confirmed. Please retry.",
        );
        return;
      }
      localStorage.removeItem("knoxite_token");
      localStorage.removeItem("knoxite_user");
      navigate("/");
    }
  };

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
        setDashboardError(data.error || "Unable to send this swap request.");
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
    <div className="knoxite-surface min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans flex flex-col relative overflow-x-hidden transition-colors duration-200">
      <div className="sticky top-4 z-30 px-4 sm:px-6">
        <header className="knoxite-student-header max-w-7xl mx-auto">
          <div
            onClick={() => navigate("/dashboard")}
            className="flex items-center gap-2.5 cursor-pointer"
          >
            <KnoxiteLogo className="size-9" />
            <div className="flex items-baseline gap-2">
              <span className="hidden min-[360px]:inline text-xl font-black text-slate-900 dark:text-white tracking-tight">
                Knoxite
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-2.5">
            {successMessage && (
              <Badge className="bg-emerald-600 text-white font-semibold px-3 py-1 rounded-lg mr-2">
                {successMessage}
              </Badge>
            )}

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
                <Avatar className="size-9 rounded-full ring-2 ring-slate-200/80 dark:ring-slate-700 hover:ring-blue-500 transition-all">
                  <AvatarImage
                    src={currentUserAvatar}
                    className="object-cover"
                  />
                  <AvatarFallback className="bg-blue-600 text-white text-xs font-bold">
                    {currentUserName.charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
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
                    <Avatar className="size-11 rounded-full ring-1 ring-slate-200 dark:ring-slate-700 shrink-0">
                      <AvatarImage
                        src={currentUserAvatar}
                        className="object-cover"
                      />
                      <AvatarFallback className="bg-blue-600 text-white font-bold">
                        {currentUserName.charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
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
                        handleSignOut();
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

      <div className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 pt-8 pb-16 grid grid-cols-1 md:grid-cols-12 gap-8 relative z-10">
        <aside className="md:col-span-3 space-y-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/90 dark:border-slate-800 p-5 shadow-xs">
            <nav className="flex flex-col gap-1.5">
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

        <main className="min-w-0 md:col-span-9 space-y-10">
          <ExchangeGuide userId={currentUserId} candidates={events.filter(event =>
            event.kind === "accepted" && swaps.some(swap => swap.id === event.swapId && swap.status === "PENDING_AGREEMENT")
          ).map(event => ({ id: event.id, text: "Your swap request was accepted. Review and approve your Skill Swap Agreement.", href: event.href, action: "View Agreement" }))} />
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

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {activeRotations.length === 0 ? (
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
                      Compatible Student Matches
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
                {matches.length === 0 && !dashboardError ? (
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
                ) : (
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

      <Dialog
        open={!!selectedMatch}
        onOpenChange={(open) => !open && setSelectedMatch(null)}
      >
        <DialogContent className="max-w-[90vw] md:max-w-md rounded-3xl p-6 border-slate-200 dark:border-slate-800 dark:bg-slate-900 text-slate-900 dark:text-slate-100">
          <DialogHeader className="space-y-1">
            <DialogTitle className="text-xl font-black text-slate-900 dark:text-white">
              Send a Swap Request
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 dark:text-slate-400">
              Send a skill swap request to{" "}
              <span className="font-bold text-slate-800 dark:text-slate-200">
                {selectedMatch?.name}
              </span>
              .
            </DialogDescription>
          </DialogHeader>
          {dashboardError && (
            <p role="alert" className="text-sm text-red-700 dark:text-red-300">
              {dashboardError}
            </p>
          )}

          {selectedMatch && (
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between text-xs my-1">
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 dark:text-slate-400 block">
                  They Teach
                </span>
                <span className="font-bold text-blue-600 dark:text-blue-400">
                  {selectedMatch.matchingOfferedSkills?.[0]?.name ||
                    "Selected Skill"}
                </span>
              </div>
              <div className="bg-blue-600 text-white p-1.5 rounded-lg">
                <Repeat className="size-3.5" />
              </div>
              <div className="text-right">
                <span className="text-[10px] font-bold uppercase text-slate-400 dark:text-slate-400 block">
                  You Teach
                </span>
                <span className="font-bold text-emerald-700 dark:text-emerald-400">
                  {selectedMatch.matchingWantedSkills?.[0]?.name ||
                    "Matching Skill"}
                </span>
              </div>
            </div>
          )}

          <div className="space-y-2 py-1">
            <Label
              htmlFor="message"
              className="text-[11px] text-slate-600 dark:text-slate-300 uppercase font-bold tracking-wider"
            >
              Introductory Note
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
              className="flex-[2] bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl h-11 shadow-md shadow-blue-600/20"
            >
              {isRequesting ? "Sending Handshake..." : "Send Swap Request"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ActiveSwapCard({ swap, currentUserId }: any) {
  const isReq = swap.requesterId === currentUserId;
  const partner = isReq ? swap.receiver : swap.requester;
  const mySessions = isReq ? swap.requesterSessions : swap.receiverSessions;
  const totalSessions = swap.sessions || 1;
  const partnerSessions =
    (isReq ? swap.receiverSessions : swap.requesterSessions) || 0;
  const agreed =
    swap.status === "CONFIRMED" &&
    swap.integrityVerified &&
    swap.requesterApprovedAt &&
    swap.receiverApprovedAt;
  const progressApplies = agreed && (mySessions > 0 || partnerSessions > 0);
  const phase = !agreed
    ? "Waiting for both parties to agree"
    : mySessions >= totalSessions && partnerSessions >= totalSessions
      ? "Sessions confirmed â€” reviews pending"
      : mySessions >= totalSessions
        ? "Waiting for your partnerâ€™s confirmation"
        : partnerSessions >= totalSessions
          ? "Waiting for your confirmation"
          : progressApplies
            ? "Exchange in progress"
            : "Ready to coordinate in Chat";

  const mySkill = isReq
    ? swap.requesterSkill?.name || swap.offeredSkill?.name || "My Skill"
    : swap.receiverSkill?.name || swap.wantedSkill?.name || "My Skill";

  const partnerSkill = isReq
    ? swap.receiverSkill?.name || swap.wantedSkill?.name || "Partner Skill"
    : swap.requesterSkill?.name || swap.offeredSkill?.name || "Partner Skill";

  return (
    <Link
      to={
        swap.status === "PENDING_AGREEMENT"
          ? `/swap-agreement/${swap.id}`
          : `/swap-details/${swap.id}`
      }
      aria-label={`Open exchange with ${partner?.name || "your partner"}`}
      className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/90 dark:border-slate-800 p-5 shadow-xs hover:shadow-md hover:border-blue-300 dark:hover:border-blue-500/50 transition-colors motion-safe:transition-shadow focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-300 flex flex-col justify-between gap-4 group"
    >
      <div className="flex items-start gap-3.5 min-w-0">
        <Avatar className="size-11 rounded-xl ring-1 ring-slate-200 dark:ring-slate-700 shrink-0 mt-0.5">
          <AvatarImage
            src={
              partner?.avatarUrl ||
              `https://api.dicebear.com/7.x/avataaars/svg?seed=${partner?.name}`
            }
          />
          <AvatarFallback className="bg-slate-900 dark:bg-slate-800 text-white font-black rounded-xl text-xs">
            {partner?.name?.[0] || "U"}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-bold min-w-0">
            <span className="text-blue-600 dark:text-blue-400 truncate">
              {mySkill}
            </span>
            <span className="text-slate-400 dark:text-slate-500 font-black shrink-0">
              â‡„
            </span>
            <span className="text-emerald-600 dark:text-emerald-400 truncate">
              {partnerSkill}
            </span>
          </div>
          <h4 className="font-bold text-slate-900 dark:text-white text-base group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors break-words">
            {partner?.name || "Partner"}
          </h4>
          <p className="text-xs text-slate-600 dark:text-slate-400 font-medium">
            Open your exchange
          </p>
        </div>
      </div>

      <div className="pt-1 space-y-2.5">
        <p className="text-xs font-semibold leading-relaxed text-slate-800 dark:text-slate-200">
          {phase}
        </p>
        {progressApplies && (
          <>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Your confirmations: {mySessions || 0} / {totalSessions}
            </p>
            <div
              role="progressbar"
              aria-label="Your session confirmations"
              aria-valuemin={0}
              aria-valuemax={totalSessions}
              aria-valuenow={mySessions || 0}
              className="flex items-center gap-1.5 w-full"
            >
              {Array.from({ length: totalSessions }).map((_, index) => (
                <div
                  key={index}
                  className={`h-2 flex-1 rounded-full ${
                    index < (mySessions || 0)
                      ? "bg-blue-600"
                      : "bg-slate-200 dark:bg-slate-700"
                  }`}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </Link>
  );
}
