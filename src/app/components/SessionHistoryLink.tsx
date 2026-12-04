import { useEffect, useState } from "react";
import { Link } from "react-router";
import { api } from "@/app/lib/api";

// History access only: this component never creates or changes a schedule.
export function SessionHistoryLink({ swapId }: { swapId: string }) {
  const [hasHistory, setHasHistory] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let live = true;
    setHasHistory(false);
    setError("");
    void api<{ swapId: string; scheduledAt: string | null }[]>("/sessions")
      .then(rows => {
        if (!Array.isArray(rows)) throw new Error("Saved session history is unavailable.");
        if (live) setHasHistory(rows.some(row => row.swapId === swapId && !!row.scheduledAt));
      })
      .catch(e => { if (live) setError(e instanceof Error ? e.message : "Saved session history is unavailable."); });
    return () => { live = false; };
  }, [swapId, reload]);
  if (error) return <details className="text-xs text-slate-600 dark:text-slate-300">
    <summary className="cursor-pointer rounded-lg py-2 focus-visible:outline-2 focus-visible:outline-offset-2">Saved session history unavailable</summary>
    <p role="alert">{error}</p><button type="button" className="rounded-lg py-2 text-blue-700 underline dark:text-blue-300" onClick={() => setReload(value => value + 1)}>Retry history</button>
  </details>;
  if (!hasHistory) return null;
  return <Link to={`/calendar?swapId=${encodeURIComponent(swapId)}`} className="rounded-lg py-2 text-xs font-medium text-blue-700 underline focus-visible:outline-2 focus-visible:outline-offset-2 dark:text-blue-300">View saved session history</Link>;
}
