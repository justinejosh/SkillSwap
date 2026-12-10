import { PersonalName } from "@/app/components/PersonalName";
import { useChatWorkspace } from "@/app/components/ChatWorkspaceContext";
import { chatHistoryIndex, useChatEntryState } from "@/app/lib/chatNavigation";
import { KnoxiteLogo } from "@/app/components/KnoxiteLogo";
import { SessionHistoryLink } from "@/app/components/SessionHistoryLink";
import { RoutePageSkeleton } from "@/app/components/PageSkeleton";
import { bilateralApproval, exchangeNoticeClass, ExchangeSkills, ExchangeSummary, sessionLabel } from "@/app/components/ExchangeSummary";
import { api } from "@/app/lib/api";
import { useLiveSwap } from "@/app/lib/useLiveSwap";
import { useState, useEffect, useRef } from "react";
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from "react-router";
import { Button } from "@/app/components/ui/button";
import { Progress } from "@/app/components/ui/progress";
import { Input } from "@/app/components/ui/input";
import { Label } from "@/app/components/ui/label";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/app/components/ui/card";
import { PersonAvatar } from "@/app/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/app/components/ui/dialog";
import { Checkbox } from "@/app/components/ui/checkbox";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock3,
  MessageSquare,
  Minus,
  Plus,
  Repeat,
  TriangleAlert,
} from "lucide-react";

const primaryButtonClass =
  "bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500";

const secondaryButtonClass =
  "border-blue-200 bg-blue-50/80 text-blue-700 hover:bg-blue-100 hover:text-blue-800 dark:border-blue-800/80 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60 dark:hover:text-blue-200";

