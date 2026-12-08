import { useRef, useState } from "react";
import { useNavigate } from "react-router";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/app/components/ui/dialog";
import { Button } from "@/app/components/ui/button";
import { api } from "@/app/lib/api";

export function AssessmentPrompt({
  offeringId,
  level,
  onClose,
}: {
  offeringId: string;
  level: "BASIC";
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const pending = useRef(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function dismiss() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      await api(`/profile/skills/offer/${offeringId}/prompts`, {
        method: "PATCH",
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({ level }),
      });
      onClose();
    } catch {
      setError("Could not save your choice. Your teaching skill is saved. You can retry or view the assessment.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={open => { if (!open) void dismiss(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Skill saved</DialogTitle>
          <DialogDescription>Take an optional Basic assessment to earn the Amateur badge. You can also do this later from My Skills.</DialogDescription>
        </DialogHeader>
        {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
        <DialogFooter>
          <Button disabled={busy} variant="outline" onClick={() => void dismiss()}>Maybe later</Button>
          <Button disabled={busy} onClick={() => {
            onClose();
            navigate(`/assessments/offerings/${offeringId}`);
          }}>View assessment</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
