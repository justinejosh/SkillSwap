import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { CheckCircle2, Star } from "lucide-react";
import { Button } from "./ui/button";
import { DialogDescription, DialogHeader, DialogTitle } from "./ui/dialog";
import { KnoxiteLogo } from "./KnoxiteLogo";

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
const primary = "rounded-lg bg-blue-600 text-white hover:bg-blue-700";
const spotlight = (children: ReactNode) => <div data-practice-target tabIndex={-1}
  className="knoxite-practice-target relative space-y-2 rounded-xl bg-white p-3 dark:bg-slate-900">{children}</div>;
const exchangeSkills = <dl className="grid gap-2 text-sm min-[380px]:grid-cols-2">
  <div><dt className="font-semibold text-blue-700 dark:text-blue-300">You teach</dt><dd>Presentation Design</dd></div>
  <div><dt className="font-semibold text-emerald-700 dark:text-emerald-300">You learn</dt><dd>Spreadsheet Basics</dd></div>
</dl>;

const initial = {
  step: 0, matched: false, requested: false, accepted: false, sessions: 1,
  approved: false, partnerApproved: false, messaged: false, practiced: false,
  confirmed: 0, myConfirmation: false, rating: "", reviewed: false, partnerReviewed: false,
};

export function SkillSwapPractice({ onExit }: { onExit: () => void }) {
  const [state, setState] = useState(initial);
  const heading = useRef<HTMLHeadingElement>(null);
  const { step, sessions, confirmed, partnerReviewed } = state;
  const complete = step === stages.length - 1 && partnerReviewed;
  useLayoutEffect(() => { heading.current?.focus(); }, [step, complete]);

  function update(change: Partial<typeof initial>) {
    setState(current => ({ ...current, ...change }));
  }

  const action = (label: string, change: Partial<typeof initial>) =>
    <Button type="button" size="sm" className={`${primary} h-auto min-h-9 whitespace-normal`} onClick={event => {
      event.currentTarget.closest<HTMLElement>("[data-practice-target]")?.focus({ preventScroll: true });
      update(change);
    }}>{label}</Button>;

  let activity: ReactNode = null;
  let canAdvance = false;
  switch (step) {
    case 0:
      canAdvance = state.matched;
      activity = spotlight(<>
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-xl bg-blue-100 font-bold text-blue-700 dark:bg-blue-950 dark:text-blue-300">M</span>
          <div><p className="font-bold">Mika Santos</p><p className="text-xs text-muted-foreground">Reciprocal match</p></div>
        </div>
        {exchangeSkills}
        {state.matched ? <p role="status">Compatible match. You each teach what the other wants to learn.</p> : action("Choose Mika as practice partner", { matched: true })}
      </>);
      break;
    case 1:
      canAdvance = state.requested;
      activity = <>
        {exchangeSkills}
        {spotlight(state.requested ? <p role="status">Practice request sent. Waiting for Mika to respond.</p> : action("Send practice request", { requested: true }))}
      </>;
      break;
    case 2:
      canAdvance = state.accepted;
      activity = spotlight(<>
        <p className="font-semibold">Request to Mika Santos</p>
        {state.accepted ? <p role="status">Mika accepted. You can now plan the exchange.</p> : action("Simulate Mika accepting", { accepted: true })}
      </>);
      break;
    case 3:
      canAdvance = state.partnerApproved;
      activity = <>
        {exchangeSkills}
        {spotlight(<>
        <label className="flex flex-wrap items-center gap-2">
          Total sessions
          <select className="rounded-md border bg-background px-2 py-1" value={sessions}
            disabled={state.approved} onChange={event => update({ sessions: Number(event.target.value) })}>
            {[1, 2, 3].map(count => <option key={count}>{count}</option>)}
          </select>
        </label>
        <p className="text-xs text-muted-foreground">You: {state.approved ? "Approved" : "Pending"} · Mika: {state.partnerApproved ? "Approved" : "Pending"}</p>
        {state.approved ? <p role="status">{state.partnerApproved ? "Both students approved. The exchange is active." : "Your approval is saved. Waiting for Mika to approve."}</p> : action("Approve practice agreement", { approved: true })}
        {state.approved && !state.partnerApproved && action("Simulate Mika approving", { partnerApproved: true })}
        </>)}
      </>;
      break;
    case 4:
      canAdvance = state.messaged;
      activity = <>
        <p className="font-semibold">Mika Santos</p>
        {spotlight(<>
          <p className="ml-auto w-fit max-w-[90%] rounded-2xl bg-blue-600 px-3 py-2 text-white">Can we meet Tuesday after class to exchange skills?</p>
          {state.messaged
            ? <p role="status" className="w-fit max-w-[90%] rounded-2xl bg-slate-100 px-3 py-2 dark:bg-slate-800"><strong>Mika:</strong> Tuesday works. I’ll bring a sample spreadsheet.</p>
            : action("Send sample message", { messaged: true })}
        </>)}
      </>;
      break;
    case 5:
      canAdvance = state.practiced;
      activity = spotlight(<>
        {exchangeSkills}
        {state.practiced ? <p role="status">You’ve practiced both roles. Record your sessions in Swap Tracking next.</p> : action("Practice teaching and learning", { practiced: true })}
      </>);
      break;
    case 6:
      canAdvance = confirmed === sessions;
      activity = spotlight(<>
        <p role="status">{confirmed} of {sessions} sessions confirmed by both students.{state.myConfirmation && " Your confirmation is saved. Waiting for Mika."}</p>
        <progress aria-label="Sessions confirmed by both students" className="w-full accent-blue-600" value={confirmed} max={sessions} />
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
      </div> : spotlight(<>
        {state.reviewed ? <>
          <p role="status">Your rating of {state.rating} out of 5 is saved in this practice. Waiting for Mika’s evaluation.</p>
          {action("Simulate Mika submitting an evaluation", { partnerReviewed: true })}
        </> : <>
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
        </>}
      </>);
      break;
  }

  return <>
    <DialogHeader className="pr-7">
      <p className="flex items-center justify-center gap-2 text-xs font-bold text-blue-700 sm:justify-start dark:text-blue-300"><KnoxiteLogo className="size-6" />Practice Mode</p>
      <DialogTitle asChild className="text-lg font-black">
        <h2 ref={heading} tabIndex={-1}>{complete ? "Practice exchange complete" : stages[step]}</h2>
      </DialogTitle>
      <DialogDescription>Step {step + 1} of {stages.length} · Fictional exchange. Nothing is sent or saved.</DialogDescription>
    </DialogHeader>
    <div aria-hidden="true" className="grid grid-cols-8 gap-1">
      {stages.map((stage, index) => <span key={stage} className={`h-1 rounded-full ${index <= step ? "bg-blue-600 dark:bg-blue-400" : "bg-slate-200 dark:bg-slate-700"}`} />)}
    </div>
    <div className="grid content-start gap-3 sm:min-h-67">
      <section aria-label={screens[step]} className="isolate min-w-0 space-y-2 overflow-hidden rounded-2xl bg-slate-50 p-3 text-sm dark:bg-slate-800">
        <h3 className="font-bold">{screens[step]}</h3>
        {activity}
      </section>
      {!complete && <p key={step} className="knoxite-practice-popover text-sm">{guidance[step]}</p>}
    </div>
    <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
      <Button type="button" size="sm" variant="outline" disabled={step === 0} onClick={() => update({ step: step - 1 })}>Previous</Button>
      {step < stages.length - 1 && <Button type="button" size="sm" className={primary} disabled={!canAdvance} onClick={() => update({ step: step + 1 })}>Next</Button>}
      <Button type="button" size="sm" variant="ghost" onClick={() => { setState(initial); heading.current?.focus(); }}>Restart</Button>
      <Button type="button" size="sm" variant={complete ? "default" : "ghost"} className={complete ? primary : undefined} onClick={onExit}>{complete ? "Finish" : "Skip practice"}</Button>
    </div>
  </>;
}
