import { PersonalName } from "@/app/components/PersonalName";
import { useId, type ComponentProps } from "react";
import { ExchangeSkills } from "./ExchangeSummary";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./ui/dialog";
import { Label } from "./ui/label";
import { Textarea } from "./ui/textarea";

export function SwapRequestDialog({
  open, recipient, teach, learn, note, onNoteChange, onCancel, onSend, busy = false, error,
  practiceNotice, practiceStep, onCloseAutoFocus, onKeyDown,
}: {
  open: boolean;
  recipient?: string;
  teach?: string;
  learn?: string;
  note: string;
  onNoteChange: (note: string) => void;
  onCancel: () => void;
  onSend: () => void;
  busy?: boolean;
  error?: string;
  practiceNotice?: string;
  practiceStep?: string;
  onCloseAutoFocus?: ComponentProps<typeof DialogContent>["onCloseAutoFocus"];
  onKeyDown?: ComponentProps<typeof DialogContent>["onKeyDown"];
}) {
  const noteId = useId();
  return <Dialog open={open} onOpenChange={next => { if (!next) onCancel(); }}>
    <DialogContent onCloseAutoFocus={onCloseAutoFocus} onKeyDown={onKeyDown}
      className="max-h-[calc(100dvh-2rem)] max-w-[calc(100%-2rem)] overflow-y-auto rounded-3xl border-slate-200 bg-white p-4 text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 sm:max-w-md sm:p-5">
      <DialogHeader className="space-y-1 pr-8 text-left">
        {practiceStep && <p className="text-xs font-medium text-slate-600 dark:text-slate-300">{practiceStep}</p>}
        <DialogTitle className="text-xl font-black">Send a Swap Request</DialogTitle>
        <DialogDescription>Send {practiceNotice ? "a practice" : "a"} skill swap request to <strong><PersonalName>{recipient}</PersonalName></strong>.</DialogDescription>
      </DialogHeader>
      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
      <ExchangeSkills teach={teach} learn={learn} />
      <div className="space-y-2">
        <Label htmlFor={noteId}>Introductory note</Label>
        <Textarea id={noteId} value={note} onChange={event => onNoteChange(event.target.value)}
          className="min-h-16 rounded-xl border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800" />
      </div>
      {practiceNotice && <p className="rounded-xl bg-blue-50 px-3 py-2 text-sm text-blue-900 dark:bg-blue-950/50 dark:text-blue-100">{practiceNotice}</p>}
      <DialogFooter className="grid grid-cols-[1fr_2fr] gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
        <Button type="button" disabled={busy} onClick={onSend}
          className="bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500">
          {busy ? "Sending Request..." : "Send Swap Request"}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
