import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import { ArrowLeft } from "lucide-react";
import { RecoveryCard, recoveryAction, recoveryAlert, recoveryHint, recoveryInput, recoveryLabel, recoveryLink, recoveryStatus } from "@/app/components/RecoveryCard";
import { api } from "@/app/lib/api";
import { Button } from "@/app/components/ui/button";
import { Input } from "@/app/components/ui/input";
import { Label } from "@/app/components/ui/label";

export default function AccountRecoveryPage() {
  const location = useLocation();
  const [email, setEmail] = useState<string>(location.state?.email || "");
  const [available, setAvailable] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function checkDelivery() {
    setError("");
    try {
      const result = await api<{ emailDeliveryAvailable: boolean }>("/auth/recovery-options");
      setAvailable(result.emailDeliveryAvailable);
    } catch (err: any) { setError(err.message); }
  }
  useEffect(() => { void checkDelivery(); }, []);
  async function requestReset(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError(""); setMessage("");
    try {
      const result = await api<{ message: string }>("/auth/request-password-reset", {
        method: "POST", body: JSON.stringify({ email }),
      });
      setMessage(result.message);
    } catch (err: any) { setError(err.message); }
    finally { setBusy(false); }
  }
  return (
    <RecoveryCard title="Recover your account">
        <p className={recoveryHint}>Use your institutional email to reset or set up a Knoxite password. For a named administrator account, enter your Admin login ID so the reset reaches its verified recovery contact. Google remains available for connected student accounts.</p>
        {available === false && <div role="status" className="space-y-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          <p>Email delivery is unavailable. A reset link cannot be sent right now. Ask your Knoxite administrator to restore email delivery and assist with account recovery.</p>
          <button type="button" className="rounded underline underline-offset-2 focus-visible:outline-2" onClick={() => void checkDelivery()}>Check email availability again</button>
        </div>}
        {error && <p role="alert" className={recoveryAlert}>{error}</p>}
        {message && <p role="status" className={recoveryStatus}>{message}</p>}
        <form className="space-y-4" onSubmit={requestReset}>
          <div className="space-y-2">
            <Label htmlFor="recovery-email" className={recoveryLabel}>Institutional email</Label>
            <Input 
              id="recovery-email" 
              className={recoveryInput} 
              type="email" 
              autoComplete="username" 
              placeholder="e.g. jbestrada1234lag@student.fatima.edu.ph"
              value={email} onChange={(event) => 
              setEmail(event.target.value)} 
              required 
            />
          </div>
          <Button className={recoveryAction} disabled={busy || available === false} type="submit">{busy ? "Requesting reset..." : "Send password reset link"}</Button>
        </form>
        <p className={recoveryHint}>Resetting a password does not verify your institutional email. Unverified accounts must also complete email verification before signing in.</p>
        <Link className={recoveryLink} to="/login" state={{ connectGoogle: location.state?.connectGoogle === true }}><ArrowLeft className="size-4" aria-hidden="true" />Back to sign in</Link>
    </RecoveryCard>
  );
}
