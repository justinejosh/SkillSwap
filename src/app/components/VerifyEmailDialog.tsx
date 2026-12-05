import { MailCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/app/lib/api";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./ui/dialog";

type Verification = { email: string; sent?: boolean };

export function VerifyEmailDialog({ verification, onContinue, deliveryAvailable = true }: {
  verification: Verification | null;
  onContinue: () => void;
  deliveryAvailable?: boolean;
}) {
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [remaining, setRemaining] = useState(0);
  const cooldown = useRef<{ email: string; until: number } | null>(null);
  const request = useRef<AbortController | null>(null);
  const email = verification?.email || "";

  useEffect(() => {
    setMessage("");
    setFailed(false);
    setBusy(false);
    const tick = () => {
      const until = cooldown.current?.email === email ? cooldown.current.until : 0;
      setRemaining(Math.max(0, Math.ceil((until - Date.now()) / 1000)));
    };
    tick();
    if (!email) return;
    const timer = window.setInterval(tick, 1000);
    return () => {
      window.clearInterval(timer);
      request.current?.abort();
      request.current = null;
    };
  }, [email]);

  async function resend() {
    if (!email || !deliveryAvailable || request.current || (cooldown.current?.email === email && cooldown.current.until > Date.now())) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setMessage("");
    setFailed(false);
    try {
      const result = await api<{ message: string }>("/auth/request-verification", {
        method: "POST", body: JSON.stringify({ email }), signal: controller.signal,
      });
      if (!controller.signal.aborted) setMessage(result.message);
    } catch (error) {
      if (controller.signal.aborted) return;
      const seconds = error instanceof ApiError && error.status === 429
        ? Number(error.retryAfter) : 0;
      if (Number.isFinite(seconds) && seconds > 0) {
        cooldown.current = { email, until: Date.now() + Math.ceil(seconds) * 1000 };
        setRemaining(Math.ceil(seconds));
      }
      setFailed(true);
      setMessage(error instanceof Error ? error.message : "Unable to request verification.");
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  }

  return <Dialog open={!!verification} onOpenChange={open => { if (!open) onContinue(); }}>
    <DialogContent className="max-w-sm rounded-3xl">
      <DialogHeader>
        <MailCheck className="size-7 text-blue-600 dark:text-blue-300" aria-hidden="true" />
        <DialogTitle>Verify your email</DialogTitle>
        <DialogDescription>Open the verification link in your institutional inbox to finish setting up your account.</DialogDescription>
      </DialogHeader>
      <p className="break-all text-sm font-semibold">{email}</p>
      {verification?.sent !== undefined && <p role="status" className="text-sm">
        {verification.sent ? "A verification email was sent." : "Your account was created, but verification delivery is unavailable. You can request another email below."}
      </p>}
      {message && <p role={failed ? "alert" : "status"} className="text-sm">{message}</p>}
      {!deliveryAvailable && <p role="status" className="text-sm">Email delivery is unavailable. Try again when your administrator restores it.</p>}
      <div className="grid gap-2">
        <Button asChild><a href="https://mail.google.com/" target="_blank" rel="noopener noreferrer">Open Gmail</a></Button>
        <Button type="button" variant="outline" onClick={onContinue}>Continue to Sign In</Button>
        <Button type="button" variant="ghost" disabled={!deliveryAvailable || busy || remaining > 0} onClick={() => void resend()}>
          {busy ? "Requesting email…" : remaining ? `Resend email in ${remaining}s` : "Resend email"}
        </Button>
      </div>
    </DialogContent>
  </Dialog>;
}
