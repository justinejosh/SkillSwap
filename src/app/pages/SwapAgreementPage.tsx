import { SessionHistoryLink } from "@/app/components/SessionHistoryLink";
import { PageSkeleton } from "@/app/components/PageSkeleton";
import { ExchangeSummary } from "@/app/components/ExchangeSummary";
import { api } from "@/app/lib/api";
import { useLiveSwap } from "@/app/lib/useLiveSwap";
import { useState, useEffect, useRef } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { Button } from "@/app/components/ui/button";
import { Input } from "@/app/components/ui/input";
import { Label } from "@/app/components/ui/label";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/app/components/ui/card";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/app/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/app/components/ui/dialog";
import { Checkbox } from "@/app/components/ui/checkbox";
import { ArrowLeft, Check, CheckCircle2, Minus, Plus, Repeat } from "lucide-react";

const primaryButtonClass =
  "bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500";

const secondaryButtonClass =
  "border-blue-200 bg-blue-50/80 text-blue-700 hover:bg-blue-100 hover:text-blue-800 dark:border-blue-800/80 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60 dark:hover:text-blue-200";

export default function SwapAgreementPage() {
  const navigate = useNavigate();
  const { swapId } = useParams();
  const [searchParams] = useSearchParams();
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

  const handleReturnFromReadOnly = () => {
    if (cameFromChat && swap) {
      navigate(getChatUrl());
      return;
    }
    navigate(swap ? `/swap-details/${swap.id}` : "/dashboard");
  };

  const returnLabel = cameFromChat ? "Back to Chat" : "Back to Swap Tracking";

  const agreementVersion = swap?.agreementVersion;
  const requester = swap?.requesterId === swap?.me?.id;
  const participants = { me: swap?.me || {}, partner: swap?.partner || {} };
  const myApproval = requester
    ? swap?.requesterApprovedAt
    : swap?.receiverApprovedAt;
  const theirApproval = requester
    ? swap?.receiverApprovedAt
    : swap?.requesterApprovedAt;
  const approvalNotice = myApproval
    ? "Your approval is saved. Waiting for your partner to approve these terms."
    : theirApproval
      ? "Your partner approved these terms. Review them before adding your approval."
      : "Both students must approve the same terms. Changing pending terms clears earlier approvals.";

  useEffect(() => {
    if (!swap) return;
    if (planExchange.current !== swap.id) {
      planExchange.current = swap.id;
      dirtyPlan.current = false;
    }
    const freshPlan =
      swap.status === "PENDING_AGREEMENT" &&
      swap.agreementVersion === 1 &&
      !swap.requesterApprovedAt &&
      !swap.receiverApprovedAt &&
      !swap.sessionProposedAt &&
      swap.duration == null;
    setAgreement(previous => ({
      sessions: dirtyPlan.current ? previous.sessions : freshPlan ? "1" : String(swap.sessions),
      agreedToTerms: false,
      skillA: requester ? swap.offeredSkill.name : swap.wantedSkill.name,
      skillB: requester ? swap.wantedSkill.name : swap.offeredSkill.name,
    }));
  }, [swap?.id, swap?.agreementVersion, swap?.status]);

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

  const canEdit =
    swap?.status === "PENDING_AGREEMENT" &&
    swap.integrityVerified === true &&
    !syncError;
  const proposalMismatch = !!swap?.sessionProposedAt && sessionCount !== swap.sessions;

  async function proposeSessions() {
    if (!canEdit || !validSessionCount || isSubmitting || proposing) return;
    setProposing(true);
    setDebugError(null);
    try {
      const response = await api(`/swaps/${encodeURIComponent(swapId!)}/session-proposal`, {
        method: "POST", body: JSON.stringify({ sessions: sessionCount, agreementVersion }),
      });
      dirtyPlan.current = false;
      setAgreement(value => ({ ...value, agreedToTerms: false }));
      setNotice("Session proposal saved. Each partner still needs to approve the agreement.");
      applyMutation(response.swap);
      await refresh(true, true);
    } catch (error) {
      setDebugError(error instanceof Error ? error.message : "Unable to save the session proposal.");
      await refresh(true, true);
    } finally { setProposing(false); }
  }

  const handleSubmit = async () => {
    if (isSubmitting || proposing || proposalMismatch) return;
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
        latest.agreementVersion !== agreementVersion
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

  if (isLoading)
    return <PageSkeleton layout="form" label="Loading swap agreement..." />;

  const confirmed = swap?.status === "CONFIRMED";
  const closed = swap?.status === "CANCELLED" || swap?.status === "COMPLETED";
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
          {!closed && (
            <Button
              onClick={() => {
                setApprovalOpen(false);
                navigate(getChatUrl());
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
          <header className="knoxite-student-header mx-auto max-w-[800px]">
            <div className="flex min-w-0 items-center gap-2.5">
              <Button
                variant="ghost"
                size="icon"
                onClick={handleReturnFromReadOnly}
                title={returnLabel}
                aria-label={returnLabel}
                className="size-9 shrink-0 rounded-xl text-blue-600 transition-colors hover:bg-blue-50 hover:text-blue-700 dark:text-blue-400 dark:hover:bg-slate-800"
              >
                <ArrowLeft className="size-5" />
              </Button>

              <div className="mx-0.5 h-5 w-[1px] bg-slate-200 dark:bg-slate-800" />

              <div
                onClick={() => navigate("/dashboard")}
                className="flex min-w-0 cursor-pointer items-center gap-2.5"
              >
                <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-lg font-black text-white shadow-md shadow-blue-600/25">
                  K
                </div>
                <h1 className="truncate text-lg font-black tracking-tight text-slate-900 dark:text-white sm:text-xl">
                  Skill Swap Agreement
                </h1>
              </div>
            </div>


          </header>
        </div>

        <main className="mx-auto max-w-[800px] space-y-5 px-4 pt-8 sm:px-6">
          <Card className="overflow-hidden rounded-3xl border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
            <CardHeader className="border-b border-slate-200 dark:border-slate-700">
              <h2 className="text-xl font-bold">Saved Terms & Approvals</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Recorded exchange details and participant signatures
              </p>
            </CardHeader>
            <CardContent className="space-y-6 pt-6">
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
                  <p
                    role="status"
                    className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-950 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-100"
                  >
                    {swap.status === "CONFIRMED"
                      ? "Agreement confirmed. Your exchange is active—head to Chat to coordinate your sessions."
                      : swap.status === "COMPLETED"
                        ? "Exchange completed. Your agreement and approvals are kept for your records."
                        : swap.status === "CANCELLED"
                          ? "Exchange cancelled. The saved terms and approvals remain available."
                          : "This agreement is read-only. Contact an administrator if its status needs review."}
                  </p>
                  {swap.status === "CONFIRMED" && (
                    <div className="flex flex-wrap gap-3">
                      <Button
                        className={primaryButtonClass}
                        onClick={() => navigate(getChatUrl())}
                      >
                        Open Chat
                      </Button>
                      <Button
                        variant="outline"
                        className={secondaryButtonClass}
                        onClick={() => navigate(`/swap-details/${swap.id}`)}
                      >
                        View Swap Tracking
                      </Button>
                    </div>
                  )}
                  <SessionHistoryLink swapId={swap.id} />
                  <section
                    aria-label="Recorded agreement approvals"
                    className="space-y-3"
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
                          className="min-w-0 rounded-xl border border-slate-200 p-4 dark:border-slate-700"
                        >
                          <p className="break-words font-semibold">
                            {person?.name || "Participant"}
                          </p>
                          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                            {at ? (
                              <span>
                                Approved{" "}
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
              <div className="knoxite-student-logo">
                K
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-xl font-black text-slate-900 dark:text-white tracking-tight">
                  Review Agreement
                </span>
              </div>
            </div>
          </div>
        </header>
      </div>

      <div className="max-w-xl mx-auto w-full px-4 pt-8 space-y-6 relative z-10">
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

        <div className="relative flex items-center justify-between px-6 py-2">
          <div className="absolute left-10 right-10 top-1/2 -translate-y-1/2 h-0.5 bg-slate-200 dark:bg-slate-800 z-0" />
          <div
            className="absolute left-10 top-1/2 -translate-y-1/2 h-0.5 bg-blue-600 transition-all duration-300 z-0"
            style={{ width: `${((step - 1) / 2) * 80}%` }}
          />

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
                <Avatar className="size-12 rounded-xl ring-1 ring-slate-200 dark:ring-slate-700 shrink-0">
                  <AvatarImage
                    src={
                      participants.me.avatarUrl ||
                      `https://api.dicebear.com/7.x/avataaars/svg?seed=${participants.me.name}`
                    }
                    className="object-cover"
                  />
                  <AvatarFallback className="bg-slate-900 dark:bg-slate-700 text-white font-bold rounded-xl text-xs">
                    {participants.me.name?.[0] || "Y"}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-blue-600 dark:text-blue-400 block">
                    You
                  </span>
                  <p className="font-bold text-slate-900 dark:text-white text-sm break-words mt-0.5">
                    {participants.me.name}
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
                <Avatar className="size-12 rounded-xl ring-1 ring-slate-200 dark:ring-slate-700 shrink-0">
                  <AvatarImage
                    src={
                      participants.partner.avatarUrl ||
                      `https://api.dicebear.com/7.x/avataaars/svg?seed=${participants.partner.name}`
                    }
                    className="object-cover"
                  />
                  <AvatarFallback className="bg-blue-600 text-white font-bold rounded-xl text-xs">
                    {participants.partner.name?.[0] || "P"}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-600 dark:text-emerald-400 block">
                    Student Partner
                  </span>
                  <p className="font-bold text-slate-900 dark:text-white text-sm break-words mt-0.5">
                    {participants.partner.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {participants.partner.headline}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {approvalNotice && (
          <p
            role="status"
            className="rounded-xl border bg-white p-4 text-sm dark:bg-slate-900"
          >
            {approvalNotice}
          </p>
        )}

        {step === 2 && (
          <Card className="border-slate-200/90 dark:border-slate-800 shadow-xs rounded-3xl bg-white dark:bg-slate-900">
            <CardHeader className="border-b border-slate-100 dark:border-slate-800 pb-4">
              <CardTitle className="text-slate-900 dark:text-white text-base font-bold">
                Session Plan
              </CardTitle>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Agree on how many sessions you plan to complete together. You can
                coordinate exact dates and times directly in Chat.
              </p>
              <Button type="button" variant="outline" className={secondaryButtonClass}
                onClick={() => navigate(getChatUrl())}>Open Chat</Button>
            </CardHeader>
            <CardContent className="pt-6 space-y-4">
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800 space-y-3">
                <div className="space-y-1">
                  <Label className="text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider block">
                    You Teach
                  </Label>
                  <span className="text-sm font-bold text-blue-600 dark:text-blue-400 block">
                    {agreement.skillA}
                  </span>
                </div>
                <div className="border-t border-slate-200/60 dark:border-slate-800 pt-3 space-y-1">
                  <Label className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider block">
                    You Learn
                  </Label>
                  <span className="text-sm font-bold text-emerald-800 dark:text-emerald-400 block">
                    {agreement.skillB}
                  </span>
                </div>
              </div>

              <div className="pt-2">
                <div className="space-y-1.5">
                  <Label
                    htmlFor="agreement-sessions"
                    className="text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider"
                  >
                    Total Sessions
                  </Label>
                  <div
                    role="group"
                    aria-label="Total session controls"
                    className="flex w-fit max-w-full items-center gap-2"
                  >
                    <Button
                      type="button"
                      variant="outline"
                      aria-label="Decrease total sessions"
                      disabled={isSubmitting || sessionCount <= 1}
                      onClick={() => stepSessions(-1)}
                      className="size-11 shrink-0 rounded-xl border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200"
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
                      className="h-11 w-16 rounded-xl border-slate-200 bg-white text-center text-sm tabular-nums text-slate-900 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      aria-label="Increase total sessions"
                      disabled={isSubmitting || sessionCount >= 30}
                      onClick={() => stepSessions(1)}
                      className="size-11 shrink-0 rounded-xl border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200"
                    >
                      <Plus className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                  <p
                    id="session-commitment"
                    aria-live="polite"
                    aria-atomic="true"
                    className="text-sm font-semibold text-slate-700 dark:text-slate-200"
                  >
                    {validSessionCount
                      ? `${sessionCount} ${sessionCount === 1 ? "session" : "sessions"} agreed`
                      : "Choose 1–30 sessions."}
                  </p>
                </div>
              </div>
              {swap.sessionProposedAt && <p role={proposalMismatch ? "status" : undefined} className="text-sm">
                {swap.sessionProposedById === swap.me?.id ? "Your saved proposal" : "Your partner’s proposal"}: {swap.sessions} sessions.
                {proposalMismatch && " Your draft uses a different session count."}
              </p>}
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" disabled={!validSessionCount || proposing || isSubmitting}
                  onClick={() => void proposeSessions()}>{proposing ? "Saving proposal…" : "Propose session count"}</Button>
                {proposalMismatch && <Button type="button" variant="ghost" onClick={() => {
                  dirtyPlan.current = false;
                  setAgreement(value => ({ ...value, sessions: String(swap.sessions), agreedToTerms: false }));
                }}>Use proposed count</Button>}
              </div>
              {swap.duration != null && (
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  These pending terms previously used fixed hours. Approving
                  this session plan replaces that requirement with sessions
                  coordinated through Chat and clears earlier approvals.
                </p>
              )}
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
            disabled={isSubmitting || proposing || (step === 3 && (!agreement.agreedToTerms || proposalMismatch))}
            className={`flex-[2] h-12 rounded-xl ${primaryButtonClass} font-bold text-xs shadow-md shadow-blue-600/20`}
          >
            {isSubmitting
              ? "Saving approval..."
              : step === 3
                ? "Sign Agreement"
                : "Continue"}
          </Button>
        </div>
        {step === 3 && proposalMismatch && (
          <p role="status" className="mt-2 text-sm">Return to Session Plan to use the current proposal or save your revised count.</p>
        )}
      </div>
    </div>
  );
}