export default function SwapAgreementPage() {
  const navigate = useNavigate();
  const chatEntryState = useChatEntryState();
  const workspace = useChatWorkspace();
  const saveChatPlan = useRef<() => Promise<void>>(async () => {});
  const { swapId } = useParams();
  const { pathname, search, hash, state: navigationState } = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const wantsSavedTerms = searchParams.get("view") === "saved" || navigationState?.savedAgreement === true;
  const {
    swap,
    loading: isLoading,
    error: syncError,
    refresh,
    applyMutation,
  } = useLiveSwap(swapId);
  const [step, setStep] = useState(1);
  const [debugError, setDebugError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [approvalOpen, setApprovalOpen] = useState(false);
  const [proposing, setProposing] = useState(false);
  const [revising, setRevising] = useState<string>();
  const openedPending = useRef<string>();
  const priorApproval = useRef<{ id: string; version: number; own: boolean }>();
  const dirtyPlan = useRef(false);
  const planExchange = useRef("");
  const [agreement, setAgreement] = useState({
    skillA: "",
    skillB: "",
    sessions: "1",
    agreedToTerms: false,
  });

  const cameFromChat = searchParams.get("from") === "chat";
  const partnerIdParam = searchParams.get("partnerId");

  const getChatUrl = () => {
    if (!swap) return "/chat";
    const partnerId =
      partnerIdParam ||
      (swap.requesterId === swap.me?.id
        ? swap.receiver?.id
        : swap.requester?.id);
    return partnerId
      ? `/chat?partnerId=${encodeURIComponent(partnerId)}&swapId=${encodeURIComponent(swap.id)}`
      : `/chat?swapId=${encodeURIComponent(swap.id)}`;
  };

  saveChatPlan.current = async () => {
    if (!canEdit || !swap?.me?.id) return;
    await navigate({ pathname, search, hash }, { replace: true, state: {
      ...navigationState,
      chatPlanDraft: { studentId: swap.me.id, swapId: swap.id, version: agreementVersion, sessions: agreement.sessions, revising },
    } });
  };

  function openExchangeChat(preservePlan = false) {
    if (!swap || (!canNegotiate && !confirmed) || syncError) return;
    const partner = requester ? swap.receiver : swap.requester;
    if (!partner?.id || !workspace) return;
    workspace.openChat({
      swapId: swap.id,
      partner: { id: partner.id, name: partner.name || "Swap partner", avatarUrl: partner.avatarUrl ?? null },
    }, preservePlan ? () => saveChatPlan.current() : undefined);
  }

  const handleReturnFromReadOnly = () => {
    if (cameFromChat && swap) {
      const index = chatHistoryIndex();
      if (index !== undefined && navigationState?.chatAgreementIndex === index - 1) navigate(-1);
      else navigate(getChatUrl(), { state: chatEntryState });
      return;
    }
    navigate(swap ? `/swap-details/${swap.id}` : "/dashboard");
  };

  const returnLabel = cameFromChat ? "Back to Chat" : "Back to Swap Tracking";
  function showWaitingTerms(saved: boolean) {
    const next = new URLSearchParams(searchParams);
    if (saved) next.set("view", "saved"); else next.delete("view");
    setSearchParams(next, { state: { savedAgreement: saved } });
  }

  const agreementVersion = swap?.agreementVersion;
  const requester = swap?.requesterId === swap?.me?.id;
  const participants = { me: swap?.me || {}, partner: swap?.partner || {} };
  const myApproval = requester
    ? swap?.requesterApprovedAt
    : swap?.receiverApprovedAt;
  const theirApproval = requester
    ? swap?.receiverApprovedAt
    : swap?.requesterApprovedAt;
  const partnerOnlyApproved = !!theirApproval && !myApproval;
  const pending = swap?.status === "PENDING_AGREEMENT";
  const confirmed = swap?.status === "CONFIRMED" && bilateralApproval(swap);
  const closed = swap?.status === "CANCELLED" || swap?.status === "COMPLETED";
  const currentApproval = pending && swap.integrityVerified === true &&
    Number.isInteger(agreementVersion) && !!swap.me?.id && !!myApproval;
  const awaitingPartner = currentApproval && !theirApproval;
  const approvalCount = Number(!!myApproval) + Number(!!theirApproval);
  const revisionKey = swap ? `${swap.id}:${agreementVersion}` : undefined;
  const revisionOpen = awaitingPartner && revising === revisionKey;
  const readSavedTerms = wantsSavedTerms && awaitingPartner && !revisionOpen;
  const approvalNotice = myApproval
    ? "Your approval is saved. Saving revised terms clears previous approvals."
    : "Both students must approve the same terms. Changing pending terms clears earlier approvals.";

  useEffect(() => {
    if (!swap || swap.id !== swapId) return;
    if (pending) openedPending.current = swap.id;
    const previousApproval = priorApproval.current;
    if (previousApproval && previousApproval.id === swap.id && previousApproval.own && !myApproval &&
        previousApproval.version !== agreementVersion && pending) {
      setStep(1);
      setApprovalOpen(false);
      setNotice("");
    }
    priorApproval.current = { id: swap.id, version: agreementVersion, own: !!myApproval };
    const firstVisit = planExchange.current !== swap.id;
    if (firstVisit) {
      planExchange.current = swap.id;
      dirtyPlan.current = false;
    }
    const chatDraft = navigationState?.chatPlanDraft;
    const resumeDraft = firstVisit && pending && swap.integrityVerified === true && !!swap.me?.id &&
      chatDraft?.studentId === swap.me.id && chatDraft.swapId === swap.id && chatDraft.version === agreementVersion &&
      typeof chatDraft.sessions === "string" && (!myApproval || (awaitingPartner && chatDraft.revising === revisionKey));
    if (resumeDraft) {
      dirtyPlan.current = true;
      setRevising(chatDraft.revising);
      setStep(2);
    }
    const freshPlan =
      swap.status === "PENDING_AGREEMENT" &&
      swap.agreementVersion === 1 &&
      !swap.requesterApprovedAt &&
      !swap.receiverApprovedAt &&
      !swap.sessionProposedAt &&
      swap.duration == null;
    setAgreement(previous => ({
      sessions: resumeDraft ? chatDraft.sessions : dirtyPlan.current ? previous.sessions : freshPlan ? "1" : String(swap.sessions),
      agreedToTerms: false,
      skillA: requester ? swap.offeredSkill.name : swap.wantedSkill.name,
      skillB: requester ? swap.wantedSkill.name : swap.offeredSkill.name,
    }));
  }, [swapId, swap?.id, swap?.agreementVersion, swap?.status, myApproval]);

  const sessionCount = Number(agreement.sessions);
  const validSessionCount =
    Number.isInteger(sessionCount) && sessionCount >= 1 && sessionCount <= 30;
  const stepSessions = (delta: number) => {
    dirtyPlan.current = true;
    setAgreement((previous) => {
      const current = Number(previous.sessions);
      const count = Number.isFinite(current) ? Math.trunc(current) : 1;
      return {
        ...previous,
        sessions: String(Math.min(30, Math.max(1, count + delta))),
        agreedToTerms: false,
      };
    });
  };

  const canNegotiate = pending && swap.integrityVerified === true && !syncError;
  const canEdit = canNegotiate && (!currentApproval || revisionOpen);
  const unchangedRevision = revisionOpen && sessionCount === swap.sessions && swap.duration == null;
  const hasProposal = !!swap?.sessionProposedAt;
  const proposalMismatch = hasProposal && sessionCount !== swap.sessions;
  const proposalAuthor = swap?.sessionProposedById;
  const partnerId = requester ? swap?.receiverId : swap?.requesterId;
  const proposalTitle = proposalAuthor && proposalAuthor === swap?.me?.id
    ? "Your saved proposal"
    : proposalAuthor && proposalAuthor === partnerId
      ? "Your partner’s proposal"
      : "Saved session proposal";

  async function proposeSessions() {
    if (!canEdit || !validSessionCount || unchangedRevision || isSubmitting || proposing) return;
    setProposing(true);
    setDebugError(null);
    try {
      const response = await api(`/swaps/${encodeURIComponent(swapId!)}/session-proposal`, {
        method: "POST", body: JSON.stringify({ sessions: sessionCount, agreementVersion }),
      });
      dirtyPlan.current = false;
      setAgreement(value => ({ ...value, agreedToTerms: false }));
      setNotice("Session count saved. Each student approves the terms independently.");
      applyMutation(response.swap);
      await refresh(true, true);
    } catch (error) {
      setDebugError(error instanceof Error ? error.message : "Unable to save the session proposal.");
      await refresh(true, true);
    } finally { setProposing(false); }
  }

  const handleSubmit = async () => {
    if (isSubmitting || proposing || proposalMismatch || currentApproval) return;
    setDebugError(null);
    setNotice("");
    if (!canEdit || !agreement.agreedToTerms) {
      setDebugError(
        "Review the current agreement and accept the commitment before signing.",
      );
      return;
    }
    const sessions = Number(agreement.sessions);
    if (!Number.isInteger(sessions) || sessions < 1 || sessions > 30) {
      setDebugError("Choose 1–30 sessions.");
      return;
    }
    setIsSubmitting(true);
    try {
      const latest = await refresh();
      if (!latest) {
        setDebugError(
          "Unable to check the latest terms. Refresh before signing.",
        );
        return;
      }
      if (
        latest.status !== "PENDING_AGREEMENT" ||
        latest.agreementVersion !== agreementVersion ||
        (latest.requesterId === latest.me?.id ? latest.requesterApprovedAt : latest.receiverApprovedAt)
      ) {
        setDebugError(
          "This agreement changed. Review its latest status and terms before continuing.",
        );
        return;
      }
      const result = await api(`/swaps/${swapId}/agreement`, {
        method: "POST",
        body: JSON.stringify({
          sessions,
          agreementVersion,
          agreedToTerms: true,
        }),
      });
      setNotice("Your agreement approval was recorded.");
      dirtyPlan.current = false;
      applyMutation(result.swap);
      if (wantsSavedTerms && result.swap?.status === "PENDING_AGREEMENT") showWaitingTerms(false);
      setApprovalOpen(true);
      await refresh(true, true);
    } catch (e) {
      setDebugError(
        e instanceof Error
          ? e.message
          : "Your approval could not be saved.",
      );
      await refresh();
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading || (swap && swap.id !== swapId))
    return <RoutePageSkeleton label="Loading swap agreement..." />;

  if (confirmed && !syncError && !wantsSavedTerms && openedPending.current !== swap.id)
    return <Navigate replace to={`/swap-details/${encodeURIComponent(swap.id)}`} />;

  const showWaiting = awaitingPartner && !readSavedTerms && !revisionOpen;
  const readOnlyBackLabel = showWaiting ? (cameFromChat ? "Back to Chat" : "Back to Dashboard")
    : readSavedTerms ? "Back to awaiting approval" : returnLabel;
  const confirmationDialog = (
    <Dialog open={approvalOpen} onOpenChange={setApprovalOpen}>
      <DialogContent className="max-w-[90vw] sm:max-w-md rounded-3xl border-slate-200 bg-white p-6 text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
        <DialogHeader className="items-center text-center space-y-2">
          <div className="size-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="size-6" />
          </div>
          <DialogTitle className="text-lg font-black text-slate-900 dark:text-white">
            {closed ? "Exchange closed" : confirmed ? "Agreement Confirmed" : "Approval Saved"}
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {closed ? "Open Swap Tracking to review the exchange history."
              : confirmed ? "Both partners approved. You can coordinate your sessions in Chat."
              : syncError ? "Your approval was recorded. The latest agreement status is temporarily unavailable."
              : myApproval ? "Your partner’s approval is pending."
              : "The terms changed. Review the latest version before approving again."}
          </DialogDescription>
        </DialogHeader>

        <DialogFooter className="flex-col sm:flex-row gap-2.5 pt-2">
          {!closed && !syncError && (confirmed || canNegotiate) && (
            <Button
              onClick={() => {
                setApprovalOpen(false);
                openExchangeChat();
              }}
              className={`flex-1 h-11 rounded-xl ${primaryButtonClass} text-xs font-bold shadow-sm shadow-blue-600/20`}
            >
              Open Chat
            </Button>
          )}
          <Button variant="outline" className={`flex-1 h-11 rounded-xl ${secondaryButtonClass}`}
            onClick={() => { setApprovalOpen(false); navigate((confirmed || closed) && swap ? `/swap-details/${swap.id}` : "/dashboard"); }}>
            {(confirmed || closed) && swap ? "View Swap Tracking" : "Back to Dashboard"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );

  if (!swap || !canEdit) {
    return (
      <div className="knoxite-surface min-h-screen pb-12 text-slate-900 dark:text-slate-100 font-sans transition-colors duration-200">
        {confirmationDialog}
        <div className="relative z-30 pt-4 px-4 sm:px-6">
          <header className="knoxite-student-header mx-auto max-w-xl">
            <div className="flex min-w-0 items-center gap-2.5">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => {
                  if (readSavedTerms) showWaitingTerms(false);
                  else if (showWaiting && !cameFromChat) navigate("/dashboard");
                  else handleReturnFromReadOnly();
                }}
                title={readOnlyBackLabel}
                aria-label={readOnlyBackLabel}
                className="size-9 shrink-0 rounded-xl text-blue-600 transition-colors hover:bg-blue-50 hover:text-blue-700 dark:text-blue-400 dark:hover:bg-slate-800"
              >
                <ArrowLeft className="size-5" />
              </Button>

              <div className="mx-0.5 h-5 w-[1px] bg-slate-200 dark:bg-slate-800" />

              <div
                onClick={() => navigate("/dashboard")}
                className="flex min-w-0 cursor-pointer items-center gap-2.5"
              >
                <KnoxiteLogo className="size-9" />
                <h1 className="truncate text-lg font-black tracking-tight text-slate-900 dark:text-white sm:text-xl">
                  Skill Swap Agreement
                </h1>
              </div>
            </div>


          </header>
        </div>

        <main className="mx-auto w-full max-w-xl space-y-4 px-4 pt-4">
          {showWaiting ? <Card className="gap-4 rounded-2xl border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <CardHeader className="justify-items-center px-4 pt-5 text-center sm:px-5">
              <span className="mb-1 grid size-11 place-items-center rounded-full bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                <Clock3 className="size-5" aria-hidden="true" />
              </span>
              <h2 className="text-xl font-bold">Awaiting Partner Approval</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {syncError ? "The last recorded approval is shown. The latest agreement status could not be checked." :
                  "Your approval is saved. Waiting for your partner to approve the terms."}
              </p>
            </CardHeader>
            <CardContent className="space-y-4 px-4 sm:px-5">
              <ExchangeSummary swap={swap} compact />
              <section className="space-y-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/70" aria-label="Approval progress">
                <div className="flex flex-wrap justify-between gap-1 text-sm">
                  <span>Proposed sessions</span><strong>{sessionLabel(swap.sessions)}</strong>
                </div>
                <div className="space-y-2 border-t border-slate-200 pt-3 text-sm dark:border-slate-700">
                  <p className="flex items-center justify-between gap-2"><span>Your approval</span>
                    <span className="flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-300"><CheckCircle2 className="size-4" aria-hidden="true" />Approved</span>
                  </p>
                  <p className="flex items-center justify-between gap-2"><span>Partner’s approval</span><span>Pending</span></p>
                  <Progress value={approvalCount * 50} aria-label="Approvals recorded" aria-valuetext={`${approvalCount} of 2 approvals recorded`}
                    className="h-2 bg-blue-100 dark:bg-slate-700 [&>div]:bg-blue-600 dark:[&>div]:bg-blue-400" />
                  <p className="text-xs text-slate-600 dark:text-slate-300">{approvalCount} of 2 approvals recorded</p>
                </div>
              </section>
              <p className={`rounded-xl border p-3 text-sm ${exchangeNoticeClass.blue}`}>Your exchange begins once both students approve the same terms.</p>
              {syncError ? <Button variant="outline" onClick={() => void refresh()}>Retry status check</Button> : null}
              <div className="grid gap-2">
                <Button className={primaryButtonClass} onClick={() => showWaitingTerms(true)}>View Agreement</Button>
                <div className="grid gap-2 min-[400px]:grid-cols-2">
                  {canNegotiate && <Button variant="outline" onClick={() => openExchangeChat()}>Open Chat</Button>}
                  <Button variant="outline" onClick={() => navigate("/dashboard")}>Back to Dashboard</Button>
                </div>
                {canNegotiate && <div className="border-t border-slate-200 pt-2 dark:border-slate-700">
                  <p className="text-xs text-slate-600 dark:text-slate-300">Saving revised terms clears both approvals.</p>
                  <Button variant="ghost" className="mt-1 text-blue-700 dark:text-blue-300" onClick={() => {
                    dirtyPlan.current = false;
                    setAgreement(value => ({ ...value, sessions: String(swap.sessions), agreedToTerms: false }));
                    setRevising(revisionKey);
                    setStep(2);
                  }}>Revise session plan</Button>
                </div>}
              </div>
            </CardContent>
          </Card> : <>
          {swap && <div role="status" className={`rounded-xl border p-3 text-sm ${confirmed ? exchangeNoticeClass.green : exchangeNoticeClass.slate}`}>
            {confirmed ? <>
              <CheckCircle2 className="mr-1.5 inline size-4" aria-hidden="true" />
              Agreement confirmed. Your exchange is active—head to Chat to coordinate your sessions.
            </> : swap.status === "COMPLETED" ? "Exchange completed. Your agreement and approvals are kept for your records."
              : swap.status === "CANCELLED" ? "Exchange cancelled. The saved terms and approvals remain available."
                : readSavedTerms ? "These are the saved terms for the current agreement version."
                  : syncError ? "The latest agreement status could not be checked."
                    : "This agreement is read-only. Contact an administrator if its status needs review."}
          </div>}
          <Card className="gap-3 overflow-hidden rounded-2xl border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
            <CardHeader className="px-4 pt-4 sm:px-5 sm:pt-5">
              <h2 className="text-xl font-bold">Exchange Details</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Saved terms and participant approvals
              </p>
            </CardHeader>
            <CardContent className="space-y-4 px-4 sm:px-5">
              {(syncError || debugError) && (
                <p
                  role="alert"
                  className="text-red-700 dark:text-red-300"
                >
                  {syncError || debugError}
                </p>
              )}
              {notice && <p role="status">{notice}</p>}
              {swap && (
                <>
                  <ExchangeSummary swap={swap} />
                  <div className="flex flex-wrap gap-3">
                      {(confirmed || readSavedTerms) && !syncError && (
                      <Button
                        className={primaryButtonClass}
                        onClick={() => openExchangeChat()}
                      >
                        Open Chat
                      </Button>)}
                      <Button
                        variant="outline"
                        className={secondaryButtonClass}
                        onClick={() => readSavedTerms ? showWaitingTerms(false) : navigate(`/swap-details/${swap.id}`)}
                      >
                        {readSavedTerms ? "Back to awaiting approval" : confirmed ? "View Swap Tracking" : "View Exchange"}
                      </Button>
                    </div>
                  <SessionHistoryLink swapId={swap.id} />
                  <section
                    aria-label="Recorded agreement approvals"
                    className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-700"
                  >
                    <h2 className="text-lg font-semibold">
                      Participant approvals
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-300">
                      Agreement version {swap.agreementVersion}
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {[
                        {
                          person: swap.requester,
                          at: swap.requesterApprovedAt,
                        },
                        { person: swap.receiver, at: swap.receiverApprovedAt },
                      ].map(({ person, at }, i) => (
                        <div
                          key={i}
                          className={`min-w-0 rounded-xl border p-3 ${at ? exchangeNoticeClass.green : exchangeNoticeClass.slate}`}
                        >
                          <p className="break-words font-semibold">
                            {person?.name ? <PersonalName>{person?.name}</PersonalName> : "Participant"}
                          </p>
                          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                            {at ? (
                              <span>
                                <CheckCircle2 className="mr-1 inline size-4" aria-hidden="true" />Approved{" "}
                                <time dateTime={at}>
                                  {new Date(at).toLocaleString()}
                                </time>
                              </span>
                            ) : (
                              "Approval not recorded"
                            )}
                          </p>
                        </div>
                      ))}
                    </div>
                  </section>
                </>
              )}
              {syncError && <Button
                variant="outline"
                className={secondaryButtonClass}
                onClick={() => void refresh()}
              >
                Retry status check
              </Button>}
            </CardContent>
          </Card>
          </>}
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen knoxite-surface text-slate-900 dark:text-slate-100 font-sans pb-20 flex flex-col relative overflow-x-hidden transition-colors duration-200">
      {confirmationDialog}
      <div className="relative z-30 pt-4 px-4 sm:px-6">
        <header className="knoxite-student-header max-w-xl mx-auto">
          <div className="flex items-center gap-2.5">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => navigate(-1)}
              className="knoxite-student-back text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-800 hover:text-blue-700 transition-colors shrink-0"
              title="Return"
            >
              <ArrowLeft className="size-5" />
            </Button>

            <div className="h-5 w-[1px] bg-slate-200 dark:bg-slate-800 mx-0.5" />

            <div
              onClick={() => navigate("/dashboard")}
              className="flex items-center gap-2.5 cursor-pointer"
            >
              <KnoxiteLogo className="size-9" />
              <div className="flex items-baseline gap-2">
                <span className="text-xl font-black text-slate-900 dark:text-white tracking-tight">
                  Review Agreement
                </span>
              </div>
            </div>
          </div>
        </header>
      </div>

      <div className="relative z-10 mx-auto w-full max-w-xl space-y-4 px-4 pt-4 sm:pt-5">
        {(debugError || syncError) && (
          <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 text-rose-800 dark:text-rose-300 p-3.5 rounded-2xl text-xs space-y-1">
            <strong className="font-bold">Please check:</strong>{" "}
            {debugError || syncError}
          </div>
        )}

        {notice && (
          <p
            role="status"
            className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900 dark:bg-blue-950 dark:text-blue-100"
          >
            {notice}
          </p>
        )}

        {revisionOpen && (
          <div className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm ${exchangeNoticeClass.amber}`}>
            <p>Saving revised terms clears both approvals.</p>
            <Button variant="outline" onClick={() => {
              dirtyPlan.current = false;
              setRevising(undefined);
              setDebugError(null);
              setStep(1);
            }}>Back to awaiting approval</Button>
          </div>
        )}
        {!myApproval && agreementVersion > 1 && (
          <p role="status" className={`rounded-xl border p-3 text-sm ${exchangeNoticeClass.blue}`}>The terms were revised. Review and approve the current agreement.</p>
        )}

        <div className="relative grid grid-cols-3 py-2">
          <div aria-hidden="true" className="absolute inset-x-[16.6667%] top-6 h-0.5 bg-slate-200 dark:bg-slate-800">
            <div
              className="h-full bg-blue-600 transition-all duration-300 motion-reduce:transition-none"
              style={{ width: `${(step - 1) * 50}%` }}
            />
          </div>

          {[
            { num: 1, label: "Parties" },
            { num: 2, label: "Logistics" },
            { num: 3, label: "Commitment" },
          ].map((s) => {
            const isCompleted = s.num < step;
            const isActive = s.num === step;

            return (
              <div
                key={s.num}
                aria-current={isActive ? "step" : undefined}
                className="relative z-10 flex flex-col items-center"
              >
                <div
                  className={`size-8 rounded-xl flex items-center justify-center text-xs font-bold transition-all shadow-xs ${
                    isCompleted
                      ? "bg-blue-600 text-white"
                      : isActive
                        ? "bg-blue-600 text-white ring-4 ring-blue-100 dark:ring-blue-900/50"
                        : "bg-white dark:bg-slate-900 text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-800"
                  }`}
                >
                  {isCompleted ? <Check className="size-4" /> : s.num}
                </div>
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider mt-1.5 ${
                    isActive
                      ? "text-blue-600 dark:text-blue-400"
                      : "text-slate-400 dark:text-slate-500"
                  }`}
                >
                  {s.label}
                </span>
              </div>
            );
          })}
        </div>

        {step === 1 && (
          <Card className="border-slate-200/90 dark:border-slate-800 shadow-xs rounded-3xl overflow-hidden bg-white dark:bg-slate-900">
            <CardHeader className="border-b border-slate-100 dark:border-slate-800 pb-4">
              <CardTitle className="text-slate-900 dark:text-white text-base font-bold">
                Exchange Participants
              </CardTitle>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Check who you will exchange skills with.
              </p>
            </CardHeader>
            <CardContent className="pt-6 space-y-4">
              <div className="flex items-center gap-3.5 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800">
                <PersonAvatar className="size-12 ring-1 ring-slate-200 dark:ring-slate-700 shrink-0" name={participants.me.name} src={participants.me.avatarUrl} />
                <div className="min-w-0 flex-1">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-blue-600 dark:text-blue-400 block">
                    You
                  </span>
                  <p className="font-bold text-slate-900 dark:text-white text-sm break-words mt-0.5">
                    <PersonalName>{participants.me.name}</PersonalName>
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {participants.me.headline}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-center">
                <div className="size-8 rounded-full bg-blue-50 dark:bg-slate-800 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-slate-700 flex items-center justify-center shadow-xs">
                  <Repeat className="size-3.5" />
                </div>
              </div>

              <div className="flex items-center gap-3.5 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800">
                <PersonAvatar className="size-12 ring-1 ring-slate-200 dark:ring-slate-700 shrink-0" name={participants.partner.name} src={participants.partner.avatarUrl} />
                <div className="min-w-0 flex-1">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-600 dark:text-emerald-400 block">
                    Student Partner
                  </span>
                  <p className="font-bold text-slate-900 dark:text-white text-sm break-words mt-0.5">
                    <PersonalName>{participants.partner.name}</PersonalName>
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {participants.partner.headline}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        <div
          role="status"
          className={`rounded-xl border px-3.5 py-3 text-sm ${partnerOnlyApproved
            ? "flex items-start gap-2.5 border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
            : "border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"}`}
        >
          {partnerOnlyApproved ? (
            <>
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-semibold">Your partner approved the current terms</p>
                <p className="mt-0.5 text-xs leading-relaxed">Review and approve the same terms to confirm the agreement.</p>
              </div>
            </>
          ) : approvalNotice}
        </div>

        {step === 2 && (
          <Card className="gap-3 rounded-2xl border-slate-200/90 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <CardHeader className="px-4 pt-4 sm:px-5 sm:pt-5">
              <CardTitle className="text-base font-bold text-slate-900 dark:text-white">
                Session Plan
              </CardTitle>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Agree on how many sessions you’ll complete together.
              </p>
            </CardHeader>
            <CardContent className="space-y-3 px-4 [&:last-child]:pb-4 sm:px-5 sm:[&:last-child]:pb-5">
              <ExchangeSkills teach={agreement.skillA} learn={agreement.skillB} />

              {hasProposal && (
                <section aria-labelledby="session-proposal-title" className="rounded-xl border border-blue-200 bg-blue-50/80 px-3 py-2.5 text-blue-900 dark:border-blue-800/80 dark:bg-blue-950/60 dark:text-blue-100">
                  <h5 id="session-proposal-title" className="flex items-center gap-2 text-sm font-semibold">
                    <CalendarDays className="size-4 shrink-0" aria-hidden="true" />
                    {proposalTitle}
                  </h5>
                  <p className="mt-1 text-lg font-bold tabular-nums">{sessionLabel(swap.sessions)}</p>
                  <p className="text-xs leading-relaxed">This is the saved count for the current agreement.</p>
                </section>
              )}

              <div className="space-y-2">
                <Label htmlFor="agreement-sessions" className="text-sm font-semibold">
                  Total Sessions
                </Label>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <div role="group" aria-label="Total session controls" className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-slate-50 p-1 dark:bg-slate-800/60">
                    <Button
                      type="button"
                      variant="outline"
                      aria-label="Decrease total sessions"
                      disabled={isSubmitting || sessionCount <= 1}
                      onClick={() => stepSessions(-1)}
                      className="size-11 shrink-0 rounded-lg border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      <Minus className="size-4" aria-hidden="true" />
                    </Button>
                    <Input
                      type="number"
                      inputMode="numeric"
                      step="1"
                      min="1"
                      max="30"
                      required
                      id="agreement-sessions"
                      aria-describedby="session-commitment"
                      value={agreement.sessions}
                      onChange={(e) => {
                        dirtyPlan.current = true;
                        setAgreement({
                          ...agreement,
                          sessions: e.target.value,
                          agreedToTerms: false,
                        });
                      }}
                      className="h-11 w-14 rounded-lg border-transparent bg-transparent text-center text-base font-bold tabular-nums text-slate-900 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none dark:bg-transparent dark:text-white"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      aria-label="Increase total sessions"
                      disabled={isSubmitting || sessionCount >= 30}
                      onClick={() => stepSessions(1)}
                      className="size-11 shrink-0 rounded-lg border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      <Plus className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                  <p
                    id="session-commitment"
                    aria-live="polite"
                    aria-atomic="true"
                    className="text-xs font-medium text-slate-600 dark:text-slate-300"
                  >
                    {validSessionCount ? `${sessionLabel(sessionCount)} in your draft` : "Choose 1–30 sessions."}
                  </p>
                </div>
              </div>

              {proposalMismatch && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-amber-950 dark:border-amber-800/80 dark:bg-amber-950/40 dark:text-amber-100">
                  <div role="status" className="flex min-w-0 flex-1 basis-48 items-start gap-2 text-xs leading-relaxed">
                    <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    <p>
                      <strong className="block">Your draft uses a different session count.</strong>
                      Use the saved count to approve the current terms. Saving revised terms clears earlier approvals.
                    </p>
                  </div>
                  <Button type="button" variant="outline" className="min-h-11 border-amber-300 text-amber-950 hover:bg-amber-100 dark:border-amber-800 dark:text-amber-100 dark:hover:bg-amber-900/60"
                    onClick={() => {
                      dirtyPlan.current = false;
                      setAgreement(value => ({ ...value, sessions: String(swap.sessions), agreedToTerms: false }));
                      document.getElementById("agreement-sessions")?.focus();
                    }}>Use proposed count</Button>
                </div>
              )}

              <Button type="button" variant="outline" className={`min-h-11 w-full ${secondaryButtonClass}`}
                disabled={!validSessionCount || unchangedRevision || proposing || isSubmitting}
                onClick={() => void proposeSessions()}>{proposing ? "Saving proposal…" : "Propose session count"}</Button>

              {swap.duration != null && (
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  These pending terms previously used fixed hours. Approving
                  this session plan replaces that requirement with sessions
                  coordinated through Chat and clears earlier approvals.
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-t border-slate-100 pt-3 dark:border-slate-800">
                <div className="flex min-w-0 flex-1 basis-40 items-start gap-2 text-slate-600 dark:text-slate-300">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">Coordinate in Chat</p>
                    <p className="text-xs leading-relaxed">Arrange session dates and times with your partner.</p>
                  </div>
                </div>
                <Button type="button" className={`min-h-11 ${primaryButtonClass}`}
                  onClick={() => openExchangeChat(true)}><MessageSquare className="size-4" aria-hidden="true" />Open Chat</Button>
              </div>
            </CardContent>
          </Card>
        )}

        {step === 3 && (
          <Card className="border-slate-200/90 dark:border-slate-800 shadow-xs rounded-3xl bg-white dark:bg-slate-900">
            <CardHeader className="border-b border-slate-100 dark:border-slate-800 pb-4">
              <CardTitle className="text-slate-900 dark:text-white text-base font-bold">
                Your Swap Commitment
              </CardTitle>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Mutual commitment to fairness, preparation, and accountability in every exchange.
              </p>
            </CardHeader>
            <CardContent className="pt-6 space-y-4">
              <div className="text-xs text-slate-700 dark:text-slate-300 space-y-3 bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/70 dark:border-slate-800 max-h-48 overflow-y-auto leading-relaxed">
                <p>
                  <strong>1. Reliability:</strong> I will attend the sessions arranged with my partner
                  promptly and fully prepared.
                </p>
                <p>
                  <strong>2. Reciprocity:</strong> I will provide authentic,
                  high-quality instruction in exchange for the knowledge I will receive.
                </p>
                <p>
                  <strong>3. Respect:</strong> I will uphold a constructive,
                  safe, and respectful academic environment.
                </p>
              </div>

              <div className="flex items-start space-x-3 pt-2">
                <Checkbox
                  id="terms"
                  checked={agreement.agreedToTerms}
                  onCheckedChange={(c) =>
                    setAgreement({ ...agreement, agreedToTerms: !!c })
                  }
                  className="rounded-md border-slate-300 dark:border-slate-700 data-[state=checked]:bg-blue-600 data-[state=checked]:border-blue-600 mt-0.5"
                />
                <Label
                  htmlFor="terms"
                  className="text-xs text-slate-700 dark:text-slate-300 leading-snug cursor-pointer select-none font-medium"
                >
                  I commit to this skill exchange and agree to follow all community accountability guidelines.
                </Label>
              </div>
            </CardContent>
          </Card>
        )}

        <div className="flex gap-3 pt-2">
          {step > 1 && (
            <Button
              variant="outline"
              onClick={() => setStep(step - 1)}
              className="flex-1 h-12 rounded-xl border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Previous Step
            </Button>
          )}
          <Button
            onClick={step === 3 ? handleSubmit : () => setStep(step + 1)}
            disabled={isSubmitting || proposing || (step === 3 && (!agreement.agreedToTerms || proposalMismatch || currentApproval))}
            className={`flex-[2] h-12 rounded-xl ${primaryButtonClass} font-bold text-xs shadow-md shadow-blue-600/20`}
          >
            {isSubmitting
              ? "Saving approval..."
              : step === 3
                ? "Sign Agreement"
                : "Continue"}
          </Button>
        </div>
        {step === 3 && revisionOpen && <p role="status" className="text-sm">Save your revised session plan before approving again.</p>}
        {step === 3 && proposalMismatch && (
          <p role="status" className="mt-2 text-sm">Return to Session Plan to use the current proposal or save your revised count.</p>
        )}
      </div>
    </div>
  );
}
