import { useState } from "react";
import { CircleHelp } from "lucide-react";
import { Button } from "@/app/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/app/components/ui/dialog";

export function HelpGuideDialog() {
  const [open, setOpen] = useState(false);

  return <>
    <Button type="button" variant="ghost" size="icon" onClick={() => setOpen(true)} title="How Knoxite Works" aria-label="How Knoxite Works" className="size-9 rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white">
      <CircleHelp className="size-5" />
    </Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-md rounded-3xl border-slate-200 bg-white p-6 text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
        <DialogHeader>
          <DialogTitle className="text-lg font-black">How Knoxite Works</DialogTitle>
          <DialogDescription className="text-xs text-slate-500 dark:text-slate-400">Quick guide to matching, badges, and rankings.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          <div>
            <p className="font-bold text-slate-900 dark:text-white">Matching</p>
            <p>Mutual matches pair you with students who teach what you want and want what you teach. Scores weigh ratings (50%), partner-balanced completion rate (30%), and academic similarity (20%)—unranked students can still match and swap.</p>
          </div>
          <div>
            <p className="font-bold text-slate-900 dark:text-white">Skill Badges</p>
            <p><span className="font-semibold text-slate-800 dark:text-slate-200">Not Assessed</span> means you haven't passed the basic check yet. <span className="font-semibold text-slate-800 dark:text-slate-200">Amateur</span> means you passed the basic multiple-choice assessment (foundational familiarity, not formal certification). <span className="font-semibold">Verified</span> records a passed Advanced scenario-based assessment, not professional certification. New Advanced assessments require academic content review and authorization.</p>
          </div>
          <div>
            <p className="font-bold text-slate-900 dark:text-white">Ratings & Leaderboard</p>
            <p>Ratings and completion rates are averaged within each partner, then equally across partners. Repeat volume does not increase a partner’s weight, but new outcomes can change their mean. This mitigates leaderboard boosting. Qualifying for the leaderboard requires completed swaps with at least two different students.</p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  </>;
}