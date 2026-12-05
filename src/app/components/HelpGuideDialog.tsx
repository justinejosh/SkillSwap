import { useRef, useState } from "react";
import { CircleHelp } from "lucide-react";
import { Button } from "@/app/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/app/components/ui/dialog";
import { AssessmentLegend } from "./AssessmentBadge";

export function HelpGuideDialog({ onReplayTour }: { onReplayTour?: () => void } = {}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const replay = useRef(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button ref={triggerRef} data-knoxite-help-trigger type="button" variant="ghost" size="icon" title="How Knoxite Works" aria-label="How Knoxite Works" className="size-9 rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white">
          <CircleHelp className="size-5" />
        </Button>
      </DialogTrigger>
      <DialogContent onKeyDown={event => {
        // The Close button can receive focus before Radix registers the dialog as the active layer.
        if (event.key !== "Escape" || event.defaultPrevented || !event.currentTarget.contains(event.target as Node)) return;
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
      }} onCloseAutoFocus={event => {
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
      }} className="max-h-[85dvh] max-w-md overflow-y-auto rounded-3xl border-slate-200 bg-white p-6 text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
        <DialogHeader>
          <DialogTitle className="text-lg font-black">How Knoxite Works</DialogTitle>
          <DialogDescription className="text-xs text-slate-500 dark:text-slate-400">Quick guide to matching, badges, and rankings.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          <div>
            <p className="font-bold text-slate-900 dark:text-white">Matching</p>
            <p>Compatible peers teach a skill you want and want a skill you teach.</p>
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
        </div>
        {onReplayTour && <Button type="button" variant="outline" onClick={() => {
          replay.current = true;
          setOpen(false);
        }}>Replay onboarding tour</Button>}
      </DialogContent>
    </Dialog>
  );
}
