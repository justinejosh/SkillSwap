import { useRef, useState } from "react";
import { logoutSession } from "@/app/lib/api";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "./ui/alert-dialog";
import { Button } from "./ui/button";

export function SignOutDialog({ open, onOpenChange, onSignedOut, restoreFocus, className }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSignedOut: () => void;
  restoreFocus: () => void;
  className?: string;
}) {
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function signOut() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      await logoutSession();
      onOpenChange(false);
      onSignedOut();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Sign out was not confirmed. Please retry.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function changeOpen(next: boolean) {
    if (pending.current) return;
    if (!next) setError("");
    onOpenChange(next);
  }

  return <AlertDialog open={open} onOpenChange={changeOpen}>
    <AlertDialogContent className={className} onCloseAutoFocus={event => { event.preventDefault(); restoreFocus(); }}>
      <AlertDialogHeader>
        <AlertDialogTitle>Sign out of Knoxite?</AlertDialogTitle>
        <AlertDialogDescription>Are you sure you want to sign out of your account?</AlertDialogDescription>
      </AlertDialogHeader>
      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
      <AlertDialogFooter>
        <AlertDialogCancel className="min-h-11" disabled={busy}>Cancel</AlertDialogCancel>
        <Button type="button" variant="outline" className="knoxite-sign-out min-h-11 border-red-200 bg-red-50 text-red-800 hover:bg-red-100 hover:text-red-900 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200 dark:hover:bg-red-900/60 dark:hover:text-red-100" disabled={busy} onClick={() => void signOut()}>{busy ? "Signing out…" : "Sign out"}</Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}
