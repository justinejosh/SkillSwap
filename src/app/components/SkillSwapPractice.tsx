import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "./ui/button";
import { DialogDescription, DialogHeader, DialogTitle } from "./ui/dialog";

const stages = [
  "Find a compatible student", "Send a swap request", "Request acceptance",
  "Session agreement", "Communication", "Conduct a session",
  "Session confirmation", "Peer evaluation",
];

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
    <Button type="button" size="sm" className="h-auto min-h-9 whitespace-normal" onClick={() => update(change)}>{label}</Button>;

  let activity: ReactNode;
  let canAdvance = false;
  switch (step) {
    case 0:
      canAdvance = state.matched;
      activity = <>
        <p>Mika Santos is a fictional student who teaches Spreadsheet Basics and wants to learn Presentation Design. You offer Presentation Design and want to learn Spreadsheet Basics.</p>
        {state.matched ? <p role="status">Compatible match. You each teach what the other wants to learn.</p> : action("Choose Mika as practice partner", { matched: true })}
      </>;
      break;
    case 1:
      canAdvance = state.requested;
      activity = <>
        <p>Offer to teach Presentation Design in exchange for Spreadsheet Basics.</p>
        {state.requested ? <p role="status">Practice request sent. Waiting for Mika to respond.</p> : action("Send practice request", { requested: true })}
      </>;
      break;
    case 2:
      canAdvance = state.accepted;
      activity = <>
        <p>In Knoxite, the other student accepts the request before you move on to the agreement.</p>
        {state.accepted ? <p role="status">Mika accepted. You can now plan the exchange.</p> : action("Simulate Mika accepting", { accepted: true })}
      </>;
      break;
    case 3:
      canAdvance = state.partnerApproved;
      activity = <>
        <p>Choose how many sessions to hold. Both students must independently approve the same agreement.</p>
        <label className="flex flex-wrap items-center gap-2">
          Total sessions
          <select className="rounded-md border bg-background px-2 py-1" value={sessions}
            disabled={state.approved} onChange={event => update({ sessions: Number(event.target.value) })}>
            {[1, 2, 3].map(count => <option key={count}>{count}</option>)}
          </select>
        </label>
        {state.approved ? <p role="status">{state.partnerApproved ? "Both students approved. The exchange is active." : "Your approval is saved. Waiting for Mika to approve."}</p> : action("Approve practice agreement", { approved: true })}
        {state.approved && !state.partnerApproved && action("Simulate Mika approving", { partnerApproved: true })}
      </>;
      break;
    case 4:
      canAdvance = state.messaged;
      activity = <>
        <p>Use Chat to agree on a meeting time and share materials.</p>
        <p><strong>Your sample message:</strong> Can we meet Tuesday after class to exchange skills?</p>
        {state.messaged ? <p role="status"><strong>Mika:</strong> Tuesday works. I’ll bring a sample spreadsheet.</p> : action("Send sample message", { messaged: true })}
      </>;
      break;
    case 5:
      canAdvance = state.practiced;
      activity = <>
        <p>Teach Mika how to lay out a slide, then practice building a simple spreadsheet with Mika’s guidance. Take turns and give each other time to ask questions.</p>
        {state.practiced ? <p role="status">You’ve practiced both roles. Record your sessions in Swap Tracking next.</p> : action("Practice teaching and learning", { practiced: true })}
      </>;
      break;
    case 6:
      canAdvance = confirmed === sessions;
      activity = <>
        <p>Confirm each session in order after it happens. Mika confirms separately in Swap Tracking.</p>
        <p role="status">{confirmed} of {sessions} sessions confirmed by both students.{state.myConfirmation && " Your confirmation is saved. Waiting for Mika."}</p>
        {confirmed < sessions && (state.myConfirmation
          ? action(`Simulate Mika confirming session ${confirmed + 1}`, { confirmed: confirmed + 1, myConfirmation: false })
          : action(`Confirm practice session ${confirmed + 1}`, { myConfirmation: true }))}
      </>;
      break;
    case 7:
      activity = complete ? <p role="status">Both peer evaluations are recorded. You’ve successfully practiced a skill exchange and can return to Knoxite.</p> : <>
        <p>After all sessions are confirmed, rate your partner. The exchange is complete once both students submit an evaluation.</p>
        {state.reviewed ? <>
          <p role="status">Your rating of {state.rating} out of 5 is saved in this practice. Waiting for Mika’s evaluation.</p>
          {action("Simulate Mika submitting an evaluation", { partnerReviewed: true })}
        </> : <>
          <label className="flex flex-wrap items-center gap-2">
            Practice rating
            <select className="rounded-md border bg-background px-2 py-1" value={state.rating}
              onChange={event => update({ rating: event.target.value })}>
              <option value="">Choose a rating</option>
              {[1, 2, 3, 4, 5].map(score => <option key={score} value={score}>{score} out of 5</option>)}
            </select>
          </label>
          <Button type="button" size="sm" disabled={!state.rating} onClick={() => update({ reviewed: true })}>Submit practice rating</Button>
        </>}
      </>;
      break;
  }

  return <>
    <DialogHeader className="pr-7">
      <p className="text-xs font-bold text-blue-700 dark:text-blue-300">Practice Mode</p>
      <DialogTitle asChild className="text-lg font-black">
        <h2 ref={heading} tabIndex={-1}>{complete ? "Practice exchange complete" : stages[step]}</h2>
      </DialogTitle>
      <DialogDescription>Step {step + 1} of {stages.length} · Fictional exchange. Nothing is sent or saved.</DialogDescription>
    </DialogHeader>
    <div className="space-y-3 rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800">{activity}</div>
    <div className="flex flex-wrap gap-2">
      <Button type="button" size="sm" variant="outline" disabled={step === 0} onClick={() => update({ step: step - 1 })}>Previous</Button>
      {step < stages.length - 1 && <Button type="button" size="sm" disabled={!canAdvance} onClick={() => update({ step: step + 1 })}>Next</Button>}
      <Button type="button" size="sm" variant="ghost" onClick={() => { setState(initial); heading.current?.focus(); }}>Restart</Button>
      <Button type="button" size="sm" variant={complete ? "default" : "ghost"} onClick={onExit}>{complete ? "Finish" : "Skip practice"}</Button>
    </div>
  </>;
}
