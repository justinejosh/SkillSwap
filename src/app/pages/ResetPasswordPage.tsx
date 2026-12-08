import { useEffect, useState } from "react";
import { Link } from "react-router";
import { ArrowLeft } from "lucide-react";
import { ConfirmPasswordInput, NewPasswordInput } from "@/app/components/NewPasswordInput";
import { RecoveryCard, recoveryAction, recoveryAlert, recoveryHint, recoveryInput, recoveryLabel, recoveryLink, recoveryStatus } from "@/app/components/RecoveryCard";
import { api } from "@/app/lib/api";
import { passwordMismatch, passwordPolicyError } from "@/app/lib/passwordPolicy";
import { Button } from "@/app/components/ui/button";
import { Label } from "@/app/components/ui/label";

export default function ResetPasswordPage() {
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get("token") || "");
  const [password, setPassword] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { window.history.replaceState(null, "", "/reset-password"); }, []);
  async function reset(event: React.FormEvent) {
    event.preventDefault(); setSubmitted(true); setError("");
    if (password !== confirm) { setError(passwordMismatch); return; }
    const policyError = passwordPolicyError(password);
    if (policyError) { setError(policyError); return; }
    setBusy(true);
    try {
      const result = await api<{ message: string }>("/auth/reset-password", { method: "POST", body: JSON.stringify({ token, newPassword: password, confirmPassword: confirm }) });
      setPassword(""); setConfirm(""); setMessage(result.message);
      localStorage.removeItem("knoxite_token"); localStorage.removeItem("knoxite_user");
      window.dispatchEvent(new Event("knoxite-session-ended"));
    } catch (err: any) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <RecoveryCard title="Set a new password">
      {error && <p role="alert" className={recoveryAlert}>{error}</p>}
      {message ? <p role="status" className={recoveryStatus}>{message}</p> : !token ?
        <p role="alert" className={recoveryAlert}>Open the full link from your reset email, or request a new link.</p> :
        <form className="space-y-4" onSubmit={reset}>
          <p className={recoveryHint}>Your previous sign-ins will be revoked.</p>
          <div className="space-y-2">
            <Label htmlFor="new-password" className={recoveryLabel}>New password</Label>
            <NewPasswordInput submitted={submitted} id="new-password" fieldName="new password" className={recoveryInput} autoComplete="new-password" required value={password} onChange={(event) => setPassword(event.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirm-password" className={recoveryLabel}>Confirm new password</Label>
            <ConfirmPasswordInput submitted={submitted} password={password} id="confirm-password" fieldName="confirm new password" className={recoveryInput} autoComplete="new-password" required value={confirm} onChange={(event) => setConfirm(event.target.value)} />
          </div>
          <Button className={recoveryAction} type="submit" disabled={busy}>{busy ? "Resetting..." : "Reset password"}</Button>
        </form>}
      <Link className={recoveryLink} to={message ? "/login" : "/recover-account"}><ArrowLeft className="size-4" aria-hidden="true" />{message ? "Sign in" : "Request a new reset link"}</Link>
  </RecoveryCard>;
}
