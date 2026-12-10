import { PersonalName } from "@/app/components/PersonalName";
import { useChatWorkspace } from "@/app/components/ChatWorkspaceContext";
import { ReportImageInput, submitReportImage, useReportImage } from "@/app/components/ReportImageInput";
import { RoutePageSkeleton } from "@/app/components/PageSkeleton";
import { KnoxiteLogo } from "@/app/components/KnoxiteLogo";
import { SessionHistoryLink } from "@/app/components/SessionHistoryLink";
import { bothConfirmed, confirmationsBySession, exchangeNoticeClass, ExchangeSummary, pendingAgreementMessage, type Confirmation } from "@/app/components/ExchangeSummary";
import { authenticatedFetch, api } from "@/app/lib/api";
import { useState, useRef } from "react";
import { useLiveSwap } from "@/app/lib/useLiveSwap";
import { useParams, useNavigate } from "react-router";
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
import { Card, CardContent, CardHeader } from "@/app/components/ui/card";
import { Progress } from "@/app/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/app/components/ui/dialog";
import { ArrowLeft, CheckCircle2, ChevronDown, Clock3, History } from "lucide-react";
import { API_BASE_URL } from "@/config";

const primaryButtonClass =
  "bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500";

const secondaryButtonClass =
  "border-blue-200 bg-blue-50/80 text-blue-700 hover:bg-blue-100 hover:text-blue-800 dark:border-blue-800/80 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60 dark:hover:text-blue-200";

