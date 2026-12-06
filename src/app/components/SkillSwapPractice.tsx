import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState, type ReactNode } from "react";
import { CheckCircle2, Clock3, LockKeyhole, Minus, Plus, Send } from "lucide-react";
import { Navigate, useLocation, useNavigate } from "react-router";
import { advancePractice, canAdvancePractice, initialPractice, practiceGuidance, practiceSteps } from "@/app/lib/practiceExchange";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./ui/dialog";
import { Textarea } from "./ui/textarea";
import { Progress } from "./ui/progress";
import { KnoxiteLogo } from "./KnoxiteLogo";
import { useVerifiedUser } from "./AuthGuard";
import { MatchCard, type PeerMatch } from "./MatchCard";
import { ExchangePartner, ExchangeSkills, exchangeNoticeClass, sessionLabel } from "./ExchangeSummary";
import { SwapRequestDialog } from "./SwapRequestDialog";
import { ChatBubble } from "./ChatBubble";
import { ReviewStars } from "./ReviewStars";

const primary = "bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500";
const surface = "rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900";
const spotlight = "rounded-2xl ring-2 ring-blue-500/60 ring-offset-2 ring-offset-slate-50 dark:ring-blue-400/70 dark:ring-offset-slate-950";
const practiceNotice = "Practice exchange. No real student records are affected.";
const teach = "Presentation Design";
const learn = "Spreadsheet Basics";
const mika: PeerMatch = {
  id: "practice-mika", name: "Mika Santos", avatarUrl: null, matchScore: null, matchDetails: null, isReciprocal: true,
  offeredSkills: [{ id: "practice-spreadsheet", name: learn, tier: "NOT_ASSESSED" }],
  wantedSkills: [{ id: "practice-presentation", name: teach }],
  matchingOfferedSkills: [{ id: "practice-spreadsheet", name: learn }],
  matchingWantedSkills: [{ id: "practice-presentation", name: teach }],
};
const screens = ["KnoxHub", "Swap Requests", "Notifications", "Skill Swap Agreement", "Chat", "Session Plan", "Swap Tracking", "Peer Evaluation"];

function PracticeNotice({ tone = "blue", children }: {
  tone?: keyof typeof exchangeNoticeClass; children: ReactNode;
}) {
  return <div role="status" className={`rounded-xl border px-3 py-2.5 text-sm ${exchangeNoticeClass[tone]}`}>{children}</div>;
}

function ConfirmationProgress({ title, total, count, tone }: {
  title: string; total: number; count: number; tone: "blue" | "green";
}) {
  return <section aria-label={title} className={`space-y-2 rounded-xl border p-3 ${exchangeNoticeClass[tone]}`}>
    <h3 className="font-semibold">{title}</h3>
    <p className="font-semibold">{count}/{total}</p>
    <Progress aria-label={title} value={100 * count / total} className={tone === "green" ? "[&>div]:bg-emerald-500" : "[&>div]:bg-blue-600"} />
  </section>;
}

export function SkillSwapPractice() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const student = useVerifiedUser();
  const exiting = useRef(false);
  const onExit = useCallback(() => {
    if (exiting.current) return;
    exiting.current = true;
    navigate(-1);
  }, [navigate]);

  if (!student || state?.studentId !== student.id) return <Navigate to="/dashboard" replace />;
  return <PracticeWorkspace onExit={onExit} />;
}

