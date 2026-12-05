import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { CheckCircle2, Star } from "lucide-react";
import { driver, type Driver } from "driver.js";
import { Navigate, useLocation, useNavigate } from "react-router";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { Progress } from "./ui/progress";
import { KnoxiteLogo } from "./KnoxiteLogo";
import { useVerifiedUser } from "./AuthGuard";

const stages = [
  "Find a compatible student", "Send a swap request", "Request acceptance",
  "Session agreement", "Communication", "Conduct a session",
  "Session confirmation", "Peer evaluation",
];

const screens = ["KnoxHub", "Swap Requests", "Notifications", "Skill Swap Agreement", "Chat", "Session Plan", "Swap Tracking", "Peer Evaluation"];
const guidance = [
  "Choose the student who can teach what you want and wants to learn what you teach.",
  "Check the skills in both directions before sending a request.",
  "Wait for your partner to accept before planning the exchange.",
  "Choose a session count. Each student approves the same agreement separately.",
  "Use Chat to arrange when to meet and what to bring.",
  "Take turns teaching and practicing so both students have time to learn.",
  "Confirm completed sessions in order. Your partner confirms separately.",
  "Submit your rating. The exchange completes after both evaluations.",
];
const primary = "bg-blue-600 text-white hover:bg-blue-700 dark:hover:bg-blue-500";
const panel = (children: ReactNode) => <div className="space-y-3">{children}</div>;
const exchangeSkills = <dl className="grid gap-2 text-sm min-[380px]:grid-cols-2">
  <div><dt className="font-semibold text-blue-700 dark:text-blue-300">You teach</dt><dd>Presentation Design</dd></div>
  <div><dt className="font-semibold text-emerald-700 dark:text-emerald-300">You learn</dt><dd>Spreadsheet Basics</dd></div>
</dl>;