export default function SwapDetailsPage() {
  const { swapId } = useParams();
  const navigate = useNavigate();
  const workspace = useChatWorkspace();
  const [error, setError] = useState("");
  const {
    swap,
    loading,
    error: syncError,
    refresh: fetchDetails,
  } = useLiveSwap(swapId);
  const [isUpdating, setIsUpdating] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [safety, setSafety] = useState(false);
  const [safetyDetails, setSafetyDetails] = useState("");
  const [safetyNotice, setSafetyNotice] = useState(false);
  const [safetyReportId, setSafetyReportId] = useState<string>();
  const evidence = useReportImage(cancelOpen && safety);
  const upload = async (reportId: string) => {
    if (!evidence.image || evidence.error || evidence.checking) return;
    const form = new FormData();
    form.set("evidence", evidence.image);
    await submitReportImage(`/reports/${encodeURIComponent(reportId)}/evidence`, form);
  };
  const finishCancellation = () => {
    setCancelOpen(false);
    setSafetyReportId(undefined);
    setSafetyDetails("");
    setError("");
    evidence.remove();
  };
  const cancelTriggerRef = useRef<HTMLButtonElement>(null);
  const confirmationTriggerRef = useRef<HTMLButtonElement>(null);
  const statusHeadingRef = useRef<HTMLHeadingElement>(null);
  const currentUser = swap?.me;

  const logSession = async () => {
    if (isUpdating || !swap || !currentUser || swap.confirmationEligibility?.eligible !== true) return;
    setIsUpdating(true);
    setError("");
    try {
      const token = localStorage.getItem("knoxite_token");
      const res = await authenticatedFetch(
        `${API_BASE_URL}/swaps/${swapId}/log-session`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "bypass-tunnel-reminder": "true",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            completedNow: true,
            sessionNumber:
              (swap.requesterId === currentUser.id
                ? swap.requesterSessions
                : swap.receiverSessions) + 1,
          }),
        },
      );
      if (res.ok) {
        setConfirmOpen(false);
        await fetchDetails(true, true);
      } else {
        const data = await res.json();
        setError(data.error || "Session confirmation failed.");
        await fetchDetails(true, true);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to confirm your session. Please retry.",
      );
    } finally {
      setIsUpdating(false);
    }
  };

  if (loading && !swap) {
    return <RoutePageSkeleton label="Loading exchange..." />;
  }

  if (!swap || !currentUser) {
    return (
      <div className="flex flex-col h-screen items-center justify-center gap-3 knoxite-surface px-4 text-center">
        <span
          role="alert"
          className="text-slate-900 dark:text-slate-100 font-bold text-sm"
        >
          {error || syncError || "Exchange details are unavailable."}
        </span>
        {!loading && (
          <Button
            variant="outline"
            className={secondaryButtonClass}
            onClick={() => void fetchDetails()}
          >
            Retry
          </Button>
        )}
      </div>
    );
  }

  // Bilateral Logic Assessment
  const isRequester = swap.requesterId === currentUser.id;
  const myName = currentUser.name || (isRequester ? swap.requester?.name : swap.receiver?.name);
  const partnerName = swap.partner?.name || (isRequester ? swap.receiver?.name : swap.requester?.name);
  const mySessions = isRequester
    ? swap.requesterSessions
    : swap.receiverSessions;
  const partnerSessions = isRequester
    ? swap.receiverSessions
    : swap.requesterSessions;
  const confirmations: Confirmation[] =
    swap.sessionConfirmations ?? [];
  const groupedConfirmations = confirmationsBySession(confirmations);
  const confirmationParticipants = [
    { id: currentUser.id, name: `${myName || "Student"} (You)`, color: "text-blue-600 dark:text-blue-300" },
    { id: isRequester ? swap.receiverId : swap.requesterId, name: partnerName || "Partner", color: "text-emerald-700 dark:text-emerald-400" },
  ];
  const mutualSessions = groupedConfirmations.filter(([, entries]) =>
    bothConfirmed(entries, swap.requesterId, swap.receiverId)).length;
  const isCompleted = swap.status === "COMPLETED";

  const iAmDone = mySessions >= swap.sessions;
  const partnerIsDone = partnerSessions >= swap.sessions;
  const readyToReview = swap.canReview === true;
  const ownReview = swap.reviewSummary?.myReview;

  const active = ["PENDING_AGREEMENT", "CONFIRMED"].includes(swap.status);
  const awaitingReviews = swap.status === "CONFIRMED" && swap.sessions > 0 && iAmDone && partnerIsDone;
  const ordinaryCancellation = active && !awaitingReviews;
  const statusTitle = isCompleted
    ? "Exchange completed"
    : swap.status === "CANCELLED"
      ? "Exchange cancelled"
      : swap.status === "PENDING_AGREEMENT"
        ? "Agreement awaiting approval"
        : swap.status !== "CONFIRMED"
          ? "Exchange is read-only"
          : ownReview
            ? "Your review submitted"
            : iAmDone && partnerIsDone
              ? "Both Students Confirmed Their Sessions"
              : iAmDone
                ? "Waiting for your partner's confirmations"
                : partnerIsDone ? "Waiting for you to confirm your sessions" : "Exchange in progress";
  const statusMessage = isCompleted
    ? "Both students have submitted their reviews. Your exchange and agreement remain available in history."
    : swap.status === "CANCELLED"
      ? "No further sessions or reviews can be added. Your exchange history is retained."
      : swap.status === "PENDING_AGREEMENT"
        ? pendingAgreementMessage(
          isRequester ? swap.requesterApprovedAt : swap.receiverApprovedAt,
          isRequester ? swap.receiverApprovedAt : swap.requesterApprovedAt,
          partnerName,
        )
        : swap.status !== "CONFIRMED"
          ? "View the saved agreement for this exchange. Contact an administrator if its status needs review."
          : ownReview
            ? swap.reviewSummary?.partnerSubmitted
              ? "Both reviews are recorded. Completion is awaiting confirmation."
              : "Your review is saved. Waiting for your partner’s review."
            : iAmDone && partnerIsDone
              ? swap.reviewSummary?.partnerSubmitted
                ? "Your partner submitted a review. Submit yours when you’re ready."
                : readyToReview ? "You can now rate your partner. Both reviews are required to complete the exchange."
                  : "All sessions are confirmed. Check your review status below."
              : iAmDone
                ? "You have confirmed all required sessions. Your partner still needs to confirm theirs."
                : "Confirm each session after completing it. Your partner must confirm independently.";

  return (
    <div className="knoxite-surface min-h-screen pb-12 text-slate-900 dark:text-slate-100 font-sans transition-colors duration-200">
      <div className="relative z-30 pt-4 px-4 sm:px-6">
        <header className="knoxite-student-header mx-auto w-full max-w-[800px]">
          <div className="flex min-w-0 items-center gap-2.5">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => navigate("/dashboard")}
              aria-label="Back to Dashboard"
              title="Back to Dashboard"
              className="size-9 shrink-0 rounded-xl text-blue-600 transition-colors hover:bg-blue-50 hover:text-blue-700 dark:text-blue-400 dark:hover:bg-slate-800"
            >
              <ArrowLeft className="size-5" />
            </Button>

            <div className="mx-0.5 hidden h-5 w-[1px] bg-slate-200 dark:bg-slate-800 min-[400px]:block" />

            <div
              onClick={() => navigate("/dashboard")}
              className="flex min-w-0 cursor-pointer items-center gap-2.5"
            >
              <KnoxiteLogo className="size-9" />
              <h1 className="truncate text-lg font-black tracking-tight text-slate-900 dark:text-white sm:text-xl">
                Swap Tracking
              </h1>
            </div>
          </div>

        </header>
      </div>

      <main className="mx-auto w-full max-w-[800px] space-y-4 px-4 pt-4 sm:px-6">
        {(error || syncError) && (
          <p
            role="alert"
            className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200"
          >
            {error || syncError}
          </p>
        )}

        <Card className="overflow-hidden rounded-3xl border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
          <CardContent className="space-y-3 p-4 sm:p-5">
            <ExchangeSummary swap={swap} showStatus />
            <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-3 dark:border-slate-700">
              {active && swap.partner?.id && <Button variant="outline" className={secondaryButtonClass}
                onClick={() => workspace?.openChat({ swapId: swap.id, partner: {
                  id: swap.partner.id, name: swap.partner.name || "Swap partner", avatarUrl: swap.partner.avatarUrl ?? null,
                } })}>Open Chat</Button>}
              <Button
                variant="outline"
                className={secondaryButtonClass}
                onClick={() => navigate(`/swap-agreement/${swap.id}`, {
                  state: { savedAgreement: swap.status !== "PENDING_AGREEMENT" },
                })}
              >
                {swap.status === "PENDING_AGREEMENT"
                  ? "Review Agreement"
                  : "View Agreement"}
              </Button>
              <SessionHistoryLink swapId={swap.id} />
            </div>
          </CardContent>
        </Card>

        <Card className="gap-3 rounded-3xl border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
          <CardHeader className="px-4 pt-4 sm:px-5 sm:pt-5">
            <h2 ref={statusHeadingRef} tabIndex={-1} className="text-lg font-bold">Session Progress</h2>
          </CardHeader>
          <CardContent className="space-y-3 px-4 sm:px-5">
            {(confirmations.length > 0 || swap.status === "CONFIRMED") && (
              <div className="space-y-2">
                <p className="text-sm"><strong className="mr-1 text-xl text-blue-800 dark:text-blue-200">{mutualSessions} of {swap.sessions}</strong> {swap.sessions === 1 ? "session" : "sessions"} confirmed by both students</p>
                <Progress aria-label="Sessions confirmed by both students"
                  value={swap.sessions > 0 ? (mutualSessions / swap.sessions) * 100 : 0}
                  className="h-2 bg-blue-100 dark:bg-slate-700 [&>div]:bg-blue-600 dark:[&>div]:bg-blue-400" />
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                {
                  title: "Your Confirmations",
                  count: mySessions,
                  name: myName,
                  mine: true,
                },
                {
                  title: "Partner Confirmations",
                  count: partnerSessions,
                  name: partnerName,
                  mine: false,
                },
              ].map(({ title, count, name, mine }) => (
                <section
                  key={title}
                  aria-label={title}
                  className={`min-w-0 space-y-1.5 rounded-xl border p-3 ${exchangeNoticeClass[mine ? "blue" : "green"]}`}
                >
                  <h3 className="text-sm font-semibold">{title}</h3>
                  <p className="break-words text-sm">
                    <PersonalName>{name}</PersonalName>
                  </p>
                  <p className="text-xl font-bold">
                    {count}
                    <span className="ml-1 text-sm font-medium text-slate-600 dark:text-slate-300">
                      / {swap.sessions}
                    </span>
                  </p>
                  <Progress
                    aria-label={title}
                    value={swap.sessions > 0 ? (count / swap.sessions) * 100 : 0}
                    className={mine ? "h-2 bg-blue-100 dark:bg-slate-700 [&>div]:bg-blue-600 dark:[&>div]:bg-blue-400" :
                      "h-2 bg-emerald-100 dark:bg-slate-700 [&>div]:bg-emerald-600 dark:[&>div]:bg-emerald-400"}
                  />
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {count >= swap.sessions
                      ? "All confirmations recorded"
                      : active
                        ? "Confirmations still pending"
                        : "Recorded confirmations at closure"}
                  </p>
                </section>
              ))}
            </div>

            <section
              role="status"
              className={`space-y-1 rounded-xl border p-3 ${exchangeNoticeClass[
                isCompleted || readyToReview ? "green" : !active ? "slate" : iAmDone && !partnerIsDone ? "amber" : "blue"
              ]}`}
            >
              <h3 className="font-semibold">
                {statusTitle}
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {statusMessage}
              </p>
            </section>

            <div className="flex flex-wrap gap-3">
              {swap.status === "PENDING_AGREEMENT" && (
                <Button
                  className={primaryButtonClass}
                  onClick={() => navigate(`/swap-agreement/${swap.id}`)}
                >
                  Review and Approve Agreement
                </Button>
              )}
              {swap.status === "CONFIRMED" &&
                swap.integrityVerified &&
                !iAmDone && (
                  <Button
                    ref={confirmationTriggerRef}
                    className={`min-h-11 w-full ${primaryButtonClass}`}
                    disabled={isUpdating || !!syncError || swap.confirmationEligibility?.eligible !== true}
                    onClick={() => {
                      setError("");
                      setConfirmOpen(true);
                    }}
                  >
                    {isUpdating
                      ? "Saving confirmation..."
                      : `Confirm Session ${mySessions + 1}`}
                  </Button>
                )}
              {readyToReview && (
                <Button
                  className={primaryButtonClass}
                  disabled={!!syncError}
                  onClick={() =>
                    navigate(
                      `/reputation?swapId=${swap.id}&partnerId=${swap.partner.id}`,
                    )
                  }
                >
                  Rate Your Swap Partner
                </Button>
              )}
              {ownReview && (
                <Button
                  variant="outline"
                  className={secondaryButtonClass}
                  onClick={() => navigate(`/reputation?swapId=${swap.id}`)}
                >
                  View Your Review
                </Button>
              )}
              {syncError && <Button variant="outline" className={secondaryButtonClass} onClick={() => void fetchDetails()}>Retry status check</Button>}
            </div>

            {swap.status === "CONFIRMED" && !iAmDone && swap.confirmationEligibility?.eligible !== true && <p className="text-sm text-slate-600 dark:text-slate-300">{swap.confirmationEligibility?.reason || "Waiting for the server to confirm session eligibility."}</p>}
            {groupedConfirmations.length > 0 && <details className="group rounded-xl border border-slate-200 dark:border-slate-700">
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold focus-visible:outline-2 [&::-webkit-details-marker]:hidden">
                <History className="size-4 text-blue-600 dark:text-blue-300" aria-hidden="true" />
                <span className="flex-1">Recorded confirmations ({confirmations.length})</span>
                <ChevronDown className="size-4 group-open:rotate-180" aria-hidden="true" />
              </summary>
              <div className="divide-y divide-slate-200 border-t border-slate-200 px-3 dark:divide-slate-700 dark:border-slate-700">
                {groupedConfirmations.map(([number, entries]) => (
                  <section key={number} aria-label={`Session ${number}`} className="space-y-2 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <h3 className="font-bold">Session {number}</h3>
                      {bothConfirmed(entries, swap.requesterId, swap.receiverId) ? (
                        <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">Session confirmed by both students</span>
                      ) : (
                        <span className="text-xs text-slate-600 dark:text-slate-300">One confirmation recorded</span>
                      )}
                    </div>
                    <ul className="space-y-2">
                      {confirmationParticipants.map(participant => {
                        const entry = entries.find(row => row.participantId === participant.id);
                        const confirmedAt = entry?.confirmedAt;
                        return <li key={participant.id} className="flex items-start gap-2 text-sm">
                          {entry ? (
                            <CheckCircle2 className={`mt-0.5 size-4 shrink-0 ${participant.color}`} aria-hidden="true" />
                          ) : (
                            <Clock3 className="mt-0.5 size-4 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                          )}
                          <div className="min-w-0">
                            <strong><PersonalName>{participant.name}</PersonalName></strong>
                            <p className="text-xs text-slate-600 dark:text-slate-300">
                              {confirmedAt && Number.isFinite(Date.parse(confirmedAt)) ? (
                                <>Confirmed <time dateTime={confirmedAt}>{new Date(confirmedAt).toLocaleString()}</time></>
                              ) : entry ? "Confirmation recorded; time unavailable" : "Confirmation pending"}
                            </p>
                          </div>
                        </li>;
                      })}
                    </ul>
                  </section>
                ))}
              </div>
            </details>}
          </CardContent>
        </Card>

        {active && (
          <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-50/80 p-4 dark:bg-slate-800/50">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {awaitingReviews ? "You can still report a safety concern confidentially."
                : "Need to end this exchange? You can cancel or confidentially report a safety concern."}
            </p>
            <Button
              variant="outline"
              disabled={isUpdating || !!syncError}
              className="border-red-200 text-red-700 dark:border-red-800 dark:text-red-300"
              ref={cancelTriggerRef}
              onClick={() => {
                setError("");
                setSafety(awaitingReviews);
                setSafetyDetails("");
                setSafetyReportId(undefined);
                evidence.remove();
                setCancelOpen(true);
              }}
            >
              {awaitingReviews ? "Report a safety concern" : "Cancel Exchange"}
            </Button>
          </section>
        )}
        {safetyNotice && <p role="status" className="mt-4 text-sm">Exchange cancelled. Your private report was sent for administrator review.</p>}
      </main>

      <AlertDialog
        open={cancelOpen && (ordinaryCancellation || safety || !!safetyReportId)}
        onOpenChange={(open) => {
          if (!isUpdating && !safetyReportId) setCancelOpen(open);
        }}
      >
        <AlertDialogContent
          className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            (cancelTriggerRef.current ?? statusHeadingRef.current)?.focus();
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{safetyReportId ? "Exchange cancelled" : awaitingReviews ? "Report a safety concern" : "Cancel this exchange?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {safetyReportId ? "Your confidential report was saved. You can retry the image upload or finish without it." :
                <>Your exchange with {swap.partner?.name ? <PersonalName>{swap.partner.name}</PersonalName> : "your partner"} will end. Its agreement, sessions and reviews will remain in your history.</>}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {error && (
            <p role="alert" className="text-sm text-red-700 dark:text-red-300">
              {error}
            </p>
          )}
          {!safetyReportId && ordinaryCancellation && <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={safety} disabled={isUpdating} onChange={event => setSafety(event.target.checked)} />
            <span>Cancel for safety and send a confidential report</span>
          </label>}
          {safety && !safetyReportId && <label className="space-y-2 text-sm">
            <span className="block">What happened? (optional)</span>
            <textarea className="min-h-20 w-full rounded-lg border border-slate-300 bg-transparent p-2 dark:border-slate-700"
              maxLength={4000} value={safetyDetails} disabled={isUpdating} onChange={event => setSafetyDetails(event.target.value)} />
            <span className="block text-xs text-slate-600 dark:text-slate-300">Your partner sees the cancellation. The report details go to administrators. This exchange is excluded from both completion rates while they review it.</span>
          </label>}
          {safety && evidence.available && <ReportImageInput selection={evidence} disabled={isUpdating} />}
          {safetyReportId && isUpdating && <p role="status" className="text-sm">Uploading image...</p>}
          <AlertDialogFooter>
            {safetyReportId ? <>
              <Button type="button" variant="outline" disabled={isUpdating} onClick={finishCancellation}>Finish Without Image</Button>
              <Button type="button" disabled={isUpdating || !evidence.image || !!evidence.error || evidence.checking}
                onClick={async () => {
                  setIsUpdating(true);
                  setError("");
                  try { await upload(safetyReportId); finishCancellation(); }
                  catch (failure) { setError(failure instanceof Error ? failure.message : "Image upload failed."); }
                  finally { setIsUpdating(false); }
                }}>Retry Image Upload</Button>
            </> : <>
            <AlertDialogCancel disabled={isUpdating}>
              Keep Exchange
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 text-white hover:bg-red-700"
              disabled={isUpdating || !!syncError || !active || (!safety && !ordinaryCancellation)}
              onClick={async (event) => {
                event.preventDefault();
                if (isUpdating || syncError || !active || (!safety && !ordinaryCancellation)) return;
                setIsUpdating(true);
                setError("");
                try {
                  if (safety) {
                    const result = await api<{ reportId: string }>(`/swaps/${swap.id}/safety-cancellation`, {
                      method: "POST", body: JSON.stringify({ description: safetyDetails }),
                    });
                    setSafetyNotice(true);
                    if (evidence.available && evidence.image && !evidence.error && !evidence.checking) {
                      setSafetyReportId(result.reportId);
                      void fetchDetails(true, true);
                      await upload(result.reportId);
                    }
                  } else {
                    await api(`/swaps/cancel/swap/${swap.id}`, { method: "DELETE" });
                  }
                  finishCancellation();
                  await fetchDetails(true, true);
                } catch (e) {
                  setError(
                    e instanceof Error
                      ? e.message
                      : "Unable to cancel this exchange.",
                  );
                } finally {
                  setIsUpdating(false);
                }
              }}
            >
              {isUpdating ? "Cancelling..." : safety ? (evidence.checking || evidence.error ? "Cancel and Report Without Image" : "Cancel and Report") : "Cancel Exchange"}
            </AlertDialogAction></>}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog
        open={confirmOpen}
        onOpenChange={(open) => {
          if (!isUpdating) setConfirmOpen(open);
        }}
      >
        <DialogContent
          onCloseAutoFocus={event => {
            event.preventDefault();
            const trigger = confirmationTriggerRef.current;
            (trigger && !trigger.disabled ? trigger : statusHeadingRef.current)?.focus();
          }}
          className="max-w-[90vw] sm:max-w-md rounded-3xl border-slate-200 bg-white p-6 text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
        >
          <DialogHeader className="items-center text-center space-y-2">
            <div className="size-12 rounded-2xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800/60 flex items-center justify-center text-blue-600 dark:text-blue-400">
              <CheckCircle2 className="size-6" />
            </div>
            <DialogTitle className="text-lg font-black text-slate-900 dark:text-white">
              Confirm Session {mySessions + 1}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Confirm that you have completed Session {mySessions + 1} with{" "}
              <span className="font-semibold text-slate-900 dark:text-white">
                {swap.partner?.name ? <PersonalName>{swap.partner?.name}</PersonalName> : "your partner"}
              </span>
              . Your partner must confirm separately.
            </DialogDescription>
          </DialogHeader>

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-center text-xs text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300"
            >
              {error}
            </p>
          )}

          <DialogFooter className="flex-col sm:flex-row gap-2.5 pt-2">
            <Button
              type="button"
              variant="outline"
              className="flex-1 h-11 rounded-xl border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              disabled={isUpdating}
              onClick={() => setConfirmOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              className={`flex-1 h-11 rounded-xl ${primaryButtonClass} text-xs font-bold shadow-sm shadow-blue-600/20`}
              disabled={isUpdating || !!syncError || swap.confirmationEligibility?.eligible !== true}
              onClick={() => void logSession()}
            >
              {isUpdating ? "Saving..." : "Confirm Session"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
