import { schedulableSessionNumbers } from "@/app/lib/sessionScheduling";
import { ExchangeSummary } from "@/app/components/ExchangeSummary";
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
import { ArrowLeft, CheckCircle2, MessageSquare } from "lucide-react";
import { API_BASE_URL } from "@/config";

const primaryButtonClass =
  "bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500";

const secondaryButtonClass =
  "border-blue-200 bg-blue-50/80 text-blue-700 hover:bg-blue-100 hover:text-blue-800 dark:border-blue-800/80 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60 dark:hover:text-blue-200";

export default function SwapDetailsPage() {
  const { swapId } = useParams();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const {
    swap,
    loading,
    error: syncError,
    refresh: fetchDetails,
  } = useLiveSwap(swapId);
  const [isUpdating, setIsUpdating] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [reportEarlier, setReportEarlier] = useState(false);
  const [completedAt, setCompletedAt] = useState("");
  const [cancelOpen, setCancelOpen] = useState(false);
  const cancelTriggerRef = useRef<HTMLButtonElement>(null);
  const currentUser = swap?.me;

  const logSession = async () => {
    if (isUpdating || !swap || !currentUser || swap.confirmationEligibility?.eligible !== true) return;
    if (reportEarlier && (!completedAt || !Number.isFinite(Date.parse(completedAt)))) {
      setError("Enter the actual session completion date and time."); return;
    }
    if (reportEarlier && Date.parse(completedAt) > Date.now()) {
      setError("Enter a valid actual completion time, not a future time."); return;
    }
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
            ...(reportEarlier ? { completedAt: new Date(completedAt).toISOString() } : { completedNow: true }),
            sessionNumber:
              (swap.requesterId === currentUser.id
                ? swap.requesterSessions
                : swap.receiverSessions) + 1,
          }),
        },
      );
      if (res.ok) {
        setConfirmOpen(false);
        await fetchDetails();
      } else {
        const data = await res.json();
        setError(data.error || "Session confirmation failed.");
        await fetchDetails();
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
    return <SwapDetailsSkeleton />;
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
            Refresh
          </Button>
        )}
      </div>
    );
  }

  // Bilateral Logic Assessment
  const isRequester = swap.requesterId === currentUser.id;
  const mySessions = isRequester
    ? swap.requesterSessions
    : swap.receiverSessions;
  const partnerSessions = isRequester
    ? swap.receiverSessions
    : swap.requesterSessions;
  const isCompleted = swap.status === "COMPLETED";

  const iAmDone = mySessions >= swap.sessions;
  const partnerIsDone = partnerSessions >= swap.sessions;
  const readyToReview = swap.canReview === true;
  const ownReview = swap.reviewSummary?.myReview;

  const active = ["PENDING_AGREEMENT", "CONFIRMED"].includes(swap.status);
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
                : "Exchange in progress";
  const statusMessage = isCompleted
    ? "Both students have submitted their reviews. Your exchange and agreement remain available in history."
    : swap.status === "CANCELLED"
      ? "No further sessions or reviews can be added. Your exchange history is retained."
      : swap.status === "PENDING_AGREEMENT"
        ? "Both students must approve the same agreement before sessions begin."
        : swap.status !== "CONFIRMED"
          ? "View the saved agreement for this exchange. Contact an administrator if its status needs review."
          : ownReview
            ? "Your review is saved. The exchange completes after both reviews are recorded."
            : iAmDone && partnerIsDone
              ? "You can now rate your partner. The exchange completes after both reviews are recorded."
              : iAmDone
                ? "You have confirmed all required sessions. Your partner still needs to confirm theirs."
                : "Confirm each session after participating. Your partner records their own confirmations separately.";

  return (
    <div className="knoxite-surface min-h-screen pb-12 text-slate-900 dark:text-slate-100 font-sans transition-colors duration-200">
      <div className="sticky top-4 z-30 px-4 sm:px-6">
        <header className="mx-auto flex w-full max-w-[800px] items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white/85 px-4 py-3.5 shadow-xs backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/85 sm:px-5">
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
              <div className="hidden size-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-lg font-black text-white shadow-md shadow-blue-600/25 min-[400px]:flex">
                K
              </div>
              <h1 className="truncate text-lg font-black tracking-tight text-slate-900 dark:text-white sm:text-xl">
                Swap Tracking
              </h1>
            </div>
          </div>

          {active && (
            <Button
              variant="outline"
              size="sm"
              aria-label="Message"
              className={`h-9 shrink-0 rounded-xl px-2.5 text-xs font-bold min-[400px]:px-3.5 ${secondaryButtonClass}`}
              onClick={() =>
                navigate(`/chat?partnerId=${swap.partner.id}&swapId=${swap.id}`)
              }
            >
              <MessageSquare className="size-4 min-[400px]:mr-1.5" />
              <span className="hidden min-[400px]:inline">Message</span>
            </Button>
          )}
        </header>
      </div>

      <main className="mx-auto w-full max-w-[800px] space-y-5 px-4 pt-8 sm:px-6">
        {(error || syncError) && (
          <p
            role="alert"
            className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200"
          >
            {error || syncError}
          </p>
        )}

        <Card className="overflow-hidden rounded-3xl border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
          <CardContent className="space-y-6 p-5 sm:p-6">
            <ExchangeSummary swap={swap} />
            <div className="flex flex-wrap gap-3 border-t border-slate-200 pt-4 dark:border-slate-700">
              <Button
                variant="outline"
                className={secondaryButtonClass}
                onClick={() => navigate(`/swap-agreement/${swap.id}`)}
              >
                {swap.status === "PENDING_AGREEMENT"
                  ? "Review Agreement"
                  : "View Agreement"}
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
          <CardHeader className="pb-4">
            <h2 className="text-lg font-bold">Session confirmations</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Each student records their own confirmations. These counts are
              separate from student ratings.
            </p>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                {
                  title: "Your Confirmations",
                  count: mySessions,
                  name: currentUser.name,
                },
                {
                  title: "Partner Confirmations",
                  count: partnerSessions,
                  name: swap.partner?.name,
                },
              ].map(({ title, count, name }) => (
                <section
                  key={title}
                  aria-label={title}
                  className="min-w-0 space-y-3 rounded-2xl bg-slate-50 p-4 dark:bg-slate-800/70"
                >
                  <h3 className="text-sm font-semibold">{title}</h3>
                  <p className="min-h-10 break-words text-sm text-slate-600 dark:text-slate-300">
                    {name}
                  </p>
                  <p className="text-2xl font-bold text-blue-800 dark:text-blue-200">
                    {count}
                    <span className="ml-1 text-sm font-medium text-slate-600 dark:text-slate-300">
                      / {swap.sessions}
                    </span>
                  </p>
                  <Progress
                    aria-label={title}
                    value={swap.sessions > 0 ? (count / swap.sessions) * 100 : 0}
                    className="h-2 bg-blue-100 dark:bg-slate-700 [&>div]:bg-blue-600 dark:[&>div]:bg-blue-400"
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
              className="space-y-2 rounded-2xl bg-slate-50 p-4 text-slate-900 dark:bg-slate-800/70 dark:text-slate-100"
            >
              <h3 className="font-semibold text-blue-800 dark:text-blue-300">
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
                    className={primaryButtonClass}
                    disabled={isUpdating || !!syncError || swap.confirmationEligibility?.eligible !== true}
                    onClick={() => {
                      setError("");
                      setReportEarlier(false);
                      setCompletedAt("");
                      setConfirmOpen(true);
                    }}
                  >
                    {isUpdating
                      ? "Saving confirmation..."
                      : `Confirm Session ${mySessions + 1}`}
                  </Button>
                )}
              {swap.status === "CONFIRMED" && swap.integrityVerified && <Button variant="outline" className={secondaryButtonClass} onClick={() => navigate(`/calendar?swapId=${swap.id}`)}>{schedulableSessionNumbers(swap).length ? "Schedule Sessions" : "View Sessions"}</Button>}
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
              <Button
                variant="outline"
                className={secondaryButtonClass}
                onClick={() => void fetchDetails()}
              >
                Refresh status
              </Button>
            </div>

            {swap.status === "CONFIRMED" && !iAmDone && <p className="text-sm text-slate-600 dark:text-slate-300">{swap.confirmationEligibility?.reason || "Refresh status to check confirmation eligibility."}</p>}
            {swap.sessionConfirmations?.length > 0 && (
              <section
                aria-label="Session confirmation history"
                className="space-y-2 border-t border-slate-200 pt-4 dark:border-slate-700"
              >
                <h3 className="font-semibold">Recorded participation</h3>
                {swap.sessionConfirmations.map((entry: any, index: number) => (
                  <p
                    key={`${entry.participantId}-${entry.sessionNumber}-${index}`}
                    className="text-sm text-slate-600 dark:text-slate-300"
                  >
                    Session {entry.sessionNumber} ·{" "}
                    {entry.participantId === currentUser.id
                      ? "You"
                      : "Your partner"}{" "}
                    ·{" "}
                    {entry.actualCompletedAt &&
                    Number.isFinite(Date.parse(entry.actualCompletedAt))
                      ? `Completed ${new Date(entry.actualCompletedAt).toLocaleString()}`
                      : "Historical confirmation; actual completion time was not recorded"}
                  </p>
                ))}
              </section>
            )}
          </CardContent>
        </Card>

        {active && (
          <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-50/80 p-4 dark:bg-slate-800/50">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Need to end this exchange? Its history will be kept.
            </p>
            <Button
              variant="outline"
              disabled={isUpdating || !!syncError}
              className="border-red-200 text-red-700 dark:border-red-800 dark:text-red-300"
              ref={cancelTriggerRef}
              onClick={() => {
                setError("");
                setCancelOpen(true);
              }}
            >
              Cancel Exchange
            </Button>
          </section>
        )}
      </main>

      <AlertDialog
        open={cancelOpen}
        onOpenChange={(open) => {
          if (!isUpdating) setCancelOpen(open);
        }}
      >
        <AlertDialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            cancelTriggerRef.current?.focus();
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this exchange?</AlertDialogTitle>
            <AlertDialogDescription>
              Your exchange with {swap.partner?.name || "your partner"} will
              end. Its agreement, sessions and reviews will remain in your
              history.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {error && (
            <p role="alert" className="text-sm text-red-700 dark:text-red-300">
              {error}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isUpdating}>
              Keep Exchange
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 text-white hover:bg-red-700"
              disabled={isUpdating || !!syncError || !active}
              onClick={async (event) => {
                event.preventDefault();
                if (isUpdating || syncError || !active) return;
                setIsUpdating(true);
                setError("");
                try {
                  await api(`/swaps/cancel/swap/${swap.id}`, {
                    method: "DELETE",
                  });
                  setCancelOpen(false);
                  await fetchDetails();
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
              {isUpdating ? "Cancelling..." : "Cancel Exchange"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog
        open={confirmOpen}
        onOpenChange={(open) => {
          if (!isUpdating) setConfirmOpen(open);
        }}
      >
        <DialogContent className="max-w-[90vw] sm:max-w-md rounded-3xl border-slate-200 bg-white p-6 text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
          <DialogHeader className="items-center text-center space-y-2">
            <div className="size-12 rounded-2xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800/60 flex items-center justify-center text-blue-600 dark:text-blue-400">
              <CheckCircle2 className="size-6" />
            </div>
            <DialogTitle className="text-lg font-black text-slate-900 dark:text-white">
              Confirm Session {mySessions + 1}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Confirm that you completed Session {mySessions + 1} with{" "}
              <span className="font-semibold text-slate-900 dark:text-white">
                {swap.partner?.name || "your partner"}
              </span>
              . By default you declare this session completed now. The server records the time of your declaration; this does not independently prove participation. Your partner confirms separately.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" checked={reportEarlier} onChange={e => setReportEarlier(e.target.checked)} />Report an earlier completion time</label>
            {reportEarlier && <div className="grid gap-1"><label htmlFor="actual-completed-at">Actual completion time</label><input id="actual-completed-at" aria-describedby="actual-completed-at-help" type="datetime-local" value={completedAt} onChange={e => setCompletedAt(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white p-2 dark:border-slate-700 dark:bg-slate-900" /><p id="actual-completed-at-help" className="text-xs text-slate-600 dark:text-slate-300">Use your local time. Your reported completion time is separate from the server submission time.</p></div>}
          </div>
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
              disabled={isUpdating || !!syncError || swap.confirmationEligibility?.eligible !== true || (reportEarlier && !completedAt)}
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

function SwapDetailsSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading exchange..."
      className="knoxite-surface min-h-screen pb-8 animate-pulse"
    >
      <div className="px-4 pt-4 sm:px-6">
        <div className="mx-auto flex w-full max-w-[800px] items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white/85 px-4 py-3.5 dark:border-slate-800 dark:bg-slate-900/85 sm:px-5">
          <div className="flex items-center gap-2.5">
            <div className="size-9 rounded-xl bg-slate-200/80 dark:bg-slate-800" />
            <div className="h-5 w-[1px] bg-slate-200 dark:bg-slate-800" />
            <div className="size-9 rounded-xl bg-blue-600/30" />
            <div className="h-6 w-36 rounded-lg bg-slate-200/80 dark:bg-slate-800" />
          </div>
          <div className="h-9 w-24 rounded-xl bg-slate-200/80 dark:bg-slate-800" />
        </div>
      </div>

      <div className="mx-auto w-full max-w-[800px] space-y-5 px-4 pt-8 sm:px-6">
        <div className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-700 dark:bg-slate-900 space-y-4">
          <div className="space-y-2">
            <div className="h-3 w-28 rounded bg-slate-200/70 dark:bg-slate-800" />
            <div className="h-6 w-48 rounded bg-slate-200/80 dark:bg-slate-800" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="h-20 rounded-2xl bg-slate-100 dark:bg-slate-800/70" />
            <div className="h-20 rounded-2xl bg-slate-100 dark:bg-slate-800/70" />
          </div>
          <div className="h-16 rounded-2xl bg-slate-100 dark:bg-slate-800/70" />
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-700 dark:bg-slate-900 space-y-4">
          <div className="h-5 w-44 rounded bg-slate-200/80 dark:bg-slate-800" />
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="h-32 rounded-2xl bg-slate-100 dark:bg-slate-800/70" />
            <div className="h-32 rounded-2xl bg-slate-100 dark:bg-slate-800/70" />
          </div>
        </div>
      </div>
    </div>
  );
}
