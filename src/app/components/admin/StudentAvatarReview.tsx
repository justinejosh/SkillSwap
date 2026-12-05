import { useEffect, useRef, useState } from "react";
import { api } from "@/app/lib/api";
import { Button } from "@/app/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/app/components/ui/dialog";

type Picture = { url: string | null; fingerprint: string | null };

function imageSource(value?: string | null) {
  if (!value) return;
  if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(value)) return value;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password) return url.href;
  } catch { /* Legacy invalid URLs retain the initials fallback. */ }
}

export function StudentAvatarReview({ student, onRemoved }: {
  student: { id: string; name: string; hasAvatar?: boolean };
  onRemoved: () => void;
}) {
  const [picture, setPicture] = useState<Picture>();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [explanation, setExplanation] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const container = useRef<HTMLSpanElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const pending = useRef(false);
  const endpoint = `/admin/users/${encodeURIComponent(student.id)}/avatar`;

  useEffect(() => {
    if (!student.hasAvatar || !container.current) return;
    const controller = new AbortController();
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      void api<Picture>(endpoint, { signal: controller.signal })
        .then(result => { if (!controller.signal.aborted) setPicture(result); })
        .catch(() => {});
    });
    observer.observe(container.current);
    return () => { controller.abort(); observer.disconnect(); };
  }, [endpoint, student.hasAvatar]);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    void api<Picture>(endpoint, { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setPicture(result); })
      .catch(problem => { if (!controller.signal.aborted) setError(problem.message); });
    return () => controller.abort();
  }, [endpoint, open]);

  async function remove() {
    if (!picture?.fingerprint || !reason || (reason === "OTHER" && !explanation.trim()) || pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      // The existing API helper accepts success without a response payload.
      await api(endpoint, {
        method: "DELETE", body: JSON.stringify({ reason, explanation: reason === "OTHER" ? explanation : "",
          fingerprint: picture.fingerprint }),
      });
      setPicture({ url: null, fingerprint: null });
      setOpen(false);
      onRemoved();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Unable to remove the picture.");
    } finally { pending.current = false; setBusy(false); }
  }

  const url = imageSource(picture?.url);
  const initial = <span aria-hidden="true" className="grid size-8 place-items-center rounded-full bg-slate-100 text-sm dark:bg-slate-800">{student.name[0]?.toUpperCase() || "?"}</span>;
  return <span ref={container} tabIndex={-1} className="inline-flex shrink-0 items-center">
    {!student.hasAvatar ? initial : <Dialog open={open} onOpenChange={next => {
      if (busy) return;
      setOpen(next); setError(""); setReason(""); setExplanation("");
    }}>
      <DialogTrigger asChild>
        <button ref={trigger} type="button" className="rounded-full focus-visible:outline-2" aria-label={`Inspect profile picture for ${student.name}`}>
          {url ? <img className="size-8 rounded-full object-cover" src={url} referrerPolicy="no-referrer" alt="" /> : initial}
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] overflow-y-auto" onCloseAutoFocus={event => {
        if (!trigger.current?.isConnected) { event.preventDefault(); container.current?.focus(); }
      }}>
        <DialogTitle>Profile picture for {student.name}</DialogTitle>
        <DialogDescription>This is the student’s current profile picture. Removing it does not suspend the account.</DialogDescription>
        {url ? <img src={url} alt={`Current profile picture for ${student.name}`} referrerPolicy="no-referrer" className="mx-auto max-h-64 w-full object-contain" /> :
          <p role="status">{picture ? "No current profile picture." : "Loading profile picture…"}</p>}
        {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
        {url && <form className="grid gap-3" onSubmit={event => { event.preventDefault(); void remove(); }}>
          <label>Moderation reason
            <select className="mt-1 block w-full rounded border p-2" required value={reason} onChange={event => setReason(event.target.value)}>
              <option value="">Choose a reason</option><option value="INAPPROPRIATE">Inappropriate image</option>
              <option value="PRIVACY">Privacy concern</option><option value="OTHER">Other</option>
            </select>
          </label>
          {reason === "OTHER" && <label>Explanation
            <textarea className="mt-1 block w-full rounded border p-2" required maxLength={250} value={explanation} onChange={event => setExplanation(event.target.value)} />
          </label>}
          <Button type="submit" variant="destructive" disabled={busy || !reason || (reason === "OTHER" && !explanation.trim())}>Confirm picture removal</Button>
        </form>}
      </DialogContent>
    </Dialog>}
  </span>;
}
