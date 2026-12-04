import { useState } from "react";
import { useNavigate } from "react-router";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
  const [confirmSkip, setConfirmSkip] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function dismiss() {
    setBusy(true);
    setError("");
    try {
      await api(`/profile/skills/offer/${offeringId}/prompts`, {
        method: "PATCH",
        body: JSON.stringify({ level }),
      });
      onClose();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const close = () => {
    if (!busy) setConfirmSkip(true);
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {confirmSkip
              ? "Skip the basic assessment?"
              : "Your teaching skill is saved"}
          </DialogTitle>
          <DialogDescription>
            {confirmSkip
              ? 'Your skill will remain marked "Not Assessed". You can continue teaching, matching, and swapping. Take the assessment later from My Skills.'
              : "Would you like to take a basic assessment to earn the Amateur badge?"}
          </DialogDescription>
        </DialogHeader>
        {error && (
          <p role="alert" className="text-red-700">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          {confirmSkip ? (
            <>
              <Button disabled={busy} onClick={() => void dismiss()}>
                Confirm Skip
              </Button>
              <Button
                disabled={busy}
                variant="outline"
                onClick={() => setConfirmSkip(false)}
              >
                Go Back
              </Button>
            </>
          ) : (
            <>
              <Button
                disabled={busy}
                onClick={() => {
                  onClose();
                  navigate(`/assessments/offerings/${offeringId}`);
                }}
              >
                Take Basic Assessment
              </Button>
              <Button
                disabled={busy}
                variant="outline"
                onClick={() => setConfirmSkip(true)}
              >
                Skip for Now
              </Button>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