function PracticeWorkspace({ onExit }: { onExit: () => void }) {
  const [state, dispatch] = useReducer(advancePractice, initialPractice);
  const [profileOpen, setProfileOpen] = useState(false);
  const workspace = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const profileTrigger = useRef<HTMLElement | null>(null);
  const { step, sessions, confirmed, conducted, approval, request, review } = state;
  const complete = review === "complete" && step === practiceSteps.length - 1;
  const requestOpen = step === 1 && request === "draft";
  const canAdvance = canAdvancePractice(state);
  const phase = `${step}:${request}:${approval}:${!!state.sentMessage}:${conducted}:${confirmed}:${state.ownConfirmation}:${review}`;
  const previousStep = useRef<number>();

  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented && !requestOpen && !profileOpen) {
        event.preventDefault();
        onExit();
      }
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [onExit, profileOpen, requestOpen]);

  useLayoutEffect(() => {
    const moved = previousStep.current !== step;
    previousStep.current = step;
    if (requestOpen || profileOpen) return;
    if (moved) {
      heading.current?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: "instant" });
    } else if (document.activeElement === document.body) {
      const target = workspace.current?.querySelector<HTMLElement>("[data-practice-focus]:not(:disabled)");
      (target ?? heading.current)?.focus();
    }
  }, [step, phase, profileOpen, requestOpen]);

  const action = (label: string, type: "accept-request" | "approve" | "partner-approve" | "conduct" |
    "confirm" | "partner-confirm" | "partner-review" | "next", disabled = false) => (
    <Button type="button" data-practice-focus className={`min-h-11 whitespace-normal ${primary}`}
      onClick={() => dispatch({ type })} disabled={disabled}>{label}</Button>
  );
  const skills = (past = false) => <ExchangeSkills teach={teach} learn={learn} past={past} />;
  const pageTitle = complete ? "Practice exchange complete" : step === 2 && request !== "accepted"
    ? "Wait for a response" : practiceSteps[step];
  let activity: ReactNode;

  switch (step) {
    case 0:
      activity = <MatchCard peer={{ ...mika, hasActiveSwap: request === "pending" || request === "accepted" }}
        initiallyExpanded onRequest={() => dispatch({ type: "choose" })} onViewProfile={() => {
          profileTrigger.current = document.activeElement as HTMLElement | null;
          setProfileOpen(true);
        }} />;
      break;
    case 1:
      activity = <div className="space-y-3">
        <ExchangePartner person={mika} label="Request recipient" />
        {skills()}
        {requestOpen ? <p className="text-sm text-slate-600 dark:text-slate-300">Review the skills and introductory note in the request dialog.</p>
          : <PracticeNotice tone={request === "accepted" ? "green" : "blue"}>
            {request === "accepted" ? "Mika accepted your practice request." : "Practice request sent. Waiting for Mika to respond."}
          </PracticeNotice>}
        {!requestOpen && state.note && <p className="whitespace-pre-wrap break-words rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/60">{state.note}</p>}
      </div>;
      break;
    case 2:
      activity = <div className="space-y-3">
        <ExchangePartner person={mika} label="Swap request recipient" />
        {skills()}
        {request === "accepted" ? <>
          <PracticeNotice tone="green">
            <p>Mika accepted your request. You can now review your skill swap agreement.</p>
          </PracticeNotice>
          {action("Review Agreement", "next")}
        </> : <>
          <PracticeNotice>Waiting for Mika to accept the practice request.</PracticeNotice>
          {action("Simulate Mika accepting", "accept-request")}
        </>}
      </div>;
      break;
    case 3:
      activity = <div className="space-y-4">
        <ExchangePartner person={mika} />
        {skills()}
        <div className="rounded-xl bg-blue-50 p-3 text-sm text-blue-950 dark:bg-blue-950/50 dark:text-blue-100">
          <p className="font-semibold">{approval === "active" ? "Agreed sessions" : "Proposed sessions"}</p>
          <p className="text-lg font-bold">{sessionLabel(sessions)}</p>
        </div>
        {approval === "draft" ? <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div><p className="font-semibold" id="practice-session-count">Total sessions</p>
              <p className="text-xs text-slate-600 dark:text-slate-300">Choose one to three for this practice.</p></div>
            <div role="group" aria-labelledby="practice-session-count" className="flex items-center gap-1 rounded-xl bg-slate-50 p-1 dark:bg-slate-800">
              <Button type="button" variant="outline" size="icon" aria-label="Decrease practice sessions" disabled={sessions <= 1}
                onClick={() => dispatch({ type: "sessions", value: sessions - 1 })}><Minus aria-hidden="true" /></Button>
              <output aria-label="Practice session count" className="w-10 text-center font-semibold tabular-nums">{sessions}</output>
              <Button type="button" variant="outline" size="icon" aria-label="Increase practice sessions" disabled={sessions >= 3}
                onClick={() => dispatch({ type: "sessions", value: sessions + 1 })}><Plus aria-hidden="true" /></Button>
            </div>
          </div>
          <div className="space-y-2 rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/60">
            <p className="font-semibold">Exchange commitments</p>
            <p>Attend the sessions you arrange, prepare to teach, and give each other time to practice.</p>
            <label className="flex items-start gap-2">
              <input type="checkbox" className="mt-1 size-4 accent-blue-600" checked={state.termsAccepted}
                onChange={event => dispatch({ type: "terms", checked: event.target.checked })} />
              I agree to these practice terms.
            </label>
          </div>
          {action("Approve Practice Agreement", "approve", !state.termsAccepted)}
        </> : <>
          <div className="space-y-2 rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/60">
            <dl className="grid grid-cols-[1fr_auto] gap-2">
              <dt>Your approval</dt><dd className="font-semibold">Approved</dd>
              <dt>Mika’s approval</dt><dd>{approval === "active" ? "Approved" : "Pending"}</dd>
            </dl>
            <Progress aria-label="Practice approvals recorded" aria-valuetext={`${approval === "active" ? 2 : 1} of 2 approvals recorded`}
              value={approval === "active" ? 100 : 50} className="[&>div]:bg-blue-600" />
          </div>
          {approval === "active" ? <PracticeNotice tone="green">Both students approved the same terms. Your practice exchange is active.</PracticeNotice> : <>
            <PracticeNotice>
              <p className="flex items-center gap-2 font-semibold"><Clock3 className="size-4" aria-hidden="true" />Awaiting Partner Approval</p>
              <p>Your practice approval is saved. Waiting for Mika to approve the terms.</p>
            </PracticeNotice>
            <div className="flex flex-wrap items-center gap-2">
              {action("Simulate Mika approving", "partner-approve")}
              <Button type="button" variant="ghost" onClick={() => dispatch({ type: "revise" })}>Revise practice terms</Button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">Revising terms clears earlier approvals. Both students then approve the revised terms.</p>
          </>}
        </>}
      </div>;
      break;
    case 4:
      activity = <div className="space-y-3">
        <div className="border-b border-slate-200 pb-3 dark:border-slate-800">
          <ExchangePartner person={mika} label={`${teach} ↔ ${learn}`} />
        </div>
        <div aria-label="Practice conversation" role="region" className="min-h-28 space-y-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-950/55">
          {state.sentMessage ? <>
            <ChatBubble own meta="Sent in practice">{state.sentMessage}</ChatBubble>
            <ChatBubble own={false} meta="Mika"><span role="status">Tuesday works. I’ll bring a sample spreadsheet so we can practice together.</span></ChatBubble>
          </> : <p className="pt-6 text-center text-sm text-slate-600 dark:text-slate-300">Start your practice conversation.</p>}
        </div>
        {review === "complete" ? <p className="flex items-center gap-2 rounded-xl bg-slate-100 p-3 text-sm dark:bg-slate-800">
          <LockKeyhole className="size-4" aria-hidden="true" />Conversation closed
        </p> : <form onSubmit={event => { event.preventDefault(); dispatch({ type: "send-message" }); }} className="flex items-end gap-2">
          <Textarea aria-label="Practice message" rows={2} maxLength={4000} value={state.messageDraft}
            disabled={!!state.sentMessage} placeholder={state.sentMessage ? "Practice message sent" : "Type a practice message…"}
            onChange={event => dispatch({ type: "message", text: event.target.value })} />
          <Button type="submit" size="icon" aria-label="Send Practice Message"
            disabled={!!state.sentMessage || !state.messageDraft.trim()} className={`size-11 shrink-0 ${primary}`}>
            <Send className="size-4" aria-hidden="true" />
          </Button>
        </form>}
        <p className="text-xs text-slate-600 dark:text-slate-300">Chat is available to exchange partners, including for permitted agreement negotiation. Past exchanges are read-only.</p>
      </div>;
      break;
    case 5:
      activity = <div className="space-y-4">
        {skills()}
        <ol className="list-decimal space-y-2 pl-5 text-sm">
          <li>Teach <strong>{teach}</strong>. Demonstrate a technique, then give Mika time to try it.</li>
          <li>Learn <strong>{learn}</strong>. Ask questions and practice with Mika’s feedback.</li>
        </ol>
        <p className="text-sm text-slate-700 dark:text-slate-300">Knoxite helps you plan. Meet at the agreed time and give each other time to teach and practice before confirming a session.</p>
        {conducted > 0 ? <PracticeNotice tone="green">The first fictional session is complete. Continue to record both students’ confirmations.</PracticeNotice>
          : action("Simulate a completed session", "conduct")}
      </div>;
      break;
    case 6:
      activity = <div className="space-y-4">
        <div>
          <h2 className="text-lg font-bold">Session Progress</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">Agreed sessions: {sessionLabel(sessions)}</p>
        </div>
        <p role="status" className="text-lg font-bold text-blue-700 dark:text-blue-300">
          {confirmed} of {sessions} {sessions === 1 ? "session" : "sessions"} confirmed by both students
        </p>
        <Progress aria-label="Sessions confirmed by both students" value={100 * confirmed / sessions} className="[&>div]:bg-blue-600" />
        <div className="grid gap-2 min-[400px]:grid-cols-2">
          <ConfirmationProgress title="Your confirmations" total={sessions} count={confirmed + Number(state.ownConfirmation)} tone="blue" />
          <ConfirmationProgress title="Mika’s confirmations" total={sessions} count={confirmed} tone="green" />
        </div>
        {confirmed === sessions ? <PracticeNotice tone="green">All sessions confirmed. You can now review the practice exchange.</PracticeNotice>
          : state.ownConfirmation ? <>
            <PracticeNotice tone="amber">Your confirmation is recorded. Waiting for Mika to confirm Session {confirmed + 1}.</PracticeNotice>
            {action(`Simulate Mika confirming Session ${confirmed + 1}`, "partner-confirm")}
          </> : conducted === confirmed ? <>
            <PracticeNotice>Complete the next learning session together before recording any confirmations.</PracticeNotice>
            {action(`Simulate completed Session ${confirmed + 1}`, "conduct")}
          </> : <>
            <PracticeNotice>Session {confirmed + 1} has taken place in practice. Record your own confirmation first.</PracticeNotice>
            {action(`Confirm Practice Session ${confirmed + 1}`, "confirm")}
          </>}
      </div>;
      break;
    default:
      activity = <div className="space-y-4">
        {complete && <div className="grid justify-items-center gap-2 rounded-xl bg-emerald-50 p-3 text-center text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-100">
          <CheckCircle2 className="size-8" aria-hidden="true" />
          <p role="status" className="font-semibold">Both practice reviews are recorded.</p>
        </div>}
        <ExchangePartner person={mika} label="Your practice exchange partner" />
        {skills(complete)}
        {review === "draft" ? <form onSubmit={event => { event.preventDefault(); dispatch({ type: "review" }); }} className="space-y-3">
          <ReviewStars rating={state.rating} onChange={value => dispatch({ type: "rating", value })} />
          <label className="block space-y-1 text-sm font-medium">
            <span>Practice comment (optional)</span>
            <Textarea maxLength={2000} placeholder="Share your practice exchange experience." value={state.comment}
              onChange={event => dispatch({ type: "comment", text: event.target.value })} />
          </label>
          <Button type="submit" disabled={!state.rating} className={`min-h-11 w-full ${primary}`}>Submit Practice Review</Button>
        </form> : <>
          <dl className="grid grid-cols-[1fr_auto] gap-2 rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/60">
            <dt>Sessions confirmed by both students</dt><dd className="font-semibold">{confirmed}/{sessions}</dd>
            <dt>Practice reviews recorded</dt><dd className="font-semibold">{complete ? "2/2" : "1/2"}</dd>
            <dt>Your practice rating</dt><dd className="font-semibold">{state.rating}/5</dd>
          </dl>
          {state.comment && <p className="whitespace-pre-wrap break-words rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/60">{state.comment}</p>}
          {complete ? <p className="text-sm text-slate-700 dark:text-slate-300">
            You practiced finding a match, requesting a swap, approving terms, coordinating, confirming sessions, and reviewing the exchange.
            All requests, messages, reviews, and reputation activity stayed in this simulation.
          </p> : <>
            <PracticeNotice>Practice review saved. Waiting for Mika’s evaluation.</PracticeNotice>
            {action("Simulate Mika submitting a review", "partner-review")}
          </>}
        </>}
      </div>;
  }

  return <main ref={workspace} aria-label="Skill swap practice" className="min-h-dvh knoxite-surface pt-4 font-sans text-slate-900 dark:text-slate-100">
    <div className="px-4 sm:px-6">
      <header className="knoxite-student-header mx-auto max-w-5xl">
        <div className="flex min-w-0 items-center gap-2.5"><KnoxiteLogo /><span className="text-xl font-black tracking-tight">Knoxite</span></div>
        <Badge className="bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300">Practice Mode</Badge>
      </header>
    </div>
    <div className="mx-auto max-w-5xl space-y-4 px-4 pb-12 pt-4 sm:px-6">
      <div className="space-y-1">
        <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">{screens[step]}</p>
        <h1 ref={heading} tabIndex={-1} className="text-xl font-black tracking-tight sm:text-2xl">{pageTitle}</h1>
        <p className="text-sm text-slate-600 dark:text-slate-300">{practiceNotice}</p>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <aside aria-label="Practice instructions"
          className={`knoxite-practice-guide z-10 space-y-2 p-3.5 shadow-md [@media(min-height:700px)]:sticky [@media(min-height:700px)]:top-2 lg:sticky lg:top-4 lg:col-start-2 lg:row-start-1 ${surface}`}>
          <div className="flex flex-wrap items-center justify-between gap-1">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">Step {step + 1} of {practiceSteps.length}</p>
            <Button type="button" variant="ghost" size="sm" aria-label="Skip practice" onClick={onExit}>Skip tutorial</Button>
          </div>
          <div aria-hidden="true" className="grid grid-cols-8 gap-1">
            {practiceSteps.map((title, index) => <div key={title} className={`h-1 rounded-full ${index <= step ? "bg-blue-600 dark:bg-blue-400" : "bg-slate-200 dark:bg-slate-700"}`} />)}
          </div>
          <p aria-live="polite" className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">{practiceGuidance(state)}</p>
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            <Button type="button" variant="ghost" size="sm" className="mr-auto" onClick={() => dispatch({ type: "restart" })}>Restart</Button>
            <Button type="button" variant="outline" size="sm" disabled={step === 0} onClick={() => dispatch({ type: "previous" })}>Previous</Button>
            <Button type="button" size="sm" className={primary} disabled={!complete && !canAdvance}
              onClick={() => complete ? onExit() : dispatch({ type: "next" })}>{complete ? "Finish Tutorial" : "Next"}</Button>
          </div>
        </aside>
        <section aria-label={screens[step]} data-practice-target className={`min-w-0 [@media(min-height:700px)]:[&_button]:scroll-mt-48 lg:col-start-1 lg:row-start-1 ${spotlight} ${step === 0 ? "" : `${surface} p-4 sm:p-5`}`}>
          {activity}
        </section>
      </div>
    </div>

    <SwapRequestDialog open={requestOpen} recipient={mika.name} teach={teach} learn={learn} note={state.note}
      practiceNotice={practiceNotice} practiceStep={`Step 2 of ${practiceSteps.length}`} onNoteChange={text => dispatch({ type: "note", text })}
      onCancel={() => dispatch({ type: "cancel-request" })} onSend={() => dispatch({ type: "send-request" })}
      onKeyDown={event => {
        // Focus can land in the dialog before Radix registers its dismissal layer.
        if (event.key === "Escape" && !event.defaultPrevented) {
          event.preventDefault();
          dispatch({ type: "cancel-request" });
        }
      }}
      onCloseAutoFocus={event => { event.preventDefault(); heading.current?.focus(); }} />
    <Dialog open={profileOpen} onOpenChange={setProfileOpen}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-3xl"
        onCloseAutoFocus={event => { event.preventDefault(); profileTrigger.current?.focus(); }}>
        <DialogHeader>
          <DialogTitle>Mika Santos’s practice profile</DialogTitle>
          <DialogDescription>{practiceNotice}</DialogDescription>
        </DialogHeader>
        <ExchangePartner person={mika} label="Unranked student" />
        <ExchangeSkills teach={teach} learn={learn} />
        <p className="text-sm">Mika teaches {learn} and wants to learn {teach}.</p>
        <Button type="button" variant="outline" onClick={() => setProfileOpen(false)}>Back to compatible student</Button>
      </DialogContent>
    </Dialog>
  </main>;
}