const initial = {
  step: 0, matched: false, requested: false, accepted: false, sessions: 1,
  approved: false, partnerApproved: false, messaged: false, practiced: false,
  confirmed: 0, myConfirmation: false, rating: "", reviewed: false, partnerReviewed: false,
};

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
  const [state, setState] = useState(initial);
  const workspace = useRef<HTMLElement>(null);
  const tour = useRef<Driver>();
  const { step, sessions, confirmed, partnerReviewed } = state;
  const complete = step === stages.length - 1 && partnerReviewed;
  useLayoutEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const instance = driver({
      animate: !motion.matches, duration: 200, smoothScroll: !motion.matches,
      allowScroll: true, overlayOpacity: 0.4, overlayClickBehavior: "none",
      stagePadding: 6, stageRadius: 10, popoverClass: "knoxite-tour-popover knoxite-practice-guide",
      allowKeyboardControl: false, closeBtnLabel: "Skip practice",
    });
    tour.current = instance;
    const syncMotion = () => {
      instance.setConfig({ ...instance.getConfig(), animate: !motion.matches, smoothScroll: !motion.matches });
      const activeStep = instance.getActiveStep();
      if (motion.matches && activeStep) instance.highlight(activeStep);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) { event.preventDefault(); onExit(); }
    };
    motion.addEventListener("change", syncMotion);
    window.addEventListener("keydown", escape);
    return () => {
      tour.current = undefined;
      motion.removeEventListener("change", syncMotion);
      window.removeEventListener("keydown", escape);
      instance.destroy();
    };
  }, [onExit]);

  function update(change: Partial<typeof initial>) {
    setState(current => ({ ...current, ...change }));
  }

  const action = (label: string, change: Partial<typeof initial>) =>
    <Button data-practice-target type="button" className={`${primary} h-auto min-h-9 whitespace-normal`}
      onClick={() => update(change)}>{label}</Button>;

  let activity: ReactNode = null;
  let canAdvance = false;
  switch (step) {
    case 0:
      canAdvance = state.matched;
      activity = panel(<>
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-xl bg-blue-100 font-semibold text-blue-900 dark:bg-blue-950 dark:text-blue-200">M</span>
          <div><h2 className="text-base font-semibold">Mika Santos</h2><p className="text-xs text-muted-foreground">Reciprocal match</p></div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800">Teaches: Spreadsheet Basics</Badge>
          <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800">Wants: Presentation Design</Badge>
        </div>
        {state.matched ? <p role="status">Compatible match. You each teach what the other wants to learn.</p> : action("Choose Mika as practice partner", { matched: true })}
      </>);
      break;
    case 1:
      canAdvance = state.requested;
      activity = <>
        {exchangeSkills}
        {state.requested ? <p role="status">Practice request sent. Waiting for Mika to respond.</p> : action("Send practice request", { requested: true })}
      </>;
      break;
    case 2:
      canAdvance = state.accepted;
      activity = panel(<>
        <p className="font-semibold">Request to Mika Santos</p>
        {state.accepted ? <p role="status">Mika accepted. You can now plan the exchange.</p> : action("Simulate Mika accepting", { accepted: true })}
      </>);
      break;
    case 3:
      canAdvance = state.partnerApproved;
      activity = <>
        {exchangeSkills}
        <p className="text-sm text-muted-foreground">{sessions} {sessions === 1 ? "session" : "sessions"} · You: {state.approved ? "Approved" : "Pending"} · Mika: {state.partnerApproved ? "Approved" : "Pending"}</p>
        {state.approved ? <>
          <p role="status">{state.partnerApproved ? "Both students approved. The exchange is active." : "Your approval is saved. Waiting for Mika to approve."}</p>
          {!state.partnerApproved && action("Simulate Mika approving", { partnerApproved: true })}
        </> : <div data-practice-target className="space-y-3 rounded-xl">
          <fieldset>
            <legend className="mb-2 font-semibold">Total sessions</legend>
            <div className="flex gap-2">
              {[1, 2, 3].map(count => <label key={count} className="cursor-pointer">
                <input type="radio" name="practice-sessions" aria-label={`${count} ${count === 1 ? "session" : "sessions"}`}
                  className="peer sr-only" checked={count === sessions} onChange={() => update({ sessions: count })} />
                <span className="block rounded-lg border px-3 py-1.5 peer-checked:border-blue-600 peer-checked:text-blue-700 peer-focus-visible:ring-2 peer-focus-visible:ring-blue-600 dark:peer-checked:text-blue-300">{count}</span>
              </label>)}
            </div>
          </fieldset>
          {action("Approve practice agreement", { approved: true })}
        </div>}
      </>;
      break;
    case 4:
      canAdvance = state.messaged;
      activity = <>
        <p className="font-semibold">Mika Santos</p>
        {panel(<>
          <p className="ml-auto w-fit max-w-[90%] rounded-2xl rounded-br-sm bg-blue-600 px-3 py-2 text-white">Can we meet Tuesday after class to exchange skills?</p>
          {state.messaged
            ? <p role="status" className="w-fit max-w-[90%] rounded-2xl rounded-bl-sm bg-slate-200/90 px-3 py-2 dark:bg-slate-800"><strong>Mika:</strong> Tuesday works. I’ll bring a sample spreadsheet.</p>
            : action("Send sample message", { messaged: true })}
        </>)}
      </>;
      break;
    case 5:
      canAdvance = state.practiced;
      activity = panel(<>
        {exchangeSkills}
        {state.practiced ? <p role="status">You’ve practiced both roles. Record your sessions in Swap Tracking next.</p> : action("Practice teaching and learning", { practiced: true })}
      </>);
      break;
    case 6:
      canAdvance = confirmed === sessions;
      activity = panel(<>
        <p role="status">{confirmed} of {sessions} sessions confirmed by both students.{state.myConfirmation && " Your confirmation is saved. Waiting for Mika."}</p>
        <Progress aria-label="Sessions confirmed by both students" value={100 * confirmed / sessions} className="h-2 [&>div]:bg-blue-600" />
        {confirmed < sessions && <p className="text-xs text-muted-foreground">Session {confirmed + 1} · You: {state.myConfirmation ? "Confirmed" : "Pending"} · Mika: Pending</p>}
        {confirmed < sessions && (state.myConfirmation
          ? action(`Simulate Mika confirming session ${confirmed + 1}`, { confirmed: confirmed + 1, myConfirmation: false })
          : action(`Confirm practice session ${confirmed + 1}`, { myConfirmation: true }))}
      </>);
      break;
    case 7:
      activity = complete ? <div className="flex items-start gap-2 p-3">
        <CheckCircle2 aria-hidden="true" className="size-5 shrink-0 text-blue-600 dark:text-blue-300" />
        <p role="status">Both peer evaluations are recorded. You’ve successfully practiced a skill exchange.</p>
      </div> : panel(<>
        {state.reviewed ? <>
          <p role="status">Your rating of {state.rating} out of 5 is saved in this practice. Waiting for Mika’s evaluation.</p>
          {action("Simulate Mika submitting an evaluation", { partnerReviewed: true })}
        </> : <div data-practice-target className="space-y-3 rounded-xl">
          <fieldset>
            <legend className="font-semibold">Practice rating</legend>
            <div className="flex flex-wrap gap-1">
              {[1, 2, 3, 4, 5].map(score => <label key={score} className="cursor-pointer rounded-lg">
                <input type="radio" name="practice-rating" aria-label={`${score} out of 5 stars`} className="peer sr-only"
                  checked={Number(state.rating) === score} onChange={() => update({ rating: String(score) })} />
                <Star aria-hidden="true" className={`size-8 rounded-md p-1 peer-focus-visible:outline-2 peer-focus-visible:outline-blue-600 dark:peer-focus-visible:outline-blue-300 ${Number(state.rating) >= score ? "fill-amber-400 text-amber-600 dark:text-amber-300" : "text-slate-500 dark:text-slate-400"}`} />
              </label>)}
            </div>
          </fieldset>
          {state.rating ? action("Submit practice rating", { reviewed: true }) :
            <Button type="button" size="sm" className={primary} disabled>Submit practice rating</Button>}
        </div>}
      </>);
      break;
  }

  useLayoutEffect(() => {
    const root = workspace.current;
    const target = root?.querySelector<HTMLElement>("[data-practice-target]") ??
      root?.querySelector<HTMLElement>("[data-practice-result] [role='status']");
    if (!target || !tour.current) return;
    tour.current.highlight({
      element: target,
      popover: {
        title: complete ? "Practice exchange complete" : screens[step],
        description: complete ? "Your simulated exchange is complete." : guidance[step],
        side: "bottom", align: "start", showProgress: true, progressText: `Step ${step + 1} of ${stages.length}`,
        showButtons: step === stages.length - 1 && !complete ? ["previous", "close"] : ["previous", "next", "close"],
        disableButtons: [...(step === 0 ? ["previous" as const] : []), ...(!canAdvance && !complete ? ["next" as const] : [])],
        nextBtnText: complete ? "Finish" : "Next",
        onNextClick: () => {
          if (complete) onExit();
          else if (canAdvance) setState(current => current.step === step ? { ...current, step: step + 1 } : current);
        },
        onPrevClick: () => setState(current => current.step === step && step > 0 ? { ...current, step: step - 1 } : current),
        onCloseClick: onExit,
        onPopoverRender: ({ closeButton, footerButtons, previousButton, nextButton }) => {
          closeButton.textContent = "Skip";
          closeButton.setAttribute("aria-label", "Skip practice");
          previousButton.textContent = "Previous";
          nextButton.textContent = complete ? "Finish" : "Next";
          const restart = document.createElement("button");
          restart.type = "button";
          restart.className = "driver-popover-footer-btn";
          restart.textContent = "Restart";
          restart.onclick = () => setState({ ...initial });
          footerButtons.prepend(restart);
        },
      },
    });
  }, [step, canAdvance, complete, state.approved, state.reviewed, state.myConfirmation, confirmed, onExit]);

  return <main ref={workspace} aria-label="Skill swap practice" className="min-h-dvh knoxite-surface pt-4 font-sans text-slate-900 dark:text-slate-100">
    <div className="px-4 sm:px-6">
      <header className="knoxite-student-header mx-auto max-w-7xl">
        <div className="flex items-center gap-2.5"><KnoxiteLogo /><span className="text-xl font-black tracking-tight dark:text-white">Knoxite</span></div>
        <Badge className="bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300">Practice Mode</Badge>
      </header>
    </div>
    <div className="mx-auto grid max-w-7xl items-start gap-8 px-4 pb-16 pt-8 sm:px-6 md:grid-cols-12">
        <aside aria-hidden="true" className="hidden rounded-3xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 md:col-span-3 md:block">
          <ul className="flex flex-col gap-1.5">
            {["KnoxHub", "My Skills", "Community Forum", "Leaderboard"].map(item => <li key={item}
              className={`rounded-xl px-3.5 py-2.5 text-sm font-bold ${step === 0 && item === "KnoxHub" ? "bg-blue-50 text-blue-700 dark:bg-slate-800/70 dark:text-blue-300" : "text-slate-700 dark:text-slate-300"}`}>{item}</li>)}
          </ul>
        </aside>
        <section aria-label={screens[step]} className="min-w-0 space-y-5 md:col-span-9">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-muted-foreground">{screens[step]} · Step {step + 1} of {stages.length}</p>
            <h1 className="text-xl font-black tracking-tight dark:text-white sm:text-2xl">{complete ? "Practice exchange complete" : stages[step]}</h1>
            <p className="text-sm text-muted-foreground">Fictional exchange. Nothing is sent or saved.</p>
          </div>
          <div data-practice-result className={`space-y-3 border border-slate-200 bg-white p-4 text-sm shadow-sm dark:border-slate-800 dark:bg-slate-900 ${step === 0 ? "max-w-md rounded-2xl" : "rounded-3xl sm:p-5"}`}>{activity}</div>
        </section>
    </div>
  </main>;
}
