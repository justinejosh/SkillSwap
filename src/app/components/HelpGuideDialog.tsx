import { useLayoutEffect, useRef, useState } from "react";
import { CircleHelp, Search } from "lucide-react";
import { useLocation, useNavigate } from "react-router";
import { Button } from "@/app/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/app/components/ui/dialog";
import { AssessmentLegend } from "./AssessmentBadge";
import { KnoxiteLogo } from "./KnoxiteLogo";
import { KnoxiteAssistant } from "./KnoxiteAssistant";
import { useVerifiedUser } from "./AuthGuard";

let practiceReturn: { key: string; studentId: string } | undefined;

export function useLaunchPractice() {
  const navigate = useNavigate();
  const { key } = useLocation();
  const studentId = useVerifiedUser()?.id;
  return () => {
    if (!studentId) return;
    practiceReturn = { key, studentId };
    navigate("/practice/skill-swap", { state: { studentId } });
  };
}

export function HelpGuideDialog({ onReplayTour }: { onReplayTour?: () => void } = {}) {
  const [open, setOpen] = useState(false);
  const [assistant, setAssistant] = useState(false);
  const assistantEntry = useRef<HTMLButtonElement>(null);
  const writtenGuide = useRef<HTMLDetailsElement>(null);
  const helpReturn = useRef<"guide" | "assistant">();
  const enterPractice = useLaunchPractice();

  useLayoutEffect(() => {
    if (assistant || !helpReturn.current) return;
    const destination = helpReturn.current;
    helpReturn.current = undefined;
    if (destination === "guide" && writtenGuide.current) {
      writtenGuide.current.open = true;
      writtenGuide.current.querySelector("summary")?.focus();
    } else {
      assistantEntry.current?.focus();
    }
  }, [assistant]);
  const location = useLocation();
  const studentId = useVerifiedUser()?.id;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const launchPractice = useRef(false);
  const replay = useRef(false);

  useLayoutEffect(() => {
    if (practiceReturn?.key === location.key && practiceReturn.studentId === studentId) {
      practiceReturn = undefined;
      triggerRef.current?.focus();
    }
  }, [location.key, studentId]);

  return (
    <Dialog open={open} onOpenChange={next => {
      if (next && document.querySelector(".driver-overlay")) return;
      if (next) setAssistant(false);
      setOpen(next);
    }}>
      <DialogTrigger asChild>
        <Button ref={triggerRef} data-knoxite-help-trigger type="button" variant="ghost" size="icon" title="How Knoxite Works" aria-label="How Knoxite Works" className="size-9 rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white">
          <CircleHelp className="size-5" />
        </Button>
      </DialogTrigger>
      <DialogContent onOpenAutoFocus={event => {
        const close = (event.target as HTMLElement).querySelector<HTMLButtonElement>('[data-slot="dialog-close"]');
        if (close) { event.preventDefault(); close.focus(); }
      }} onKeyDown={event => {
        // The Close button can receive focus before Radix registers the dialog as the active layer.
        if (event.key !== "Escape" || event.defaultPrevented || !event.currentTarget.contains(event.target as Node)) return;
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
      }} onCloseAutoFocus={event => {
        if (launchPractice.current) {
          launchPractice.current = false;
          if (studentId && triggerRef.current?.isConnected) {
            event.preventDefault();
            enterPractice();
            return;
          }
        }
        if (replay.current) {
          replay.current = false;
          if (triggerRef.current?.isConnected) {
            event.preventDefault();
            triggerRef.current.focus();
            onReplayTour?.();
            return;
          }
        }
        if (triggerRef.current?.isConnected) return;
        const replacement = document.querySelector<HTMLButtonElement>("button[data-knoxite-help-trigger]:enabled");
        if (!replacement?.getClientRects().length) return;
        event.preventDefault();
        replacement.focus();
      }} className="max-h-[85dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-3xl border-slate-200 bg-white p-4 text-slate-900 sm:max-w-md sm:p-6 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
        <DialogHeader className={assistant ? "rounded-xl bg-blue-50 p-3 pr-10 text-left dark:bg-blue-950/50" : undefined}>
          <DialogTitle className={assistant ? "flex items-center gap-2 text-lg font-black" : "flex items-center justify-center gap-2 text-lg font-black sm:justify-start"}><KnoxiteLogo className="size-7 shrink-0" />{assistant ? "Knoxite Assistant" : "How Knoxite Works"}</DialogTitle>
          <DialogDescription className="text-xs text-slate-500 dark:text-slate-400">{assistant ? "Frequently asked questions about using Knoxite." : "Quick guide to matching, badges, and rankings."}</DialogDescription>
        </DialogHeader>
        {assistant ? <KnoxiteAssistant
          onBack={() => { helpReturn.current = "assistant"; setAssistant(false); }}
          onGuide={() => { helpReturn.current = "guide"; setAssistant(false); }}
          onPractice={() => { launchPractice.current = true; setOpen(false); }}
          onNavigate={() => setOpen(false)} />
          : <>
        <div className="flex flex-wrap gap-2">
          {studentId && <Button ref={assistantEntry} type="button" variant="outline" onClick={() => setAssistant(true)}>
            <Search aria-hidden="true" /> Knoxite Assistant
          </Button>}
          {onReplayTour && <Button type="button" variant="outline" onClick={() => {
            replay.current = true;
            setOpen(false);
          }}>Replay onboarding tour</Button>}
          {studentId && <Button type="button" className="rounded-lg bg-blue-600 text-white hover:bg-blue-700"
            onClick={() => { launchPractice.current = true; setOpen(false); }}>Practice a skill swap</Button>}
        </div>
        <div className="space-y-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          <div>
            <p className="font-bold text-slate-900 dark:text-white">Matching</p>
            <p>Compatible students teach a skill you want and want a skill you teach.</p>
            <p className="mt-1">WRMR match scores combine peer ratings (50%), completion (30%), and academic similarity (20%). A score is a share of the maximum 100-point ranking score, not a probability of swap success. Assessment badges do not affect scores.</p>
            <p className="mt-1">Unranked peers lack one or more required metrics and can still match and swap. Open a matched student’s portfolio to see their match evidence.</p>
          </div>
          <div>
            <p className="font-bold text-slate-900 dark:text-white">Skill Badges</p>
            <AssessmentLegend />
          </div>
          <div>
            <p className="font-bold text-slate-900 dark:text-white">Ratings & Leaderboard</p>
            <p>Ratings and completion rates are averaged for each partner first, then equally across partners. Repeat exchanges do not add weight; new outcomes can change a partner’s average. This reduces boosting but does not prevent all manipulation.</p>
            <p className="mt-1">Leaderboards require validated completed exchanges with at least two distinct partners and reliable rating and completion evidence. Top Mentors ranks partner-balanced ratings; Most Active ranks distinct partners, then completion. This eligibility does not restrict reciprocal matching or swaps.</p>
          </div>
          <details ref={writtenGuide}>
            <summary className="cursor-pointer font-bold text-slate-900 dark:text-white">How to complete a skill swap</summary>
            <ol aria-label="Skill swap steps" className="mt-2 list-decimal space-y-1 pl-4">
              <li>Find a student who can teach a skill you want and wants a skill you teach.</li>
              <li>Send a swap request or accept one in Notifications.</li>
              <li>Set a session count and independently approve the same agreement version.</li>
              <li>Use Chat to coordinate the sessions and share materials.</li>
              <li>Meet and take turns teaching and learning the agreed skills.</li>
              <li>In Swap Tracking, each partner independently confirms each finished session in order.</li>
              <li>When all sessions are confirmed by both partners, submit your peer evaluation.</li>
              <li>The exchange is complete once both peer evaluations are recorded.</li>
            </ol>
          </details>
        </div>
        </>}
      </DialogContent>
    </Dialog>
  );
}
