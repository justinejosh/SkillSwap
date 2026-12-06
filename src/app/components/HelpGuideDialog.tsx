import { useLayoutEffect, useRef, useState } from "react";
import { Award, BookOpen, CircleHelp, GraduationCap, MessageSquareText, RotateCcw, UsersRound } from "lucide-react";
import { useLocation, useNavigate } from "react-router";
import { Button } from "./ui/button";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "./ui/accordion";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "./ui/dropdown-menu";
import { AssessmentLegend } from "./AssessmentBadge";
import { KnoxiteLogo } from "./KnoxiteLogo";
import { KnoxiteAssistant } from "./KnoxiteAssistant";
import { useVerifiedUser } from "./AuthGuard";

let practiceReturn: { key: string; studentId: string } | undefined;

export const helpScrollClass = "min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-width:thin] [scrollbar-color:var(--color-slate-400)_transparent] dark:[scrollbar-color:var(--color-slate-500)_transparent]";
const primary = "bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500";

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

type Destination = "guide" | "assistant" | "practice" | "replay";

export function HelpGuideDialog({ onReplayTour }: { onReplayTour?: () => void } = {}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [destination, setDestination] = useState<"guide" | "assistant" | "steps">("guide");
  const nextDestination = useRef<Destination>();
  const launchPractice = useRef(false);
  const enterPractice = useLaunchPractice();
  const location = useLocation();
  const studentId = useVerifiedUser()?.id;
  const triggerRef = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    if (practiceReturn?.key === location.key && practiceReturn.studentId === studentId) {
      practiceReturn = undefined;
      triggerRef.current?.focus();
    }
  }, [location.key, studentId]);

  const assistant = destination === "assistant";
  return <>
    <DropdownMenu open={menuOpen} onOpenChange={next => {
      if (!next || !document.querySelector(".driver-overlay")) setMenuOpen(next);
    }}>
      <DropdownMenuTrigger asChild>
        <Button ref={triggerRef} data-knoxite-help-trigger type="button" variant="ghost" size="icon" title="Help & Support" aria-label="Help & Support"
          className="size-9 rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white">
          <CircleHelp aria-hidden="true" className="size-5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent aria-label="Help & Support" align="end" sideOffset={8} collisionPadding={12}
        className="w-60 rounded-2xl border-slate-200 bg-white p-1.5 dark:border-slate-700 dark:bg-slate-900"
        onCloseAutoFocus={event => {
          const next = nextDestination.current;
          nextDestination.current = undefined;
          if (!next || !triggerRef.current?.isConnected) return;
          event.preventDefault();
          triggerRef.current.focus();
          if (next === "practice") enterPractice();
          else if (next === "replay") onReplayTour?.();
          else {
            setDestination(next);
            setPanelOpen(true);
          }
        }}>
        <DropdownMenuLabel className="font-bold">Help &amp; Support</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="min-h-10 rounded-lg" onSelect={() => { nextDestination.current = "guide"; }}>
          <BookOpen aria-hidden="true" /> How Knoxite Works
        </DropdownMenuItem>
        {studentId && <>
          <DropdownMenuItem className="min-h-10 rounded-lg" onSelect={() => { nextDestination.current = "practice"; }}>
            <GraduationCap aria-hidden="true" /> Practice a Skill Swap
          </DropdownMenuItem>
          <DropdownMenuItem className="min-h-10 rounded-lg" onSelect={() => { nextDestination.current = "assistant"; }}>
            <MessageSquareText aria-hidden="true" /> Knoxite Assistant
          </DropdownMenuItem>
        </>}
        {onReplayTour && <>
          <DropdownMenuSeparator />
          <DropdownMenuItem className="min-h-10 rounded-lg" onSelect={() => { nextDestination.current = "replay"; }}>
            <RotateCcw aria-hidden="true" /> Replay Onboarding Tour
          </DropdownMenuItem>
        </>}
      </DropdownMenuContent>
    </DropdownMenu>
    <Dialog open={panelOpen} onOpenChange={setPanelOpen}>
      <DialogContent onOpenAutoFocus={event => {
        const content = event.target as HTMLElement;
        const target = content.querySelector<HTMLElement>(assistant ? 'input[type="search"]' : '[data-slot="dialog-close"]');
        if (target) { event.preventDefault(); target.focus(); }
      }} onKeyDown={event => {
        // Focus can arrive before Radix registers the dialog as the active layer.
        if (event.key !== "Escape" || event.defaultPrevented || !event.currentTarget.contains(event.target as Node)) return;
        event.preventDefault();
        event.stopPropagation();
        setPanelOpen(false);
      }} onCloseAutoFocus={event => {
        event.preventDefault();
        if (launchPractice.current) {
          launchPractice.current = false;
          if (studentId && triggerRef.current?.isConnected) {
            enterPractice();
            return;
          }
        }
        const trigger = triggerRef.current?.isConnected ? triggerRef.current :
          document.querySelector<HTMLButtonElement>("button[data-knoxite-help-trigger]:enabled");
        if (trigger?.getClientRects().length) trigger.focus();
      }} className="flex h-[min(35rem,calc(100dvh-1.5rem))] w-[calc(100%-1.5rem)] max-w-[26rem] flex-col gap-0 overflow-hidden rounded-2xl border-slate-200 bg-white p-0 text-slate-900 sm:max-w-[26rem] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
        <DialogHeader className="shrink-0 gap-1 border-b border-slate-200 bg-slate-50 px-4 py-3 pr-12 text-left dark:border-slate-700 dark:bg-slate-800/60">
          <DialogTitle className="flex items-center gap-2 text-base font-black sm:text-lg">
            <KnoxiteLogo className="size-7 shrink-0" />{assistant ? "Knoxite Assistant" : "How Knoxite Works"}
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-600 dark:text-slate-300">
            {assistant ? "Find answers to common Knoxite questions." : "Your guide to skill exchanges."}
          </DialogDescription>
        </DialogHeader>
        {assistant ? <KnoxiteAssistant
          scrollClass={helpScrollClass}
          onGuide={() => setDestination("steps")}
          onPractice={() => { launchPractice.current = true; setPanelOpen(false); }}
          onNavigate={() => setPanelOpen(false)} /> : <HelpTopics
          key={destination} openSteps={destination === "steps"} canPractice={!!studentId}
          onPractice={() => { launchPractice.current = true; setPanelOpen(false); }}
          onAssistant={() => setDestination("assistant")} />}
      </DialogContent>
    </Dialog>
  </>;
}

