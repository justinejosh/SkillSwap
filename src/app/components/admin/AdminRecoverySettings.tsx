import { useEffect, useRef, useState, type FormEvent } from "react";
import { api } from "@/app/lib/api";
import { PasswordInput } from "../PasswordInput";
import { Button } from "../ui/button";
import { Label } from "../ui/label";

export function AdminRecoverySettings() {
  const [status, setStatus] = useState<string>();
  const [currentPassword, setCurrentPassword] = useState("");
  const [notice, setNotice] = useState("");
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const submitting = useRef(false);
  useEffect(() => {
    const request = new AbortController();
    setStatus(undefined);
    setFailure("");
    void api<{ status: string }>("/auth/admin-recovery", { signal: request.signal })
      .then(result => { if (!request.signal.aborted) setStatus(result.status); })
      .catch(() => { if (!request.signal.aborted) setFailure("Couldn’t load recovery status."); });
    return () => request.abort();
  }, [refresh]);
  async function send(event: FormEvent) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true); setFailure(""); setNotice("");
    try {
      const response = await api<{ message: string }>("/auth/admin-recovery/verify-request", {
        method: "POST", body: JSON.stringify({ currentPassword }),
      });
      setNotice(response.message);
      setCurrentPassword("");
    } catch (problem) { setFailure(problem instanceof Error ? problem.message : "Couldn’t send the verification link."); }
    finally { submitting.current = false; setBusy(false); }
  }
  return <section className="admin-panel space-y-3" aria-labelledby="admin-recovery-title">
    <h2 id="admin-recovery-title">Recovery contact</h2>
    {failure && <p className="admin-error" role="alert">{failure}</p>}
    {notice && <p role="status">{notice}</p>}
    {!status && !failure && <p>Loading recovery status…</p>}
    {!status && failure && <Button variant="outline" onClick={() => setRefresh(n => n + 1)}>Retry status</Button>}
    {status === "verified" && <p>Verified. Request a password reset using your Admin login ID.</p>}
    {status === "unavailable" && <p>No recovery contact is configured for this account.</p>}
    {status === "pending" && <details><summary>Verify recovery contact</summary>
      <form onSubmit={send} className="space-y-3">
        <p>The link goes to the private address on file. Confirm your current password to send it.</p>
        <Label htmlFor="admin-recovery-password">Current password</Label>
        <PasswordInput id="admin-recovery-password" autoComplete="current-password" value={currentPassword}
          onChange={event => setCurrentPassword(event.target.value)} required />
        <div className="flex flex-wrap gap-2"><Button type="submit" disabled={busy}>Send verification link</Button>
          <Button type="button" variant="outline" disabled={busy} onClick={() => setRefresh(n => n + 1)}>Refresh status</Button></div>
      </form>
    </details>}
  </section>;
}
