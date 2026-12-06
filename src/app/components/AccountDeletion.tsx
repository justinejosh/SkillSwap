import { useEffect, useId, useRef, useState } from "react";
import { TriangleAlert } from "lucide-react";
import { Link, useNavigate } from "react-router";
import { api, ApiError, clearConfirmedSession } from "@/app/lib/api";
import { browserSecret, loadSdk, proofHash } from "@/app/components/GoogleSignIn";
import { Button } from "@/app/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/app/components/ui/dialog";
import { Input } from "@/app/components/ui/input";
import { Label } from "@/app/components/ui/label";

type Availability = { enabled: boolean; method?: "password" | "google" | "unavailable"; clientId?: string };

export function AccountDeletion() {
  const navigate = useNavigate();
  const id = useId();
  const googleButton = useRef<HTMLDivElement>(null);
  const submitting = useRef(false);
  const version = useRef(0);
  const [availability, setAvailability] = useState<Availability>();
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    api<Availability>("/account/deletion", { signal: controller.signal })
      .then(setAvailability).catch(() => {});
    return () => { controller.abort(); version.current++; };
  }, []);

  if (!availability?.enabled) return null;
  const google = availability.method === "google" && availability.clientId;
  const changeOpen = (value: boolean) => {
    if (!value && submitting.current) return;
    version.current++;
    setOpen(value); setConfirmation(""); setPassword(""); setError(""); setReady(false);
  };
  const errorMessage = (failure: unknown) => {
    if (failure instanceof ApiError && failure.status === 429)
      return failure.retryAfter ? `Too many attempts. Try again in ${failure.retryAfter} seconds.` : "Too many attempts. Try again later.";
    return failure instanceof Error ? failure.message : "Account deletion could not be confirmed. Try again.";
  };
  const remove = async (path: string, payload: Record<string, string>, expectedToken: string | null) => {
    if (submitting.current || !expectedToken || localStorage.getItem("knoxite_token") !== expectedToken) return;
    submitting.current = true; setBusy(true); setError("");
    try {
      await api(path, { method: "POST", body: JSON.stringify({ ...payload, confirmation: "DELETE" }) });
      if (clearConfirmedSession(expectedToken, true)) navigate("/login", { replace: true });
    } catch (failure) {
      setError(errorMessage(failure));
      setReady(false);
    } finally {
      submitting.current = false; setBusy(false);
    }
  };
  async function prepareGoogle() {
    if (!google || submitting.current || ready || confirmation !== "DELETE") return;
    submitting.current = true; setBusy(true); setError("");
    const generation = ++version.current;
    const token = localStorage.getItem("knoxite_token");
    try {
      const browserProof = browserSecret();
      const sdk = await loadSdk();
      const { challengeId, nonce } = await api<{ challengeId: string; nonce: string }>("/account/deletion/google/challenge", {
        method: "POST", body: JSON.stringify({ browserProofHash: await proofHash(browserProof) }),
      });
      if (generation !== version.current || !googleButton.current || localStorage.getItem("knoxite_token") !== token) return;
      sdk.initialize({
        client_id: google, nonce, auto_select: false,
        callback: ({ credential }) => {
          if (generation !== version.current || submitting.current) return;
          version.current++;
          void remove("/account/deletion/google", { challengeId, credential, browserProof }, token);
        },
      });
      googleButton.current.replaceChildren();
      sdk.renderButton(googleButton.current, { theme: "outline", size: "large", text: "continue_with" });
      setReady(true);
    } catch (failure) {
      if (generation === version.current) setError(errorMessage(failure));
    } finally {
      submitting.current = false; setBusy(false);
    }
  }
  return <section aria-labelledby="account-deletion-heading" className="space-y-3 rounded-3xl border border-red-200/80 bg-white p-5 shadow-xs sm:p-6 dark:border-red-900/60 dark:bg-slate-900">
    <h2 id="account-deletion-heading" className="flex items-center gap-2.5 text-base font-bold text-red-800 sm:text-lg dark:text-red-300">
      <TriangleAlert className="size-4" aria-hidden="true" /> Danger Zone
    </h2>
    <p className="text-sm text-slate-600 dark:text-slate-300">
      Permanently delete your account and end any active exchanges. Some exchange history and moderation records are retained.
    </p>
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="h-10 w-full rounded-xl border-red-300 text-red-700 hover:bg-red-50 hover:text-red-800 sm:w-auto dark:border-red-800 dark:text-red-300 dark:hover:bg-red-950/50 dark:hover:text-red-200">
          Delete Account
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-2xl border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
        onEscapeKeyDown={event => { if (busy) event.preventDefault(); }} onInteractOutside={event => { if (busy) event.preventDefault(); }}>
        <DialogHeader>
          <DialogTitle>Permanently delete your account?</DialogTitle>
          <DialogDescription>
            Your profile, sign-in methods, and assessment history will be removed. Pending requests and active exchanges will end.
            A record without your profile details will remain to preserve completed exchanges, peer ratings, and required moderation and consent records.
            Retained messages or reports may still contain information people entered. You cannot undo deletion.
          </DialogDescription>
        </DialogHeader>
        {availability.method === "unavailable" ? (
          <p role="status" className="text-sm">Knoxite cannot verify your identity for self-service deletion on this account. Read the <Link className="underline" to="/privacy">Privacy Notice</Link> for privacy-request guidance.</p>
        ) : (
          <form className="space-y-4" onSubmit={event => {
            event.preventDefault();
            if (confirmation !== "DELETE") return;
            if (google) { void prepareGoogle(); return; }
            if (password) void remove("/account/deletion", { currentPassword: password }, localStorage.getItem("knoxite_token"));
          }}>
            <div className="space-y-2"><Label htmlFor={id}>Type DELETE to confirm</Label>
              <Input id={id} value={confirmation} autoComplete="off" spellCheck={false} disabled={busy || ready}
                onChange={event => setConfirmation(event.target.value)} /></div>
            {!google && <div className="space-y-2"><Label htmlFor={id + "-password"}>Current password</Label>
              <Input id={id + "-password"} type="password" value={password} autoComplete="current-password" disabled={busy}
                onChange={event => setPassword(event.target.value)} /></div>}
            {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
            {busy && <p role="status" className="text-sm">Verifying your request…</p>}
            {google && <div hidden={!ready} ref={googleButton} />}
            {ready && <p className="text-sm">Continue as the Google account linked to Knoxite to finish deleting your account.</p>}
            <DialogFooter>
              <Button type="button" variant="outline" disabled={busy} onClick={() => changeOpen(false)}>Cancel</Button>
              {!ready && <Button variant="destructive" type="submit" disabled={busy || confirmation !== "DELETE" || (!google && !password)}>
                {google ? "Verify with Google" : "Permanently Delete Account"}
              </Button>}
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  </section>;
}