function HelpTopics({ openSteps, canPractice, onPractice, onAssistant }: {
  openSteps: boolean; canPractice: boolean; onPractice: () => void; onAssistant: () => void;
}) {
  const topics = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (openSteps) topics.current?.querySelector<HTMLElement>("[data-guide-steps]")?.focus();
  }, [openSteps]);
  const trigger = "px-3 py-3 font-bold hover:bg-slate-100 hover:no-underline dark:hover:bg-slate-800 [&>svg:first-child]:text-blue-600 dark:[&>svg:first-child]:text-blue-300";
  const answer = "space-y-2 px-3 leading-relaxed text-slate-700 dark:text-slate-200";
  return <>
    <div ref={topics} data-help-scroll className={helpScrollClass + " px-4 py-3"}>
      {canPractice && <div className="mb-3 rounded-xl bg-blue-50 p-3 dark:bg-blue-950/40">
        <p className="mb-2 text-sm font-semibold text-blue-900 dark:text-blue-100">Try a fictional skill exchange.</p>
        <Button type="button" className={primary + " w-full"} onClick={onPractice}>Practice a Skill Swap</Button>
      </div>}
      <Accordion type="single" collapsible defaultValue={openSteps ? "steps" : undefined}
        className="divide-y divide-slate-200 dark:divide-slate-700 motion-reduce:[&_[data-slot=accordion-content]]:animate-none motion-reduce:[&_[data-slot=accordion-trigger]>svg]:transition-none">
        <AccordionItem value="matching" className="border-none">
          <AccordionTrigger className={trigger}><span className="flex items-center gap-2"><UsersRound aria-hidden="true" className="size-4 text-blue-600 dark:text-blue-300" />Skill matching</span></AccordionTrigger>
          <AccordionContent className={answer}>
            <p>Compatible students teach a skill you want and want a skill you teach.</p>
            <p>WRMR match scores combine peer ratings (50%), completion (30%), and academic similarity (20%). A score is a share of the maximum 100-point ranking score, not a probability of swap success. Assessment badges do not affect scores.</p>
            <p>Unranked peers lack one or more required metrics and can still match and swap. Open a matched student’s portfolio to see their match evidence.</p>
          </AccordionContent>
        </AccordionItem>
        <AccordionItem value="badges" className="border-none">
          <AccordionTrigger className={trigger}>Skill badges and assessments</AccordionTrigger>
          <AccordionContent className={answer}><AssessmentLegend /></AccordionContent>
        </AccordionItem>
        <AccordionItem value="ratings" className="border-none">
          <AccordionTrigger className={trigger}><span className="flex items-center gap-2"><Award aria-hidden="true" className="size-4 text-blue-600 dark:text-blue-300" />Ratings and leaderboards</span></AccordionTrigger>
          <AccordionContent className={answer}>
            <p>Ratings and completion rates are averaged for each partner first, then equally across partners. Repeat exchanges do not add weight; new outcomes can change a partner’s average. This reduces boosting but does not prevent all manipulation.</p>
            <p>Leaderboards require validated completed exchanges with at least two distinct partners and reliable rating and completion evidence. Top Mentors ranks partner-balanced ratings; Most Active ranks distinct partners, then completion. This eligibility does not restrict reciprocal matching or swaps.</p>
          </AccordionContent>
        </AccordionItem>
        <AccordionItem value="steps" className="border-none">
          <AccordionTrigger data-guide-steps className={trigger}>How to complete a skill swap</AccordionTrigger>
          <AccordionContent className={answer}>
            <ol aria-label="Skill swap steps" className="list-decimal space-y-2 pl-5">
              <li>Find a student who can teach a skill you want and wants a skill you teach.</li>
              <li>Send a swap request or accept one in Notifications.</li>
              <li>Set a session count and independently approve the same agreement version.</li>
              <li>Use Chat to coordinate the sessions and share materials.</li>
              <li>Meet and take turns teaching and learning the agreed skills.</li>
              <li>In Swap Tracking, each partner independently confirms each finished session in order.</li>
              <li>When all sessions are confirmed by both partners, submit your peer evaluation.</li>
              <li>The exchange is complete once both peer evaluations are recorded.</li>
            </ol>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
    {canPractice && <footer data-help-footer className="shrink-0 border-t border-slate-200 p-2 dark:border-slate-700">
      <Button variant="ghost" type="button" className="w-full text-blue-700 dark:text-blue-300" onClick={onAssistant}>
        <MessageSquareText aria-hidden="true" /> Open Knoxite Assistant
      </Button>
    </footer>}
  </>;
}
